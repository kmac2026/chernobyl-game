// ============================================================
// CHERNOBYL – Combat Engine
// Pure functions for combat resolution.
// Each 4+ on a d6 counts as 1 hit.
// Higher total hits wins; tie = no death.
// ============================================================

import { UnitType, TurnFlags } from './types';
import { RNG } from './rng';

// ----------------------------------------------------------
// Dice counts per unit type
// ----------------------------------------------------------
export const COMBAT_DICE: Record<UnitType, number> = {
  egg:     0, // eggs don't fight
  child:   1,
  worker:  2,
  warrior: 3,
  queen:   5,
};

/** Return the number of hits in a roll of `count` d6 dice. */
export function rollHits(count: number, rng: RNG): number {
  let hits = 0;
  for (let i = 0; i < count; i++) {
    if (rng.rollDie() >= 4) hits++;
  }
  return hits;
}

export interface CombatResult {
  attackerHits: number;
  defenderHits: number;
  attackerDice: number;
  defenderDice: number;
  outcome: 'attacker_wins' | 'defender_wins' | 'tie';
}

/**
 * Resolve combat between two units.
 *
 * Turn flags applied:
 *   - predatorFrenzy: if attacker is warrior, +1 attack die
 *   - defensiveInstinct: if defender belongs to the flagged player, +1 def die
 *   - ambushAttack: attacker wins ties
 *   - overPowerPlayer: if attacker belongs to this player, +1 to hit count
 *   - shieldedQueenPlayer: if defender queen & player matches, +2 def dice
 */
export function resolveCombat(
  attackerType: UnitType,
  attackerPlayerId: number,
  defenderType: UnitType,
  defenderPlayerId: number,
  rng: RNG,
  flags: TurnFlags,
): CombatResult {
  let aDice = COMBAT_DICE[attackerType];
  let dDice = COMBAT_DICE[defenderType];

  // Predator Frenzy: all warriors +1 attack die
  if (flags.predatorFrenzy && attackerType === 'warrior') aDice++;

  // Defensive Instinct: flagged player gains +1 def die when attacked
  if (flags.defensiveInstinct === defenderPlayerId) dDice++;

  // Shielded Queen: queen defender rolls +2 extra dice
  if (
    flags.shieldedQueenPlayer === defenderPlayerId &&
    defenderType === 'queen'
  )
    dDice += 2;

  let aHits = rollHits(aDice, rng);
  let dHits = rollHits(dDice, rng);

  // Over Power: flagged attacker gets +1 to their hit count
  if (flags.overPowerPlayer === attackerPlayerId) aHits++;

  let outcome: CombatResult['outcome'];
  if (aHits > dHits) {
    outcome = 'attacker_wins';
  } else if (dHits > aHits) {
    outcome = 'defender_wins';
  } else {
    // tie
    outcome = flags.ambushAttack ? 'attacker_wins' : 'tie';
  }

  return { attackerHits: aHits, defenderHits: dHits, attackerDice: aDice, defenderDice: dDice, outcome };
}

/**
 * True if the two units are adjacent (orthogonally) and no wall
 * sits between them.  Imported by gameEngine to build combat queue.
 */
import { Wall } from './types';
import { isWallBetween, manhattanDistance } from './board';
import { Coord } from './types';

export function canAttack(
  attackerPos: Coord,
  defenderPos: Coord,
  walls: Wall[],
): boolean {
  return (
    manhattanDistance(attackerPos, defenderPos) === 1 &&
    !isWallBetween(attackerPos, defenderPos, walls)
  );
}
