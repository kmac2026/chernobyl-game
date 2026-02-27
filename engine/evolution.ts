// ============================================================
// CHERNOBYL – Evolution Engine
// Handles unit evolution: Egg→Child→Worker→Warrior.
// One step per unit per turn; multiple units allowed per turn.
// ============================================================

import { GameState, Unit, UnitType, coordKey, coordsEqual } from './types';

// ----------------------------------------------------------
// Cost table
// ----------------------------------------------------------
export const EVOLUTION_COST: Partial<Record<UnitType, number>> = {
  egg:    1, // egg → child costs 1
  child:  2, // child → worker costs 2
  worker: 3, // worker → warrior costs 3
};

export const EVOLUTION_RESULT: Partial<Record<UnitType, UnitType>> = {
  egg:    'child',
  child:  'worker',
  worker: 'warrior',
};

// ----------------------------------------------------------
// Limits per type (max 3 of each non-egg, non-queen type)
// ----------------------------------------------------------
const MAX_PER_TYPE: Partial<Record<UnitType, number>> = {
  child:   3,
  worker:  3,
  warrior: 3,
};

/** Count alive units of a type belonging to a player. */
export function countUnits(
  units: Unit[],
  playerId: number,
  type: UnitType,
): number {
  return units.filter(
    (u) => u.alive && u.playerId === playerId && u.type === type,
  ).length;
}

// ----------------------------------------------------------
// Validation
// ----------------------------------------------------------

export interface EvolutionError {
  reason: string;
}

/**
 * Returns null if the evolution is legal, or an error object.
 * Checks:
 * - unit exists and is alive
 * - unit belongs to player
 * - unit has an evolvable type
 * - player has enough waste (unless efficientGrowth flag)
 * - stuntedGrowth flag not active
 * - result type won't exceed the 3-unit cap
 * - unit has not already evolved this turn (tracked externally)
 */
export function canEvolve(
  state: GameState,
  unitId: string,
  evolvedThisTurn: Set<string>,
): EvolutionError | null {
  const currentPlayer = state.players[state.currentPlayerIndex];

  if (!currentPlayer.queenAlive && currentPlayer.alive) {
    // Dead queen rule: cannot lay eggs → cannot evolve (no new eggs)
    // Actually rules allow evolution; only egg-laying is forbidden.
    // We keep evolution allowed for dead-queen players in 3-4 player games.
  }

  if (state.turnFlags.stuntedGrowth) {
    return { reason: 'Stunted Growth: no evolutions this turn.' };
  }

  const unit = state.units.find((u) => u.id === unitId);
  if (!unit || !unit.alive) return { reason: 'Unit not found or dead.' };
  if (unit.playerId !== state.currentPlayerIndex) {
    return { reason: 'Not your unit.' };
  }

  if (evolvedThisTurn.has(unitId)) {
    return { reason: 'Unit has already evolved this turn.' };
  }

  const nextType = EVOLUTION_RESULT[unit.type];
  if (!nextType) {
    return { reason: `${unit.type} cannot evolve further.` };
  }

  const cost = EVOLUTION_COST[unit.type]!;
  const isFree =
    state.turnFlags.efficientGrowth === state.currentPlayerIndex;
  if (!isFree && currentPlayer.waste < cost) {
    return {
      reason: `Need ${cost} waste, have ${currentPlayer.waste}.`,
    };
  }

  const maxCount = MAX_PER_TYPE[nextType];
  if (maxCount !== undefined) {
    const current = countUnits(state.units, state.currentPlayerIndex, nextType);
    if (current >= maxCount) {
      return {
        reason: `Already at max ${nextType} (${maxCount}).`,
      };
    }
  }

  return null; // OK
}

// ----------------------------------------------------------
// Apply evolution
// ----------------------------------------------------------

/**
 * Applies one evolution step to the unit.  Returns a new state.
 * Does NOT check legality – call canEvolve first.
 */
export function applyEvolve(
  state: GameState,
  unitId: string,
  isFreeOverride = false,
): GameState {
  const unit = state.units.find((u) => u.id === unitId)!;
  const nextType = EVOLUTION_RESULT[unit.type]!;
  const cost = EVOLUTION_COST[unit.type]!;
  const isFree =
    isFreeOverride ||
    state.turnFlags.efficientGrowth === state.currentPlayerIndex;

  const players = state.players.map((p) => ({ ...p }));
  if (!isFree) players[state.currentPlayerIndex].waste -= cost;

  const units = state.units.map((u) =>
    u.id === unitId ? { ...u, type: nextType as UnitType } : { ...u },
  );

  const log = [
    ...state.log,
    `${players[state.currentPlayerIndex].name}: ${unit.type} → ${nextType}${isFree ? ' (free)' : ` (−${cost} waste)`}`,
  ];

  // Clear efficientGrowth flag after use
  const turnFlags = isFree && !isFreeOverride
    ? { ...state.turnFlags, efficientGrowth: null }
    : state.turnFlags;

  return { ...state, units, players, log, turnFlags };
}

/**
 * Free-evolution variant used by event cards (Radiated Growth,
 * Mutation Surge).  Enforces the same cap check.
 */
export function applyFreeEvolve(
  state: GameState,
  unitId: string,
): GameState | { error: string } {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit || !unit.alive) return { error: 'Unit not found.' };

  const nextType = EVOLUTION_RESULT[unit.type];
  if (!nextType) return { error: `${unit.type} cannot evolve.` };

  const maxCount = MAX_PER_TYPE[nextType];
  if (maxCount !== undefined) {
    const current = countUnits(state.units, unit.playerId, nextType);
    if (current >= maxCount) return { error: `Max ${nextType} reached.` };
  }

  return applyEvolve(state, unitId, true);
}

// ----------------------------------------------------------
// Egg placement
// ----------------------------------------------------------

/** Place one egg at the queen's current position. */
export function placeEgg(state: GameState, playerId: number): GameState {
  const queen = state.units.find(
    (u) => u.alive && u.type === 'queen' && u.playerId === playerId,
  );
  if (!queen) return state;

  const eggId = `egg_${playerId}_${state.turnNumber}_${Date.now()}`;
  const newEgg: Unit = {
    id: eggId,
    type: 'egg',
    playerId,
    position: { ...queen.position },
    alive: true,
  };

  const log = [
    ...state.log,
    `${state.players[playerId].name} laid an egg at ${
      String.fromCharCode(65 + queen.position.col)
    }${queen.position.row + 1}`,
  ];

  return {
    ...state,
    units: [...state.units, newEgg],
    log,
  };
}
