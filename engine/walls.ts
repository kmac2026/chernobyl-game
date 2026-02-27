// ============================================================
// CHERNOBYL – Wall Engine
// Handles wall placement validation and worker wall movement.
// All placement rules:
//  - anchorCol and anchorRow must be 0–11
//  - walls cannot overlap existing walls
//  - placement must not fully seal the board (connectivity check)
//  - a worker can move one adjacent wall per turn
//    (at least one end of the wall must touch the worker's tile)
// ============================================================

import {
  Wall,
  WallOrientation,
  Coord,
  Unit,
  GameState,
  coordsEqual,
} from './types';
import { isBoardConnected, isValidCoord } from './board';

// ----------------------------------------------------------
// Overlap detection
// ----------------------------------------------------------

/**
 * Returns true if the two walls occupy the same Quoridor slot.
 * Two walls conflict if they share the same orientation and anchor,
 * OR if a horizontal and vertical cross at a shared intersection.
 */
export function wallsOverlap(a: Wall, b: Wall): boolean {
  if (a.orientation === b.orientation) {
    return a.anchorCol === b.anchorCol && a.anchorRow === b.anchorRow;
  }
  // Cross-check: a horizontal wall at (ac, ar) and a vertical wall
  // at (vc, vr) overlap if they share the central intersection.
  // Horizontal spans cols ac,ac+1 between rows ar,ar+1.
  // Vertical spans rows vr,vr+1 between cols vc,vc+1.
  // They cross when ac==vc and ar==vr (same intersection square).
  const [h, v] = a.orientation === 'horizontal' ? [a, b] : [b, a];
  return h.anchorCol === v.anchorCol && h.anchorRow === v.anchorRow;
}

/**
 * Returns true if `candidate` does not overlap any wall in
 * `existing`.
 */
export function wallFits(candidate: Wall, existing: Wall[]): boolean {
  return existing.every((w) => !wallsOverlap(candidate, w));
}

// ----------------------------------------------------------
// Placement validity
// ----------------------------------------------------------

/**
 * Fully validates a wall placement:
 * 1. Anchor in range 0–11 for both axes.
 * 2. Does not overlap existing walls.
 * 3. Board remains fully connected after placement.
 */
export function isValidWallPlacement(
  candidate: Wall,
  existingWalls: Wall[],
): boolean {
  if (
    candidate.anchorCol < 0 ||
    candidate.anchorCol > 11 ||
    candidate.anchorRow < 0 ||
    candidate.anchorRow > 11
  )
    return false;

  if (!wallFits(candidate, existingWalls)) return false;

  const withNew = [...existingWalls, candidate];
  return isBoardConnected(withNew);
}

// ----------------------------------------------------------
// Worker wall movement
// ----------------------------------------------------------

/**
 * Returns true if the given worker is adjacent to (touching) the
 * wall.  A wall "touches" the worker's tile if any of the four
 * endpoints of the wall are in a cell adjacent to the worker.
 *
 * Wall endpoints:
 * horizontal: cells (anchorCol, anchorRow), (anchorCol+1, anchorRow),
 *             (anchorCol, anchorRow+1), (anchorCol+1, anchorRow+1)
 * vertical:   same cells
 *
 * "Touching" = the wall's footprint (the two cells on either side
 * of the wall segment) is adjacent (distance ≤ 1) to the worker.
 */
export function workerCanReachWall(worker: Unit, wall: Wall): boolean {
  const footprint = getWallFootprint(wall);
  const wx = worker.position.col;
  const wy = worker.position.row;
  return footprint.some(
    (fp) => Math.abs(fp.col - wx) + Math.abs(fp.row - wy) <= 1,
  );
}

/**
 * The four cells that the wall "touches" (the two cells on each
 * side of the two-segment wall).
 */
export function getWallFootprint(wall: Wall): Coord[] {
  const { anchorCol: ac, anchorRow: ar } = wall;
  return [
    { col: ac, row: ar },
    { col: ac + 1, row: ar },
    { col: ac, row: ar + 1 },
    { col: ac + 1, row: ar + 1 },
  ];
}

/**
 * The worker can move a wall to a new position described by
 * (newOrientation, newAnchorCol, newAnchorRow) if:
 * 1. The new position is valid (in bounds, no overlap, connected).
 * 2. At least one end of the wall's new footprint still touches
 *    the worker's current tile.
 */
export function isValidWorkerWallMove(
  worker: Unit,
  wall: Wall,
  newOrientation: WallOrientation,
  newAnchorCol: number,
  newAnchorRow: number,
  otherWalls: Wall[],
): boolean {
  if (newAnchorCol < 0 || newAnchorCol > 11 || newAnchorRow < 0 || newAnchorRow > 11)
    return false;

  const candidate: Wall = {
    id: wall.id,
    orientation: newOrientation,
    anchorCol: newAnchorCol,
    anchorRow: newAnchorRow,
  };

  // Must not conflict with other walls (excluding the wall being moved)
  const others = otherWalls.filter((w) => w.id !== wall.id);
  if (!wallFits(candidate, others)) return false;

  // Board must remain connected
  const withMoved = [...others, candidate];
  if (!isBoardConnected(withMoved)) return false;

  // At least one footprint cell must be adjacent to or on the worker
  const footprint = getWallFootprint(candidate);
  const wx = worker.position.col;
  const wy = worker.position.row;
  return footprint.some(
    (fp) => Math.abs(fp.col - wx) + Math.abs(fp.row - wy) <= 1,
  );
}

// ----------------------------------------------------------
// Generate valid wall moves for a worker
// ----------------------------------------------------------

/**
 * Returns all legal new wall configurations a worker could move
 * the given wall to.  Enumerates all 2 × 12 × 12 = 288 possible
 * positions and filters to those that are legal.
 */
export function getValidWallMoves(
  worker: Unit,
  wall: Wall,
  allWalls: Wall[],
): Wall[] {
  const results: Wall[] = [];
  const others = allWalls.filter((w) => w.id !== wall.id);

  for (const orientation of ['horizontal', 'vertical'] as WallOrientation[]) {
    for (let ac = 0; ac <= 11; ac++) {
      for (let ar = 0; ar <= 11; ar++) {
        // Skip the current position (no-op)
        if (
          orientation === wall.orientation &&
          ac === wall.anchorCol &&
          ar === wall.anchorRow
        )
          continue;

        if (
          isValidWorkerWallMove(
            worker,
            wall,
            orientation,
            ac,
            ar,
            allWalls,
          )
        ) {
          results.push({ ...wall, orientation, anchorCol: ac, anchorRow: ar });
        }
      }
    }
  }

  return results;
}

// ----------------------------------------------------------
// Apply wall move to state
// ----------------------------------------------------------

export function applyMoveWall(
  state: GameState,
  wallId: string,
  newOrientation: WallOrientation,
  newAnchorCol: number,
  newAnchorRow: number,
): GameState {
  if (state.turnFlags.wallJam) {
    return {
      ...state,
      log: [...state.log, 'Wall Jam: walls cannot be moved this round.'],
    };
  }

  const wall = state.walls.find((w) => w.id === wallId);
  if (!wall) return state;

  const walls = state.walls.map((w) =>
    w.id === wallId
      ? { ...w, orientation: newOrientation, anchorCol: newAnchorCol, anchorRow: newAnchorRow }
      : w,
  );

  const log = [
    ...state.log,
    `Wall moved to ${newOrientation} at (${newAnchorCol},${newAnchorRow})`,
  ];

  return { ...state, walls, log };
}

// ----------------------------------------------------------
// Remove a wall (Partial Cave-In)
// ----------------------------------------------------------

export function removeWall(state: GameState, wallId: string): GameState {
  const walls = state.walls.filter((w) => w.id !== wallId);
  const log = [...state.log, `Wall ${wallId} removed permanently.`];
  return { ...state, walls, log };
}

// ----------------------------------------------------------
// Random valid wall placement (used during setup)
// ----------------------------------------------------------

import { RNG } from './rng';

/**
 * Attempt to place `count` walls randomly using the provided RNG.
 * Returns the updated wall array.  Skips positions that would seal
 * the board or overlap existing walls.
 */
export function placeWallsRandomly(
  existingWalls: Wall[],
  count: number,
  rng: RNG,
  idPrefix: string,
): Wall[] {
  const walls = [...existingWalls];
  let attempts = 0;
  let placed = 0;

  while (placed < count && attempts < count * 200) {
    attempts++;
    const orientation: WallOrientation =
      rng.next() > 0.5 ? 'horizontal' : 'vertical';
    const anchorCol = rng.nextInt(0, 11);
    const anchorRow = rng.nextInt(0, 11);
    const candidate: Wall = {
      id: `${idPrefix}_${placed}`,
      orientation,
      anchorCol,
      anchorRow,
    };
    if (isValidWallPlacement(candidate, walls)) {
      walls.push(candidate);
      placed++;
    }
  }
  return walls;
}
