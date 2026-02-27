import { describe, it, expect } from 'vitest';
import { getReachableTiles, isWallBetween } from '../engine/board';
import { selectKeptDice, unitAllowedInMode, buildBlockedSet, getValidMoveTargets } from '../engine/movement';
import { coordKey, defaultTurnFlags, GameState, Unit, Wall, Player } from '../engine/types';

describe('selectKeptDice', () => {
  it('queen_warrior keeps highest die only', () => {
    expect(selectKeptDice([3, 6, 1], 'queen_warrior')).toEqual([6]);
  });

  it('worker keeps top 2 dice', () => {
    expect(selectKeptDice([3, 6, 1], 'worker')).toEqual([6, 3]);
  });

  it('child keeps all 3 dice (sorted desc)', () => {
    expect(selectKeptDice([2, 5, 1], 'child')).toEqual([5, 2, 1]);
  });

  it('handles duplicate values', () => {
    expect(selectKeptDice([4, 4, 4], 'queen_warrior')).toEqual([4]);
  });
});

describe('unitAllowedInMode', () => {
  it('queen_warrior allows queen and warrior only', () => {
    expect(unitAllowedInMode('queen', 'queen_warrior')).toBe(true);
    expect(unitAllowedInMode('warrior', 'queen_warrior')).toBe(true);
    expect(unitAllowedInMode('worker', 'queen_warrior')).toBe(false);
    expect(unitAllowedInMode('child', 'queen_warrior')).toBe(false);
    expect(unitAllowedInMode('egg', 'queen_warrior')).toBe(false);
  });

  it('worker mode allows worker and child', () => {
    expect(unitAllowedInMode('worker', 'worker')).toBe(true);
    expect(unitAllowedInMode('child', 'worker')).toBe(true);
    expect(unitAllowedInMode('queen', 'worker')).toBe(false);
    expect(unitAllowedInMode('warrior', 'worker')).toBe(false);
  });

  it('child mode allows child only', () => {
    expect(unitAllowedInMode('child', 'child')).toBe(true);
    expect(unitAllowedInMode('worker', 'child')).toBe(false);
    expect(unitAllowedInMode('warrior', 'child')).toBe(false);
  });
});

describe('getReachableTiles', () => {
  it('returns empty set for 0 steps', () => {
    const from = { col: 0, row: 0 };
    const result = getReachableTiles(from, 0, [], new Set());
    expect(result.has(coordKey(from))).toBe(true);
    expect(result.size).toBe(1);
  });

  it('returns correct tiles for 1 step in open corner', () => {
    const from = { col: 0, row: 0 };
    const result = getReachableTiles(from, 1, [], new Set());
    // From A1 with 1 step: can go right or down
    expect(result.has(coordKey({ col: 1, row: 0 }))).toBe(true);  // B1
    expect(result.has(coordKey({ col: 0, row: 1 }))).toBe(true);  // A2
    expect(result.has(coordKey({ col: 0, row: 0 }))).toBe(false); // start excluded
    expect(result.size).toBe(2);
  });

  it('blocks movement through walls', () => {
    // Horizontal wall at anchor (0,0) blocks movement between row 0 and row 1
    const wall: Wall = { id: 'w1', orientation: 'horizontal', anchorCol: 0, anchorRow: 0 };
    const result = getReachableTiles({ col: 0, row: 0 }, 1, [wall], new Set());
    expect(result.has(coordKey({ col: 0, row: 1 }))).toBe(false); // south blocked
    expect(result.has(coordKey({ col: 1, row: 0 }))).toBe(true);  // east ok
  });

  it('blocks movement through occupied tiles', () => {
    const from = { col: 5, row: 5 };
    const blocked = new Set([coordKey({ col: 5, row: 4 })]); // north blocked
    const result = getReachableTiles(from, 1, [], blocked);
    expect(result.has(coordKey({ col: 5, row: 4 }))).toBe(false);
    expect(result.has(coordKey({ col: 5, row: 6 }))).toBe(true);
  });

  it('can reach tiles via backtracking with exact steps', () => {
    // From A1, with 3 steps, can reach tiles 1, 2, or 3 away
    const result = getReachableTiles({ col: 0, row: 0 }, 3, [], new Set());
    // B1 is at distance 1 → reachable in 3 steps (via backtracking: right,left,right)
    expect(result.has(coordKey({ col: 1, row: 0 }))).toBe(true);
    // D1 is at distance 3 → directly reachable in 3 steps
    expect(result.has(coordKey({ col: 3, row: 0 }))).toBe(true);
  });
});

describe('unit blocking', () => {
  it('units cannot move through other units', () => {
    const from = { col: 0, row: 0 };
    const blocked = new Set([coordKey({ col: 1, row: 0 })]); // unit at (1,0)
    const result = getReachableTiles(from, 2, [], blocked);
    expect(result.has(coordKey({ col: 1, row: 0 }))).toBe(false); // blocked
    expect(result.has(coordKey({ col: 2, row: 0 }))).toBe(false); // unreachable via east
    expect(result.has(coordKey({ col: 0, row: 2 }))).toBe(true);  // reachable via south
  });

  it('eggs do not appear in blocked set', () => {
    const mover: Unit = { id: 'q', type: 'queen', playerId: 0, position: { col: 0, row: 0 }, alive: true };
    const egg: Unit   = { id: 'e1', type: 'egg',  playerId: 1, position: { col: 1, row: 0 }, alive: true };
    const blocked = buildBlockedSet(mover, [mover, egg], defaultTurnFlags());
    // Egg should NOT be in blocked set
    expect(blocked.has(coordKey(egg.position))).toBe(false);
  });

  it('allied units still block movement', () => {
    const mover: Unit = { id: 'q',  type: 'queen',  playerId: 0, position: { col: 0, row: 0 }, alive: true };
    const ally: Unit  = { id: 'w1', type: 'worker', playerId: 0, position: { col: 1, row: 0 }, alive: true };
    const blocked = buildBlockedSet(mover, [mover, ally], defaultTurnFlags());
    expect(blocked.has(coordKey(ally.position))).toBe(true);
  });

  it('slipThrough flag removes enemy blockers', () => {
    const mover: Unit = { id: 'q',  type: 'queen',  playerId: 0, position: { col: 0, row: 0 }, alive: true };
    const enemy: Unit = { id: 'ew', type: 'worker', playerId: 1, position: { col: 1, row: 0 }, alive: true };
    const flags = { ...defaultTurnFlags(), slipThrough: 0 };
    const blocked = buildBlockedSet(mover, [mover, enemy], flags);
    // Enemy should NOT block because slipThrough is active
    expect(blocked.has(coordKey(enemy.position))).toBe(false);
  });
});
describe('isWallBetween', () => {
  it('horizontal wall blocks south movement at anchor column', () => {
    const wall: Wall = { id: 'w', orientation: 'horizontal', anchorCol: 2, anchorRow: 4 };
    expect(isWallBetween({ col: 2, row: 4 }, { col: 2, row: 5 }, [wall])).toBe(true);
    expect(isWallBetween({ col: 3, row: 4 }, { col: 3, row: 5 }, [wall])).toBe(true); // anchorCol+1
    expect(isWallBetween({ col: 4, row: 4 }, { col: 4, row: 5 }, [wall])).toBe(false); // out of range
  });

  it('horizontal wall does not block horizontal movement', () => {
    const wall: Wall = { id: 'w', orientation: 'horizontal', anchorCol: 2, anchorRow: 4 };
    expect(isWallBetween({ col: 2, row: 4 }, { col: 3, row: 4 }, [wall])).toBe(false);
  });

  it('vertical wall blocks east movement at anchor row', () => {
    const wall: Wall = { id: 'w', orientation: 'vertical', anchorCol: 5, anchorRow: 5 };
    expect(isWallBetween({ col: 5, row: 5 }, { col: 6, row: 5 }, [wall])).toBe(true);
    expect(isWallBetween({ col: 5, row: 6 }, { col: 6, row: 6 }, [wall])).toBe(true); // anchorRow+1
    expect(isWallBetween({ col: 5, row: 7 }, { col: 6, row: 7 }, [wall])).toBe(false);
  });

  it('returns false for non-adjacent cells', () => {
    const wall: Wall = { id: 'w', orientation: 'horizontal', anchorCol: 0, anchorRow: 0 };
    expect(isWallBetween({ col: 0, row: 0 }, { col: 0, row: 2 }, [wall])).toBe(false);
  });
});
