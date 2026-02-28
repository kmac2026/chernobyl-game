// ============================================================
// CHERNOBYL – AI Player  (shallow heuristic scoring)
// Implements playAITurn which drives an AI player through a
// complete turn using engine action functions.
// ============================================================

import {
  GameState,
  MovementMode,
  Coord,
  coordKey,
} from './types';
import { manhattanDistance } from './board';
import {
  autoAdvance,
  actionChooseMode,
  actionMoveUnit,
  actionEndMovement,
  actionResolveCombat,
  actionPlaceEgg,
  actionEndEvolution,
  actionEndTurn,
  actionEvolveUnit,
} from './gameEngine';
import { getValidMoveTargets } from './movement';
import { canEvolve, EVOLUTION_COST, EVOLUTION_RESULT } from './evolution';
import { coordFromKey } from './types';

// ----------------------------------------------------------------
// Entry point
// ----------------------------------------------------------------

/**
 * Drive an AI player through a complete turn.
 * Returns the state at the start of the next player's turn
 * (phase === 'draw_waste') or 'game_over'.
 */
export function playAITurn(state: GameState, _playerId: number): GameState {
  // Auto-advance through draw_waste, draw_event, roll_dice
  let s = autoAdvance(state);
  if (s.phase === 'game_over') return s;

  // Choose movement mode
  if (s.phase === 'choose_mode') {
    const mode = pickMovementMode(s);
    s = actionChooseMode(s, mode);
  }
  if (s.phase === 'game_over') return s;

  // Move units
  if (s.phase === 'move_units') {
    s = performAIMoves(s);
  }
  if (s.phase === 'game_over') return s;

  // Resolve combat
  while (s.phase === 'resolve_combat' && s.combatQueue.length > 0) {
    s = actionResolveCombat(s);
    if (s.phase === 'game_over') return s;
  }
  if (s.phase === 'resolve_combat') {
    s = actionResolveCombat(s);
  }
  if (s.phase === 'game_over') return s;

  // Egg placement
  if (s.phase === 'egg_placement') {
    s = actionPlaceEgg(s);
  }
  if (s.phase === 'game_over') return s;

  // Evolution
  if (s.phase === 'evolution') {
    s = performAIEvolutions(s);
    s = actionEndEvolution(s);
  }
  if (s.phase === 'game_over') return s;

  // End turn
  if (s.phase === 'end_turn') {
    s = actionEndTurn(s);
  }

  return s;
}

// ----------------------------------------------------------------
// Mode selection
// ----------------------------------------------------------------

function pickMovementMode(state: GameState): MovementMode {
  const pid = state.currentPlayerIndex;
  const myUnits = state.units.filter((u) => u.alive && u.playerId === pid);

  const hasWorker = myUnits.some((u) => u.type === 'worker');
  const hasChild = myUnits.some((u) => u.type === 'child');
  const hasWarrior = myUnits.some((u) => u.type === 'warrior');

  // Prefer worker mode if we have workers (collect waste + build)
  if (hasWorker || (hasChild && !hasWarrior)) return 'worker';
  // Child mode if we only have children
  if (hasChild && !hasWarrior) return 'child';
  // Default: queen_warrior for queen movement / combat
  return 'queen_warrior';
}

// ----------------------------------------------------------------
// Movement
// ----------------------------------------------------------------

function performAIMoves(state: GameState): GameState {
  let s = state;
  const pid = s.currentPlayerIndex;
  const mode = s.movementMode!;

  // Use all kept dice
  while (s.usedDiceCount < s.keptDice.length && s.phase === 'move_units') {
    const unit = pickUnitToMove(s, pid, mode);
    if (!unit) {
      s = actionEndMovement(s);
      break;
    }

    const rawSteps = s.keptDice[s.usedDiceCount];
    const targets = getValidMoveTargets(unit, rawSteps, s);

    if (targets.size === 0) {
      // No valid moves for this unit — skip die
      s = { ...s, usedDiceCount: s.usedDiceCount + 1 };
      if (s.usedDiceCount >= s.keptDice.length) {
        s = { ...s, phase: 'resolve_combat' as const };
      }
      continue;
    }

    const dest = pickBestTarget(s, unit.id, targets);
    s = actionMoveUnit(s, unit.id, dest);
    if (s.phase === 'game_over') return s;
  }

  if (s.phase === 'move_units') {
    s = actionEndMovement(s);
  }

  return s;
}

function pickUnitToMove(
  state: GameState,
  pid: number,
  mode: MovementMode,
): typeof state.units[0] | undefined {
  const eligible = state.units.filter((u) => {
    if (!u.alive || u.playerId !== pid) return false;
    if (state.unitsMoved.includes(u.id) && mode !== 'child' && mode !== 'worker') return false;
    // Mode restrictions
    if (mode === 'queen_warrior') return u.type === 'queen' || u.type === 'warrior';
    if (mode === 'worker') return u.type === 'worker' || u.type === 'child';
    if (mode === 'child') return u.type === 'child';
    return false;
  });

  if (eligible.length === 0) return undefined;

  // For queen_warrior mode, only one warrior allowed
  if (mode === 'queen_warrior') {
    const alreadyMovedWarrior = state.unitsMoved.some((id) => {
      const u = state.units.find((u2) => u2.id === id);
      return u?.type === 'warrior';
    });
    return eligible.find((u) => {
      if (u.type === 'warrior' && alreadyMovedWarrior) return false;
      return true;
    });
  }

  return eligible[0];
}

function pickBestTarget(
  state: GameState,
  unitId: string,
  targets: Set<string>,
): Coord {
  const unit = state.units.find((u) => u.id === unitId)!;
  const pid = state.currentPlayerIndex;
  const player = state.players[pid];

  // Find opponent exits (scoring: move queen toward any opponent exit)
  const opponentExits = state.players
    .filter((p) => p.id !== pid)
    .map((p) => p.exitPosition);

  let bestScore = -Infinity;
  let bestCoord: Coord = coordFromKey([...targets][0]);

  for (const key of targets) {
    const coord = coordFromKey(key);
    let score = 0;

    if (unit.type === 'queen') {
      // Move toward nearest opponent exit
      const minDist = Math.min(
        ...opponentExits.map((e) => manhattanDistance(coord, e)),
      );
      score += (26 - minDist) * 3; // closer = better

      // Collect waste along the way
      const wasteHere = state.waste[key] ?? 0;
      score += wasteHere * 2;

      // Avoid positions adjacent to enemy warriors
      const danger = countAdjacentEnemyWarriors(state, coord, pid);
      score -= danger * 5;
    } else if (unit.type === 'warrior') {
      // Move toward nearest enemy unit
      const nearestEnemy = nearestEnemyDist(state, coord, pid);
      score += (26 - nearestEnemy) * 2;

      // Defend own exit
      const exitDist = manhattanDistance(coord, player.exitPosition);
      score += Math.max(0, 5 - exitDist);
    } else if (unit.type === 'worker') {
      // Move toward waste
      const wasteHere = state.waste[key] ?? 0;
      score += wasteHere * 3;

      // Stay near exit for wall utility
      const exitDist = manhattanDistance(coord, player.exitPosition);
      score += Math.max(0, 4 - exitDist);
    } else if (unit.type === 'child') {
      // Children: collect waste
      const wasteHere = state.waste[key] ?? 0;
      score += wasteHere * 4;

      // Move toward cluster of waste
      score += countNearbyWaste(state, coord, 2);
    }

    if (score > bestScore) {
      bestScore = score;
      bestCoord = coord;
    }
  }

  return bestCoord;
}

function countAdjacentEnemyWarriors(
  state: GameState,
  pos: Coord,
  ownPlayerId: number,
): number {
  return state.units.filter((u) => {
    if (!u.alive || u.playerId === ownPlayerId) return false;
    if (u.type !== 'warrior') return false;
    return manhattanDistance(u.position, pos) === 1;
  }).length;
}

function nearestEnemyDist(
  state: GameState,
  pos: Coord,
  ownPlayerId: number,
): number {
  const enemies = state.units.filter(
    (u) => u.alive && u.playerId !== ownPlayerId && u.type !== 'egg',
  );
  if (enemies.length === 0) return 26;
  return Math.min(...enemies.map((e) => manhattanDistance(e.position, pos)));
}

function countNearbyWaste(state: GameState, pos: Coord, radius: number): number {
  let count = 0;
  for (const [key, amount] of Object.entries(state.waste)) {
    const c = coordFromKey(key);
    if (manhattanDistance(c, pos) <= radius) count += amount;
  }
  return count;
}

// ----------------------------------------------------------------
// Evolution
// ----------------------------------------------------------------

function performAIEvolutions(state: GameState): GameState {
  let s = state;
  const pid = s.currentPlayerIndex;
  const evolvedThisTurn = new Set<string>();

  // Priority: evolve eggs→children first, then children→workers
  const priority: Array<'egg' | 'child' | 'worker'> = ['egg', 'child', 'worker'];

  for (const fromType of priority) {
    const candidates = s.units.filter(
      (u) => u.alive && u.playerId === pid && u.type === fromType,
    );
    for (const unit of candidates) {
      const cost = EVOLUTION_COST[fromType] ?? 0;
      const player = s.players[pid];
      if (player.waste < cost) continue;
      if (canEvolve(s, unit.id, evolvedThisTurn) !== null) continue;
      s = actionEvolveUnit(s, unit.id, evolvedThisTurn);
      evolvedThisTurn.add(unit.id);
    }
  }

  return s;
}
