import { describe, it, expect } from 'vitest';
import { canEvolve, applyEvolve, applyFreeEvolve, countUnits, EVOLUTION_COST, EVOLUTION_RESULT, placeEgg } from '../engine/evolution';
import { createInitialState } from '../engine/gameEngine';
import { GameState, Unit, defaultTurnFlags } from '../engine/types';

function makeMinimalState(): GameState {
  return createInitialState({ players: [{ name: 'P1', type: 'human' }, { name: 'P2', type: 'human' }], seed: 1 });
}

function addUnit(state: GameState, unit: Unit): GameState {
  return { ...state, units: [...state.units, unit] };
}

function setWaste(state: GameState, playerId: number, amount: number): GameState {
  return { ...state, players: state.players.map((p) => p.id === playerId ? { ...p, waste: amount } : p) };
}

describe('evolution constants', () => {
  it('has correct costs', () => {
    expect(EVOLUTION_COST.egg).toBe(1);
    expect(EVOLUTION_COST.child).toBe(2);
    expect(EVOLUTION_COST.worker).toBe(3);
  });

  it('has correct result types', () => {
    expect(EVOLUTION_RESULT.egg).toBe('child');
    expect(EVOLUTION_RESULT.child).toBe('worker');
    expect(EVOLUTION_RESULT.worker).toBe('warrior');
    expect(EVOLUTION_RESULT.warrior).toBeUndefined();
    expect(EVOLUTION_RESULT.queen).toBeUndefined();
  });
});

describe('canEvolve', () => {
  it('returns null when evolution is legal', () => {
    let state = setWaste(makeMinimalState(), 0, 10);
    state = addUnit(state, { id: 'egg1', type: 'egg', playerId: 0, position: { col: 1, row: 1 }, alive: true });
    state = { ...state, phase: 'evolution' };
    expect(canEvolve(state, 'egg1', new Set())).toBeNull();
  });

  it('returns error when not enough waste', () => {
    let state = setWaste(makeMinimalState(), 0, 0);
    state = addUnit(state, { id: 'egg1', type: 'egg', playerId: 0, position: { col: 1, row: 1 }, alive: true });
    state = { ...state, phase: 'evolution' };
    const err = canEvolve(state, 'egg1', new Set());
    expect(err).not.toBeNull();
    expect(err!.reason).toMatch(/waste/i);
  });

  it('returns error when stuntedGrowth flag is active', () => {
    let state = setWaste(makeMinimalState(), 0, 10);
    state = addUnit(state, { id: 'egg1', type: 'egg', playerId: 0, position: { col: 1, row: 1 }, alive: true });
    state = { ...state, phase: 'evolution', turnFlags: { ...state.turnFlags, stuntedGrowth: true } };
    const err = canEvolve(state, 'egg1', new Set());
    expect(err).not.toBeNull();
    expect(err!.reason).toMatch(/stunted/i);
  });

  it('returns error for warrior (cannot evolve further)', () => {
    let state = setWaste(makeMinimalState(), 0, 10);
    state = addUnit(state, { id: 'w1', type: 'warrior', playerId: 0, position: { col: 1, row: 1 }, alive: true });
    state = { ...state, phase: 'evolution' };
    const err = canEvolve(state, 'w1', new Set());
    expect(err).not.toBeNull();
    expect(err!.reason).toMatch(/cannot evolve/i);
  });

  it('returns error when unit already evolved this turn', () => {
    let state = setWaste(makeMinimalState(), 0, 10);
    state = addUnit(state, { id: 'egg1', type: 'egg', playerId: 0, position: { col: 1, row: 1 }, alive: true });
    state = { ...state, phase: 'evolution' };
    const err = canEvolve(state, 'egg1', new Set(['egg1']));
    expect(err).not.toBeNull();
    expect(err!.reason).toMatch(/already evolved/i);
  });

  it('returns error when max warrior cap (3) reached', () => {
    let state = setWaste(makeMinimalState(), 0, 10);
    for (let i = 0; i < 3; i++) {
      state = addUnit(state, { id: `warrior${i}`, type: 'warrior', playerId: 0, position: { col: i, row: 5 }, alive: true });
    }
    state = addUnit(state, { id: 'w1', type: 'worker', playerId: 0, position: { col: 5, row: 5 }, alive: true });
    state = { ...state, phase: 'evolution' };
    const err = canEvolve(state, 'w1', new Set());
    expect(err).not.toBeNull();
    expect(err!.reason).toMatch(/max warrior/i);
  });
});

describe('applyEvolve', () => {
  it('egg evolves to child and deducts waste', () => {
    let state = setWaste(makeMinimalState(), 0, 5);
    state = addUnit(state, { id: 'egg1', type: 'egg', playerId: 0, position: { col: 1, row: 1 }, alive: true });
    const result = applyEvolve(state, 'egg1');
    expect(result.units.find((u) => u.id === 'egg1')?.type).toBe('child');
    expect(result.players[0].waste).toBe(4); // 5 - 1
  });

  it('child evolves to worker', () => {
    let state = setWaste(makeMinimalState(), 0, 5);
    state = addUnit(state, { id: 'c1', type: 'child', playerId: 0, position: { col: 1, row: 1 }, alive: true });
    const result = applyEvolve(state, 'c1');
    expect(result.units.find((u) => u.id === 'c1')?.type).toBe('worker');
    expect(result.players[0].waste).toBe(3); // 5 - 2
  });

  it('worker evolves to warrior', () => {
    let state = setWaste(makeMinimalState(), 0, 5);
    state = addUnit(state, { id: 'w1', type: 'worker', playerId: 0, position: { col: 1, row: 1 }, alive: true });
    const result = applyEvolve(state, 'w1');
    expect(result.units.find((u) => u.id === 'w1')?.type).toBe('warrior');
    expect(result.players[0].waste).toBe(2); // 5 - 3
  });

  it('free evolution does not deduct waste', () => {
    let state = setWaste(makeMinimalState(), 0, 2);
    state = addUnit(state, { id: 'egg1', type: 'egg', playerId: 0, position: { col: 1, row: 1 }, alive: true });
    state = { ...state, turnFlags: { ...state.turnFlags, efficientGrowth: 0 } };
    const result = applyEvolve(state, 'egg1');
    expect(result.units.find((u) => u.id === 'egg1')?.type).toBe('child');
    expect(result.players[0].waste).toBe(2); // unchanged
  });
});

describe('placeEgg', () => {
  it('places an egg at queen position', () => {
    let state = makeMinimalState();
    const initialEggCount = state.units.filter((u) => u.type === 'egg' && u.playerId === 0).length;
    state = placeEgg(state, 0);
    const eggs = state.units.filter((u) => u.type === 'egg' && u.playerId === 0);
    expect(eggs.length).toBe(initialEggCount + 1);
  });

  it('egg is at queen position', () => {
    let state = makeMinimalState();
    const queen = state.units.find((u) => u.type === 'queen' && u.playerId === 0)!;
    state = placeEgg(state, 0);
    const egg = state.units.find((u) => u.type === 'egg' && u.playerId === 0 && u.alive);
    expect(egg?.position.col).toBe(queen.position.col);
    expect(egg?.position.row).toBe(queen.position.row);
  });
});

describe('countUnits', () => {
  it('counts alive units of given type for player', () => {
    let state = makeMinimalState();
    state = addUnit(state, { id: 'c1', type: 'child', playerId: 0, position: { col: 2, row: 2 }, alive: true });
    state = addUnit(state, { id: 'c2', type: 'child', playerId: 0, position: { col: 3, row: 3 }, alive: false }); // dead – shouldn't count
    expect(countUnits(state.units, 0, 'child')).toBe(1);
  });
});
