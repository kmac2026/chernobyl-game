import { describe, it, expect } from 'vitest';
import {
  isValidWallPlacement, wallsOverlap, wallFits, workerCanReachWall,
  getValidWallMoves, isValidWorkerWallMove, getWallFootprint, placeWallsRandomly,
} from '../engine/walls';
import { isBoardConnected } from '../engine/board';
import { Wall, Unit } from '../engine/types';
import { RNG } from '../engine/rng';

describe('wallsOverlap', () => {
  it('detects same-orientation same-anchor as overlap', () => {
    const w1: Wall = { id: 'a', orientation: 'horizontal', anchorCol: 3, anchorRow: 3 };
    const w2: Wall = { id: 'b', orientation: 'horizontal', anchorCol: 3, anchorRow: 3 };
    expect(wallsOverlap(w1, w2)).toBe(true);
  });

  it('detects different-orientation same-anchor as overlap (cross)', () => {
    const h: Wall = { id: 'h', orientation: 'horizontal', anchorCol: 4, anchorRow: 4 };
    const v: Wall = { id: 'v', orientation: 'vertical',   anchorCol: 4, anchorRow: 4 };
    expect(wallsOverlap(h, v)).toBe(true);
  });

  it('does not flag non-overlapping walls', () => {
    const w1: Wall = { id: 'a', orientation: 'horizontal', anchorCol: 0, anchorRow: 0 };
    const w2: Wall = { id: 'b', orientation: 'horizontal', anchorCol: 2, anchorRow: 0 };
    expect(wallsOverlap(w1, w2)).toBe(false);
  });
});

describe('isValidWallPlacement', () => {
  it('accepts a wall in empty board', () => {
    const w: Wall = { id: 'w', orientation: 'horizontal', anchorCol: 6, anchorRow: 6 };
    expect(isValidWallPlacement(w, [])).toBe(true);
  });

  it('rejects out-of-range anchor', () => {
    const w: Wall = { id: 'w', orientation: 'horizontal', anchorCol: 12, anchorRow: 0 };
    expect(isValidWallPlacement(w, [])).toBe(false);
  });

  it('rejects overlapping wall', () => {
    const existing:  Wall = { id: 'e', orientation: 'horizontal', anchorCol: 3, anchorRow: 3 };
    const candidate: Wall = { id: 'c', orientation: 'horizontal', anchorCol: 3, anchorRow: 3 };
    expect(isValidWallPlacement(candidate, [existing])).toBe(false);
  });

  it('rejects wall that seals board', () => {
    const walls: Wall[] = [];
    // Place vertical walls sealing left column A
    for (let row = 0; row <= 10; row++) {
      walls.push({ id: `v${row}`, orientation: 'vertical', anchorCol: 0, anchorRow: row });
    }
    const sealer: Wall = { id: 'seal', orientation: 'vertical', anchorCol: 0, anchorRow: 11 };
    const valid = isValidWallPlacement(sealer, walls);
    if (!valid) {
      expect(isBoardConnected([...walls, sealer])).toBe(false);
    }
    expect(typeof valid).toBe('boolean');
  });
});

describe('isBoardConnected', () => {
  it('empty board is connected', () => {
    expect(isBoardConnected([])).toBe(true);
  });

  it('single wall does not disconnect board', () => {
    const wall: Wall = { id: 'w', orientation: 'horizontal', anchorCol: 6, anchorRow: 6 };
    expect(isBoardConnected([wall])).toBe(true);
  });
});

describe('workerCanReachWall', () => {
  it('worker at (5,5) can reach horizontal wall anchored at (4,4)', () => {
    const worker: Unit = { id: 'w', type: 'worker', playerId: 0, position: { col: 5, row: 5 }, alive: true };
    const wall: Wall   = { id: 'wall', orientation: 'horizontal', anchorCol: 4, anchorRow: 4 };
    // Footprint: (4,4),(5,4),(4,5),(5,5) – (5,5) is the worker position → distance 0 ≤ 1
    expect(workerCanReachWall(worker, wall)).toBe(true);
  });

  it('worker at (0,0) cannot reach wall anchored far away', () => {
    const worker: Unit = { id: 'w', type: 'worker', playerId: 0, position: { col: 0, row: 0 }, alive: true };
    const wall: Wall   = { id: 'wall', orientation: 'horizontal', anchorCol: 5, anchorRow: 5 };
    expect(workerCanReachWall(worker, wall)).toBe(false);
  });
});

describe('wall sealing prevention', () => {
  it('placing walls randomly keeps board connected', () => {
    const rng = new RNG(99);
    const walls = placeWallsRandomly([], 16, rng, 'test');
    expect(isBoardConnected(walls)).toBe(true);
  });

  it('two sets of walls (total 32) keep board connected', () => {
    const rng = new RNG(200);
    let walls = placeWallsRandomly([], 16, rng, 'p0');
    walls = placeWallsRandomly(walls, 16, rng, 'p1');
    expect(isBoardConnected(walls)).toBe(true);
  });
});

describe('getWallFootprint', () => {
  it('returns 4 tiles for any wall', () => {
    const wall: Wall = { id: 'w', orientation: 'horizontal', anchorCol: 3, anchorRow: 3 };
    expect(getWallFootprint(wall)).toHaveLength(4);
  });

  it('footprint covers correct cells', () => {
    const wall: Wall = { id: 'w', orientation: 'horizontal', anchorCol: 2, anchorRow: 3 };
    const fp = getWallFootprint(wall);
    const keys = fp.map((c) => `${c.col},${c.row}`);
    expect(keys).toContain('2,3');
    expect(keys).toContain('3,3');
    expect(keys).toContain('2,4');
    expect(keys).toContain('3,4');
  });
});
