// ============================================================
// CHERNOBYL – Board Utilities
// Pure functions for coordinate math, wall queries, and
// pathfinding.  No game state mutations here.
// ============================================================

import { BOARD_COLS, BOARD_ROWS, Coord, Wall, coordKey, coordsEqual } from './types';

// ----------------------------------------------------------
// Coordinate helpers
// ----------------------------------------------------------
export function isValidCoord(c: Coord): boolean {
  return c.col >= 0 && c.col < BOARD_COLS && c.row >= 0 && c.row < BOARD_ROWS;
}

export function getAdjacentCoords(c: Coord): Coord[] {
  return [
    { col: c.col, row: c.row - 1 }, // north
    { col: c.col, row: c.row + 1 }, // south
    { col: c.col - 1, row: c.row }, // west
    { col: c.col + 1, row: c.row }, // east
  ].filter(isValidCoord);
}

export function manhattanDistance(a: Coord, b: Coord): number {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

// ----------------------------------------------------------
// Wall queries
// ----------------------------------------------------------

/**
 * Returns true if there is a wall segment blocking movement
 * from `from` to `to` (which must be adjacent).
 *
 * Horizontal wall at (anchorCol, anchorRow):
 *   blocks vertical movement between rows anchorRow and anchorRow+1
 *   for columns anchorCol and anchorCol+1.
 *
 * Vertical wall at (anchorCol, anchorRow):
 *   blocks horizontal movement between cols anchorCol and anchorCol+1
 *   for rows anchorRow and anchorRow+1.
 */
export function isWallBetween(from: Coord, to: Coord, walls: Wall[]): boolean {
  const dc = to.col - from.col;
  const dr = to.row - from.row;
  if (Math.abs(dc) + Math.abs(dr) !== 1) return false; // not adjacent

  for (const w of walls) {
    if (w.orientation === 'horizontal') {
      // blocks vertical movement (changing row)
      if (dc !== 0) continue;
      const minRow = Math.min(from.row, to.row);
      if (
        minRow === w.anchorRow &&
        (from.col === w.anchorCol || from.col === w.anchorCol + 1)
      )
        return true;
    } else {
      // vertical – blocks horizontal movement (changing col)
      if (dr !== 0) continue;
      const minCol = Math.min(from.col, to.col);
      if (
        minCol === w.anchorCol &&
        (from.row === w.anchorRow || from.row === w.anchorRow + 1)
      )
        return true;
    }
  }
  return false;
}

/**
 * BFS flood-fill: verifies every cell on the board is reachable
 * from (0,0).  Used to enforce the "cannot fully seal" rule.
 */
export function isBoardConnected(walls: Wall[]): boolean {
  const visited = new Set<string>();
  const start: Coord = { col: 0, row: 0 };
  const queue: Coord[] = [start];
  visited.add(coordKey(start));

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const nb of getAdjacentCoords(curr)) {
      const key = coordKey(nb);
      if (!visited.has(key) && !isWallBetween(curr, nb, walls)) {
        visited.add(key);
        queue.push(nb);
      }
    }
  }
  return visited.size === BOARD_COLS * BOARD_ROWS;
}

/**
 * Returns the set of coordinate keys reachable from `from` using
 * exactly `steps` orthogonal steps, respecting walls and unit
 * blockers.  Back-tracking (revisiting a tile) is allowed so
 * that exact step counts can always be satisfied near walls/edges.
 *
 * blockedCoords: coordinates occupied by solid units (non-eggs).
 *   The unit at `from` itself must NOT be in blockedCoords.
 * sealedArea: optional top-left coord of a 3×3 zone through which
 *   no movement is allowed this turn (Sealed Section event).
 */
export function getReachableTiles(
  from: Coord,
  steps: number,
  walls: Wall[],
  blockedCoords: Set<string>,
  sealedArea: Coord | null = null,
): Set<string> {
  if (steps === 0) return new Set([coordKey(from)]);

  // BFS state = (coord, stepsLeft)
  // We use a visited set on (coordKey:stepsLeft) to avoid cycles
  const reachable = new Set<string>();
  const visited = new Set<string>();
  // queue: [coord, stepsLeft]
  const queue: [Coord, number][] = [[from, steps]];

  while (queue.length > 0) {
    const item = queue.shift()!;
    const [curr, stepsLeft] = item;
    const stateKey = `${coordKey(curr)}:${stepsLeft}`;
    if (visited.has(stateKey)) continue;
    visited.add(stateKey);

    if (stepsLeft === 0) {
      reachable.add(coordKey(curr));
      continue;
    }

    for (const nb of getAdjacentCoords(curr)) {
      const nbKey = coordKey(nb);
      // blocked by solid unit
      if (blockedCoords.has(nbKey)) continue;
      // blocked by wall
      if (isWallBetween(curr, nb, walls)) continue;
      // blocked by sealed area
      if (sealedArea && isInSealedArea(nb, sealedArea)) continue;

      queue.push([nb, stepsLeft - 1]);
    }
  }

  return reachable;
}

function isInSealedArea(c: Coord, topLeft: Coord): boolean {
  return (
    c.col >= topLeft.col &&
    c.col < topLeft.col + 3 &&
    c.row >= topLeft.row &&
    c.row < topLeft.row + 3
  );
}

/**
 * BFS shortest path from `from` to `to`, respecting walls and
 * blockers.  Returns null if unreachable.  Path includes both
 * start and end.
 */
export function getShortestPath(
  from: Coord,
  to: Coord,
  walls: Wall[],
  blockedCoords: Set<string>,
): Coord[] | null {
  if (coordsEqual(from, to)) return [from];

  const visited = new Set<string>();
  const prev = new Map<string, Coord>();
  const queue: Coord[] = [from];
  visited.add(coordKey(from));

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const nb of getAdjacentCoords(curr)) {
      const key = coordKey(nb);
      if (visited.has(key)) continue;
      if (blockedCoords.has(key)) continue;
      if (isWallBetween(curr, nb, walls)) continue;
      visited.add(key);
      prev.set(key, curr);
      if (coordsEqual(nb, to)) {
        // reconstruct path
        const path: Coord[] = [to];
        let node = to;
        while (!coordsEqual(node, from)) {
          node = prev.get(coordKey(node))!;
          path.unshift(node);
        }
        return path;
      }
      queue.push(nb);
    }
  }
  return null;
}

/**
 * Returns the shortest path length (BFS distance) from `from`
 * to `to`.  Returns Infinity if unreachable.
 */
export function shortestPathLength(
  from: Coord,
  to: Coord,
  walls: Wall[],
  blockedCoords: Set<string>,
): number {
  const path = getShortestPath(from, to, walls, blockedCoords);
  return path ? path.length - 1 : Infinity;
}

/**
 * Straight-line movement: move from `from` in direction `dir`
 * until hitting a wall or board edge.  Returns the landing coord.
 */
export function straightLineMove(
  from: Coord,
  dir: 'north' | 'south' | 'east' | 'west',
  walls: Wall[],
  blockedCoords: Set<string>,
): { dest: Coord; steps: number } {
  const delta: Record<string, { dc: number; dr: number }> = {
    north: { dc: 0, dr: -1 },
    south: { dc: 0, dr: 1 },
    east: { dc: 1, dr: 0 },
    west: { dc: -1, dr: 0 },
  };
  const { dc, dr } = delta[dir];
  let curr = from;
  let steps = 0;
  while (true) {
    const next: Coord = { col: curr.col + dc, row: curr.row + dr };
    if (!isValidCoord(next)) break;
    if (isWallBetween(curr, next, walls)) break;
    if (blockedCoords.has(coordKey(next))) break;
    curr = next;
    steps++;
  }
  return { dest: curr, steps };
}

/**
 * Returns true if coord `c` is adjacent (orthogonally) to
 * any element in `coords`.
 */
export function isAdjacentToAny(c: Coord, coords: Coord[]): boolean {
  return coords.some((o) => manhattanDistance(c, o) === 1);
}

/**
 * Center tile of the 13×13 board (0-indexed): col=6, row=6 (G7).
 */
export const BOARD_CENTER: Coord = { col: 6, row: 6 };

/**
 * Returns all tiles in the 3×3 area centred on the board centre.
 */
export function getCenterArea(): Coord[] {
  const result: Coord[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      result.push({ col: BOARD_CENTER.col + dc, row: BOARD_CENTER.row + dr });
    }
  }
  return result;
}
