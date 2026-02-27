// ============================================================
// CHERNOBYL – Movement Engine
// Handles movement mode dice selection, valid-target calculation,
// and unit movement (with waste collection + egg destruction).
// ============================================================

import {
  GameState,
  MovementMode,
  Unit,
  UnitType,
  Coord,
  coordKey,
  coordsEqual,
  TurnFlags,
} from './types';
import { getReachableTiles, isWallBetween } from './board';

// ----------------------------------------------------------
// Dice selection per mode
// ----------------------------------------------------------

/** Sort descending */
function sortDesc(arr: number[]): number[] {
  return [...arr].sort((a, b) => b - a);
}

/**
 * Given 3 rolled dice, return the kept dice values for the
 * chosen movement mode.
 *
 * queen_warrior : keep 1 (highest)
 * worker        : keep 2 (drop lowest)
 * child         : keep all 3
 */
export function selectKeptDice(dice: number[], mode: MovementMode): number[] {
  const sorted = sortDesc(dice);
  switch (mode) {
    case 'queen_warrior': return [sorted[0]];
    case 'worker':        return [sorted[0], sorted[1]];
    case 'child':         return [...sorted];
  }
}

// ----------------------------------------------------------
// Movement constraints per mode
// ----------------------------------------------------------

/**
 * Returns true if the given unit type is allowed to move in the
 * given movement mode.
 *
 * queen_warrior : queen, warrior
 * worker        : worker, child  (workers or workers+child together)
 * child         : child only
 *
 * The queen_warrior mode also enforces that only ONE warrior
 * can move (tracked externally in GameState.unitsMoved).
 */
export function unitAllowedInMode(type: UnitType, mode: MovementMode): boolean {
  switch (mode) {
    case 'queen_warrior': return type === 'queen' || type === 'warrior';
    case 'worker':        return type === 'worker' || type === 'child';
    case 'child':         return type === 'child';
  }
}

// ----------------------------------------------------------
// Blocked-coord set
// ----------------------------------------------------------

/**
 * Builds the set of coord keys that BLOCK movement for the given
 * moving unit.
 *
 * Rules:
 * - Any alive, non-egg unit (of any player) blocks a coord UNLESS
 *   the mover is the unit itself.
 * - Eggs never block movement (warriors destroy them on entry;
 *   other units pass through).
 * - slipThrough flag: if the mover's player id matches
 *   flags.slipThrough, enemy units are ignored as blockers.
 */
export function buildBlockedSet(
  moverUnit: Unit,
  units: Unit[],
  flags: TurnFlags,
): Set<string> {
  const slipping = flags.slipThrough === moverUnit.playerId;
  const blocked = new Set<string>();
  for (const u of units) {
    if (!u.alive) continue;
    if (u.id === moverUnit.id) continue;
    if (u.type === 'egg') continue; // eggs never block
    if (slipping && u.playerId !== moverUnit.playerId) continue; // slip through
    blocked.add(coordKey(u.position));
  }
  return blocked;
}

// ----------------------------------------------------------
// Available steps for a unit in context
// ----------------------------------------------------------

/**
 * How many movement steps this unit may use from the current
 * kept-dice pool.  The first die is consumed when any unit moves;
 * in child/worker modes each die is independent.  For simplicity
 * the caller manages the dice pool and passes the value directly.
 *
 * Applies: movementHalved, paralyzed, scavengerRush, sprintUnit.
 */
export function adjustSteps(
  steps: number,
  unit: Unit,
  flags: TurnFlags,
): number {
  if (flags.paralyzed === unit.playerId) return 0;
  if (flags.movementHalved === unit.playerId) steps = Math.ceil(steps / 2);
  if (flags.scavengerRush && unit.type === 'child') steps += 1;
  if (flags.sprintUnit === unit.id) steps += 3;
  return steps;
}

// ----------------------------------------------------------
// Valid move targets
// ----------------------------------------------------------

/**
 * Returns the set of coord keys a unit can legally move to
 * given `rawSteps` dice steps (before flag adjustments).
 *
 * "Move up to N steps" (prototype simplification; exact movement
 * is desirable but can strand units in tight corridors).
 * We compute reachable tiles for each step value 1..adjustedSteps
 * and union them, making all reachable tiles within range valid.
 */
export function getValidMoveTargets(
  unit: Unit,
  rawSteps: number,
  state: GameState,
): Set<string> {
  const steps = adjustSteps(rawSteps, unit, state.turnFlags);
  if (steps <= 0) return new Set();

  const blocked = buildBlockedSet(unit, state.units, state.turnFlags);
  const sealedArea = state.turnFlags.sealedArea;

  const all = new Set<string>();
  // Union of all tiles reachable in exactly k steps, k=1..steps
  for (let k = 1; k <= steps; k++) {
    const set = getReachableTiles(
      unit.position,
      k,
      state.walls,
      blocked,
      sealedArea,
    );
    for (const key of set) all.add(key);
  }
  // Cannot stay on current tile (must move)
  all.delete(coordKey(unit.position));
  return all;
}

// ----------------------------------------------------------
// Apply movement to state (returns new state, no mutations)
// ----------------------------------------------------------

/**
 * Move unit `unitId` to `dest`.  Applies:
 * - Waste collection (queen/child; workers via toxicHarvest flag)
 * - Egg destruction for warriors moving through egg tiles
 * - nestingSeason: queen lays egg on each tile it passes through
 * Does NOT deduct dice or advance phase; caller handles that.
 */
export function applyMoveUnit(
  state: GameState,
  unitId: string,
  dest: Coord,
): GameState {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit || !unit.alive) return state;

  // Build an approximate path (BFS shortest)
  const blocked = buildBlockedSet(unit, state.units, state.turnFlags);
  const path = buildApproxPath(unit.position, dest, state, blocked);

  let newState = { ...state };
  let waste = { ...state.waste };
  const players = state.players.map((p) => ({ ...p }));
  let units = state.units.map((u) => ({ ...u }));
  const log = [...state.log];

  const collector = players[unit.playerId];
  const flags = state.turnFlags;

  // Process each tile on the path (excluding the start tile)
  for (let i = 1; i < path.length; i++) {
    const tile = path[i];
    const tileKey = coordKey(tile);

    // Warrior: destroy eggs on path
    if (unit.type === 'warrior') {
      const egg = units.find(
        (u) =>
          u.alive &&
          u.type === 'egg' &&
          coordsEqual(u.position, tile),
      );
      if (egg) {
        // Check egg shield
        if (flags.eggShield === egg.playerId) {
          log.push(
            `Warrior cannot destroy egg (Egg Shield active for ${players[egg.playerId].name})`,
          );
        } else {
          egg.alive = false;
          log.push(
            `${players[unit.playerId].name}'s Warrior destroyed an egg at ${tileKey}`,
          );
          if (flags.eggPower && flags.eggPower) {
            collector.waste += 1;
            log.push(`Egg Power: +1 waste`);
          }
          if (flags.cannibalInstinct && egg.playerId === unit.playerId) {
            collector.waste += 1;
            log.push(`Cannibal Instinct: +1 waste`);
          }
        }
      }
    }

    // Waste collection: queen, child (and worker if toxicHarvest)
    const canCollect =
      !flags.toxicCloud &&
      (unit.type === 'queen' ||
        (unit.type === 'child' && !(flags.overExposed === unit.playerId)) ||
        (unit.type === 'worker' && flags.toxicHarvest));

    if (canCollect && waste[tileKey]) {
      let amount = waste[tileKey];
      if (flags.toxicSaturation && unit.type === 'child') amount *= 2;
      collector.waste += amount;
      log.push(
        `${players[unit.playerId].name} collected ${amount} waste at ${tileKey}`,
      );
      delete waste[tileKey];
    }

    // Nesting Season: queen lays an extra egg on intermediate tiles
    if (flags.nestingSeason && unit.type === 'queen' && i < path.length - 1) {
      const eggId = `egg_${unit.playerId}_ns_${Date.now()}_${i}`;
      units.push({
        id: eggId,
        type: 'egg',
        playerId: unit.playerId,
        position: { ...tile },
        alive: true,
      });
      log.push(`Nesting Season: egg laid at ${tileKey}`);
    }
  }

  // Move unit to destination
  const unitIdx = units.findIndex((u) => u.id === unitId);
  units[unitIdx] = { ...units[unitIdx], position: { ...dest } };

  // Track queen movement
  let queenMovedThisTurn = state.queenMovedThisTurn;
  if (unit.type === 'queen') queenMovedThisTurn = true;

  newState = {
    ...newState,
    units,
    waste,
    players,
    queenMovedThisTurn,
    unitsMoved: [...state.unitsMoved, unitId],
    log,
  };

  return newState;
}

// ----------------------------------------------------------
// Path building helper
// ----------------------------------------------------------

/**
 * Build an approximate traversal path from `from` to `dest` via
 * BFS (same logic used by getShortestPath).  If no path exists
 * the unit stays put.
 */
function buildApproxPath(
  from: Coord,
  dest: Coord,
  state: GameState,
  blocked: Set<string>,
): Coord[] {
  if (coordsEqual(from, dest)) return [from];

  const visited = new Map<string, Coord | null>();
  const queue: Coord[] = [from];
  visited.set(coordKey(from), null);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const nb of getNeighbours(curr, state)) {
      const key = coordKey(nb);
      if (visited.has(key)) continue;
      if (blocked.has(key) && !coordsEqual(nb, dest)) continue;
      if (isWallBetween(curr, nb, state.walls)) continue;
      visited.set(key, curr);
      if (coordsEqual(nb, dest)) {
        return reconstructPath(from, dest, visited);
      }
      queue.push(nb);
    }
  }
  return [from]; // unreachable – stay put
}

function getNeighbours(c: Coord, state: GameState): Coord[] {
  const { BOARD_COLS, BOARD_ROWS } = { BOARD_COLS: 13, BOARD_ROWS: 13 };
  return [
    { col: c.col, row: c.row - 1 },
    { col: c.col, row: c.row + 1 },
    { col: c.col - 1, row: c.row },
    { col: c.col + 1, row: c.row },
  ].filter(
    (n) =>
      n.col >= 0 && n.col < BOARD_COLS && n.row >= 0 && n.row < BOARD_ROWS,
  );
}

function reconstructPath(
  from: Coord,
  to: Coord,
  prev: Map<string, Coord | null>,
): Coord[] {
  const path: Coord[] = [];
  let curr: Coord | null = to;
  while (curr) {
    path.unshift(curr);
    const p = prev.get(coordKey(curr));
    if (p === null || p === undefined) break;
    curr = p;
  }
  if (!coordsEqual(path[0], from)) path.unshift(from);
  return path;
}
