// CHERNOBYL – Game Engine  (Turn State Machine)
// All public functions are pure: they take GameState (+ RNG)
// and return a new GameState.  The caller is responsible for
// persisting state and triggering side-effects (AI, timers).

import {
  GameState, GameConfig, Player, Unit, Wall, Coord,
  MovementMode, TurnPhase, EventCard, WallOrientation,
  coordKey, coordLabel, coordsEqual, defaultTurnFlags,
} from './types';
import { RNG } from './rng';
// ----------------------------------------------------------
// Deck initialisation
// ----------------------------------------------------------

export function buildInitialDecks(rng: RNG): { wasteDeck: WasteCard[]; eventDeck: EventCard[] } {
  return {
    wasteDeck: rng.shuffle([...WASTE_DECK]),
    eventDeck: rng.shuffle([...EVENT_DECK_BASE]),
  };
}
import { buildInitialDecks, drawWasteCard, applySpawnWaste, drawEventCard } from './waste';
import { processDrawnEventCard, activateUseLaterCard } from "./waste";
import { selectKeptDice, unitAllowedInMode, getValidMoveTargets, applyMoveUnit, adjustSteps } from './movement';
import { canEvolve, applyEvolve, placeEgg, countUnits } from './evolution';
import { resolveCombat, canAttack } from './combat';
import { isValidWallPlacement, applyMoveWall, placeWallsRandomly, removeWall } from './walls';
import { isBoardConnected, getAdjacentCoords, manhattanDistance, straightLineMove } from './board';
import { placeWallsRandomly as placeWalls } from './walls';

// ----------------------------------------------------------------
// Exit positions per player count
// ----------------------------------------------------------------
const EXIT_POSITIONS: Record<number, Coord[]> = {
  2: [
    { col: 0,  row: 0  },  // P0: A1
    { col: 12, row: 12 },  // P1: M13
  ],
  3: [
    { col: 0,  row: 0  },  // P0: A1
    { col: 12, row: 0  },  // P1: M1
    { col: 0,  row: 12 },  // P2: A13
  ],
  4: [
    { col: 0,  row: 0  },  // P0: A1
    { col: 12, row: 0  },  // P1: M1
    { col: 0,  row: 12 },  // P2: A13
    { col: 12, row: 12 },  // P3: M13
  ],
};

const PLAYER_COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f39c12'];

// Wall counts per player count
const WALL_COUNTS: Record<number, number[]> = {
  2: [16, 16],
  3: [10, 10, 12],
  4: [8, 8, 8, 8],
};

// ----------------------------------------------------------------
// Initial state construction
// ----------------------------------------------------------------

export function createInitialState(config: GameConfig): GameState {
  const { players: playerConfigs, seed } = config;
  const n = playerConfigs.length;

  if (n < 2 || n > 4) throw new Error('2–4 players required');

  const rng = new RNG(seed);
  const exits = EXIT_POSITIONS[n];

  // Build players
  const players: Player[] = playerConfigs.map((cfg, i) => ({
    id: i,
    name: cfg.name,
    type: cfg.type,
    color: PLAYER_COLORS[i],
    exitPosition: exits[i],
    waste: 0,
    useLaterHand: [],
    alive: true,
    queenAlive: true,
  }));

  // Build starting units (queen on exit tile per player)
  const units: Unit[] = players.map((p) => ({
    id: `queen_${p.id}`,
    type: 'queen' as const,
    playerId: p.id,
    position: { ...p.exitPosition },
    alive: true,
  }));

  // Randomly place walls (32 total, distributed per rules)
  const wallCounts = WALL_COUNTS[n];
  let walls: Wall[] = [];
  for (let i = 0; i < n; i++) {
    walls = placeWalls(walls, wallCounts[i], rng, `p${i}`);
  }

  // Build decks
  const { wasteDeck, eventDeck } = buildInitialDecks(rng);

  const state: GameState = {
    players,
    currentPlayerIndex: 0,
    turnNumber: 1,
    units,
    walls,
    waste: {},
    wasteDeck,
    wasteDiscardPile: [],
    eventDeck,
    eventDiscardPile: [],
    pendingEvents: [],
    currentWasteCard: null,
    dice: [],
    keptDice: [],
    usedDiceCount: 0,
    movementMode: null,
    unitsMoved: [],
    queenMovedThisTurn: false,
    combatQueue: [],
    turnFlags: defaultTurnFlags(),
    pendingChoice: null,
    phase: 'draw_waste',
    log: [`Game started. Seed: ${seed}. ${n} players.`],
    rngState: rng.getState(),
    winner: null,
    winCondition: null,
  };

  return state;
}

// ----------------------------------------------------------------
// Win condition check
// ----------------------------------------------------------------

/**
 * Check whether the game has ended.  Called after each action
 * that can change queen state or position.
 * Returns updated state with winner/winCondition set if game over.
 */
export function checkWinConditions(state: GameState): GameState {
  if (state.winner !== null) return state;

  // Escape Victory: a queen is on an opponent's exit tile
  for (const unit of state.units) {
    if (!unit.alive || unit.type !== 'queen') continue;
    const owner = state.players[unit.playerId];
    if (!owner.queenAlive) continue;
    for (const player of state.players) {
      if (player.id === unit.playerId) continue;
      if (coordsEqual(unit.position, player.exitPosition)) {
        return {
          ...state,
          winner: unit.playerId,
          winCondition: 'escape',
          phase: 'game_over',
          log: [
            ...state.log,
            `GAME OVER: ${owner.name} wins by escape through ${player.name}'s exit!`,
          ],
        };
      }
    }
  }

  // Survival Victory: only one queen alive
  const livingQueens = state.players.filter((p) => p.queenAlive && p.alive);
  if (livingQueens.length === 1) {
    return {
      ...state,
      winner: livingQueens[0].id,
      winCondition: 'survival',
      phase: 'game_over',
      log: [
        ...state.log,
        `GAME OVER: ${livingQueens[0].name} wins by survival!`,
      ],
    };
  }

  // All queens dead (edge case – shouldn't happen with proper rules)
  if (livingQueens.length === 0) {
    return {
      ...state,
      winner: -1,
      winCondition: 'survival',
      phase: 'game_over',
      log: [...state.log, 'GAME OVER: All queens dead – draw!'],
    };
  }

  return state;
}

// ----------------------------------------------------------------
// Phase: draw_waste
// ----------------------------------------------------------------

export function actionDrawWaste(state: GameState): GameState {
  if (state.phase !== 'draw_waste') return state;
  const rng = RNG.fromState(state.rngState);
  let s = drawWasteCard(state, rng);
  s = { ...s, rngState: rng.getState() };

  // Immediately spawn waste
  const card = s.currentWasteCard!;
  s = applySpawnWaste(s, card);
  s = { ...s, phase: 'draw_event' };
  return s;
}

// ----------------------------------------------------------------
// Phase: draw_event
// ----------------------------------------------------------------

export function actionDrawEvent(state: GameState): GameState {
  if (state.phase !== 'draw_event') return state;
  const card = state.currentWasteCard;
  if (!card || !card.hasEventSymbol) {
    return { ...state, phase: 'roll_dice' };
  }

  const rng = RNG.fromState(state.rngState);
  const { state: s2, card: evCard } = drawEventCard(state, rng);
  if (!evCard) {
    return { ...s2, rngState: rng.getState(), phase: 'roll_dice' };
  }

  // Process the event card
  let s3 = processDrawnEventCard(s2, evCard, rng);
  s3 = { ...s3, rngState: rng.getState(), phase: 'roll_dice' };

  // Check win after event (some cards can destroy units)
  s3 = checkWinConditions(s3);
  if (s3.phase === 'game_over') return s3;

  return s3;
}

// ----------------------------------------------------------------
// Phase: roll_dice
// ----------------------------------------------------------------

export function actionRollDice(state: GameState): GameState {
  if (state.phase !== 'roll_dice') return state;
  const rng = RNG.fromState(state.rngState);
  const dice = rng.rollDice(3);
  return {
    ...state,
    dice,
    keptDice: [],
    usedDiceCount: 0,
    movementMode: null,
    unitsMoved: [],
    queenMovedThisTurn: false,
    combatQueue: [],
    rngState: rng.getState(),
    phase: 'choose_mode',
    log: [...state.log, `${state.players[state.currentPlayerIndex].name} rolled: ${dice.join(', ')}`],
  };
}

// ----------------------------------------------------------------
// Phase: choose_mode
// ----------------------------------------------------------------

export function actionChooseMode(state: GameState, mode: MovementMode): GameState {
  if (state.phase !== 'choose_mode') return state;
  const kept = selectKeptDice(state.dice, mode);
  const log = [
    ...state.log,
    `${state.players[state.currentPlayerIndex].name} chose ${mode} mode (kept dice: ${kept.join(', ')})`,
  ];

  // If paralyzed, skip straight to end
  if (state.turnFlags.paralyzed === state.currentPlayerIndex) {
    return {
      ...state,
      movementMode: mode,
      keptDice: kept,
      usedDiceCount: kept.length, // all used
      log: [...log, 'Radioactive Paralysis: cannot move.'],
      phase: 'resolve_combat',
    };
  }

  return {
    ...state,
    movementMode: mode,
    keptDice: kept,
    usedDiceCount: 0,
    log,
    phase: 'move_units',
  };
}

// ----------------------------------------------------------------
// Phase: move_units
// ----------------------------------------------------------------

/**
 * Move a unit to `dest`.  Validates the unit is allowed to move
 * in the current mode, and that the destination is valid.
 *
 * Returns updated state (phase stays 'move_units' until all dice used).
 */
export function actionMoveUnit(
  state: GameState,
  unitId: string,
  dest: Coord,
): GameState {
  if (state.phase !== 'move_units') return state;

  const unit = state.units.find((u) => u.id === unitId);
  if (!unit || !unit.alive) {
    return { ...state, log: [...state.log, 'Invalid unit.'] };
  }

  if (unit.playerId !== state.currentPlayerIndex) {
    return { ...state, log: [...state.log, 'Not your unit.'] };
  }

  const mode = state.movementMode!;

  // Mode restriction
  if (!unitAllowedInMode(unit.type, mode)) {
    return {
      ...state,
      log: [...state.log, `${unit.type} cannot move in ${mode} mode.`],
    };
  }

  // Queen/Warrior mode: only one warrior
  if (
    mode === 'queen_warrior' &&
    unit.type === 'warrior' &&
    state.unitsMoved.some((id) => {
      const u = state.units.find((u2) => u2.id === id);
      return u?.type === 'warrior';
    })
  ) {
    return { ...state, log: [...state.log, 'Only one warrior may move in queen_warrior mode.'] };
  }

  // Available dice
  if (state.usedDiceCount >= state.keptDice.length) {
    return { ...state, log: [...state.log, 'No dice remaining.'] };
  }

  const rawSteps = state.keptDice[state.usedDiceCount];
  const validTargets = getValidMoveTargets(unit, rawSteps, state);

  const destKey = coordKey(dest);
  if (!validTargets.has(destKey)) {
    return {
      ...state,
      log: [...state.log, `Cannot move ${unit.type} to ${coordLabel(dest)} (invalid target).`],
    };
  }

  // Apply movement
  let s = applyMoveUnit(state, unitId, dest);
  s = { ...s, usedDiceCount: s.usedDiceCount + 1 };

  // Check escape win
  s = checkWinConditions(s);
  if (s.phase === 'game_over') return s;

  // All dice consumed → advance to combat
  if (s.usedDiceCount >= s.keptDice.length) {
    s = { ...s, phase: 'resolve_combat' };
    s = buildCombatQueue(s);
  }

  return s;
}

/**
 * Player clicks "End Movement" without using all dice.
 */
export function actionEndMovement(state: GameState): GameState {
  if (state.phase !== 'move_units') return state;
  let s = { ...state, phase: 'resolve_combat' as TurnPhase };
  s = buildCombatQueue(s);
  return s;
}

// ----------------------------------------------------------------
// Combat queue building
// ----------------------------------------------------------------

function buildCombatQueue(state: GameState): GameState {
  if (state.turnFlags.unnaturalCalm) {
    return {
      ...state,
      combatQueue: [],
      log: [...state.log, 'Unnatural Calm: no combat this round.'],
      phase: 'egg_placement',
    };
  }

  const queue: Array<{ attackerId: string; targetId: string }> = [];
  const currentPlayer = state.currentPlayerIndex;

  // Current player's warriors can attack adjacent enemies
  const myWarriors = state.units.filter(
    (u) => u.alive && u.type === 'warrior' && u.playerId === currentPlayer,
  );

  for (const warrior of myWarriors) {
    for (const enemy of state.units) {
      if (!enemy.alive) continue;
      if (enemy.playerId === currentPlayer) continue;
      if (enemy.type === 'egg') continue;
      if (canAttack(warrior.position, enemy.position, state.walls)) {
        queue.push({ attackerId: warrior.id, targetId: enemy.id });
        break; // each warrior attacks one target
      }
    }
  }

  if (queue.length === 0) {
    return { ...state, combatQueue: [], phase: 'egg_placement' };
  }

  return { ...state, combatQueue: queue };
}

// ----------------------------------------------------------------
// Phase: resolve_combat
// ----------------------------------------------------------------

/**
 * Resolve the next item in the combat queue.
 * Call repeatedly until queue is empty, then advance phase.
 */
export function actionResolveCombat(state: GameState): GameState {
  if (state.phase !== 'resolve_combat') return state;
  if (state.combatQueue.length === 0) {
    return { ...state, phase: 'egg_placement' };
  }

  const rng = RNG.fromState(state.rngState);
  const [fight, ...rest] = state.combatQueue;
  const attacker = state.units.find((u) => u.id === fight.attackerId);
  const defender = state.units.find((u) => u.id === fight.targetId);

  if (!attacker || !attacker.alive || !defender || !defender.alive) {
    return { ...state, combatQueue: rest };
  }

  const result = resolveCombat(
    attacker.type, attacker.playerId,
    defender.type, defender.playerId,
    rng, state.turnFlags,
  );

  let units = [...state.units];
  let players = state.players.map((p) => ({ ...p }));
  const log = [
    ...state.log,
    `Combat: ${players[attacker.playerId].name}'s ${attacker.type} (${result.attackerDice}d→${result.attackerHits}h) ` +
      `vs ${players[defender.playerId].name}'s ${defender.type} (${result.defenderDice}d→${result.defenderHits}h) → ${result.outcome}`,
  ];

  if (result.outcome === 'attacker_wins') {
    units = killUnit(units, defender.id, players, state.turnFlags, log);
    if (defender.type === 'queen') {
      players = handleQueenDeath(players, units, defender.playerId, state.players.length, log);
      units = removePlayerEggsIfDeadQueen(units, defender.playerId, players, log);
    }
  } else if (result.outcome === 'defender_wins') {
    // Second Chance: attacker may re-roll if they have the flag
    if (state.turnFlags.secondChancePlayer === attacker.playerId) {
      log.push('Second Chance activated – re-rolling combat.');
      const result2 = resolveCombat(
        attacker.type, attacker.playerId,
        defender.type, defender.playerId,
        rng, { ...state.turnFlags, secondChancePlayer: null },
      );
      log.push(`Re-roll: ${result2.outcome}`);
      if (result2.outcome === 'attacker_wins') {
        units = killUnit(units, defender.id, players, state.turnFlags, log);
        if (defender.type === 'queen') {
          players = handleQueenDeath(players, units, defender.playerId, state.players.length, log);
          units = removePlayerEggsIfDeadQueen(units, defender.playerId, players, log);
        }
      } else if (result2.outcome === 'defender_wins') {
        units = killUnit(units, attacker.id, players, state.turnFlags, log);
      }
    } else {
      units = killUnit(units, attacker.id, players, state.turnFlags, log);
      if (attacker.type === 'queen') {
        players = handleQueenDeath(players, units, attacker.playerId, state.players.length, log);
        units = removePlayerEggsIfDeadQueen(units, attacker.playerId, players, log);
      }
    }
  }
  // tie: nothing happens

  let s: GameState = {
    ...state,
    units,
    players,
    combatQueue: rest,
    rngState: rng.getState(),
    log,
    turnFlags: {
      ...state.turnFlags,
      secondChancePlayer: null,
      overPowerPlayer: null,
    },
  };

  s = checkWinConditions(s);
  if (s.phase === 'game_over') return s;

  if (s.combatQueue.length === 0) {
    s = { ...s, phase: 'egg_placement' };
  }

  return s;
}

// ----------------------------------------------------------------
// Helpers for combat
// ----------------------------------------------------------------

function killUnit(
  units: Unit[],
  unitId: string,
  players: Player[],
  flags: ReturnType<typeof defaultTurnFlags>,
  log: string[],
): Unit[] {
  return units.map((u) => {
    if (u.id !== unitId) return u;
    // Warrior Reborn: replace warrior with child
    if (u.type === 'warrior' && flags.warriorReborn === u.playerId) {
      log.push(`Warrior Reborn: ${players[u.playerId].name}'s warrior becomes a child.`);
      return { ...u, type: 'child' as const };
    }
    log.push(`${players[u.playerId].name}'s ${u.type} is eliminated.`);
    return { ...u, alive: false };
  });
}

function handleQueenDeath(
  players: Player[],
  units: Unit[],
  queenPlayerId: number,
  totalPlayers: number,
  log: string[],
): Player[] {
  const updated = players.map((p) => {
    if (p.id !== queenPlayerId) return p;
    const newP = { ...p, queenAlive: false };
    if (totalPlayers === 2) {
      newP.alive = false;
      log.push(`${p.name}'s queen died – eliminated (2-player game).`);
    } else {
      log.push(`${p.name}'s queen died – stays in game but cannot win or lay eggs.`);
    }
    return newP;
  });
  return updated;
}

function removePlayerEggsIfDeadQueen(
  units: Unit[],
  queenPlayerId: number,
  players: Player[],
  log: string[],
): Unit[] {
  let removed = 0;
  const result = units.map((u) => {
    if (u.playerId === queenPlayerId && u.type === 'egg' && u.alive) {
      removed++;
      return { ...u, alive: false };
    }
    return u;
  });
  if (removed > 0) {
    log.push(`${players[queenPlayerId].name}'s ${removed} egg(s) removed (dead queen rule).`);
  }
  return result;
}

// ----------------------------------------------------------------
// Phase: egg_placement
// ----------------------------------------------------------------

export function actionPlaceEgg(state: GameState): GameState {
  if (state.phase !== 'egg_placement') return state;

  const currentPlayer = state.players[state.currentPlayerIndex];

  // Conditions that prevent egg placement:
  // - queen didn't move this turn
  // - queen is dead
  // - infertileGround flag
  // - dead queen (3-4 player: queenAlive=false)
  if (
    !state.queenMovedThisTurn ||
    !currentPlayer.queenAlive ||
    state.turnFlags.infertileGround
  ) {
    return { ...state, phase: 'evolution' };
  }

  const s = placeEgg(state, state.currentPlayerIndex);
  return { ...s, phase: 'evolution' };
}

// ----------------------------------------------------------------
// Phase: evolution
// ----------------------------------------------------------------

export function actionEvolveUnit(
  state: GameState,
  unitId: string,
  evolvedThisTurn: Set<string>,
): GameState {
  if (state.phase !== 'evolution') return state;

  const err = canEvolve(state, unitId, evolvedThisTurn);
  if (err) {
    return { ...state, log: [...state.log, `Cannot evolve: ${err.reason}`] };
  }

  const s = applyEvolve(state, unitId);
  return s;
}

export function actionEndEvolution(state: GameState): GameState {
  if (state.phase !== 'evolution') return state;
  return { ...state, phase: 'end_turn' };
}

// ----------------------------------------------------------------
// Phase: end_turn
// ----------------------------------------------------------------

export function actionEndTurn(state: GameState): GameState {
  if (state.phase !== 'end_turn') return state;

  // Find next alive player
  const n = state.players.length;
  let nextIdx = (state.currentPlayerIndex + 1) % n;
  let checked = 0;
  while (!state.players[nextIdx].alive && checked < n) {
    nextIdx = (nextIdx + 1) % n;
    checked++;
  }

  const extraTurn = state.turnFlags.extraTurnFor;

  // Turn number increments when we wrap back to player 0
  const newTurn =
    nextIdx <= state.currentPlayerIndex
      ? state.turnNumber + 1
      : state.turnNumber;

  const log = [
    ...state.log,
    `--- Turn ${newTurn}: ${state.players[nextIdx].name} ---`,
  ];

  let newState: GameState = {
    ...state,
    currentPlayerIndex: nextIdx,
    turnNumber: newTurn,
    dice: [],
    keptDice: [],
    usedDiceCount: 0,
    movementMode: null,
    unitsMoved: [],
    queenMovedThisTurn: false,
    combatQueue: [],
    currentWasteCard: null,
    turnFlags: defaultTurnFlags(),
    pendingChoice: null,
    phase: 'draw_waste',
    log,
  };

  // Time Distortion: if extraTurnFor is the next player, they get another turn immediately
  if (extraTurn === nextIdx) {
    newState = {
      ...newState,
      log: [...newState.log, `Time Distortion: ${state.players[nextIdx].name} takes an extra turn!`],
    };
    // The extra turn is already consumed (flag cleared above via defaultTurnFlags)
  }

  return newState;
}

// ----------------------------------------------------------------
// Use Later card activation  (can be called in any phase)
// ----------------------------------------------------------------

export function actionPlayUseLater(
  state: GameState,
  cardId: string,
): GameState {
  const rng = RNG.fromState(state.rngState);
  let s = activateUseLaterCard(state, cardId, rng);
  s = { ...s, rngState: rng.getState() };
  s = checkWinConditions(s);
  return s;
}

// ----------------------------------------------------------------
// Resolve pending choice (from event that needed player input)
// ----------------------------------------------------------------

export function actionResolveChoice(
  state: GameState,
  choiceId: string, // could be unitId, wallId, playerId string, etc.
): GameState {
  const choice = state.pendingChoice;
  if (!choice) return state;

  let s = { ...state, pendingChoice: null };

  switch (choice.type) {
    case 'choose_sprint_unit': {
      s = {
        ...s,
        turnFlags: { ...s.turnFlags, sprintUnit: choiceId },
        log: [...s.log, `Sprint granted to unit ${choiceId}.`],
      };
      break;
    }
    case 'choose_own_units_swap': {
      // Expected format: "unitId1:unitId2"
      const [id1, id2] = choiceId.split(':');
      const u1 = s.units.find((u) => u.id === id1);
      const u2 = s.units.find((u) => u.id === id2);
      if (u1 && u2) {
        s = {
          ...s,
          units: s.units.map((u) => {
            if (u.id === id1) return { ...u, position: { ...u2.position } };
            if (u.id === id2) return { ...u, position: { ...u1.position } };
            return u;
          }),
          log: [...s.log, `Swapped ${id1} and ${id2}.`],
        };
      }
      break;
    }
    case 'choose_own_unit': {
      // Generic – just log for now
      s = { ...s, log: [...s.log, `Choice resolved: ${choiceId}`] };
      break;
    }
    default:
      s = { ...s, log: [...s.log, `Choice resolved: ${choiceId}`] };
  }

  return s;
}

// ----------------------------------------------------------------
// Wall movement action
// ----------------------------------------------------------------

export function actionMoveWall(
  state: GameState,
  wallId: string,
  newOrientation: WallOrientation,
  newAnchorCol: number,
  newAnchorRow: number,
): GameState {
  return applyMoveWall(state, wallId, newOrientation, newAnchorCol, newAnchorRow);
}

// ----------------------------------------------------------------
// Straight-ahead bonus move (from event card)
// ----------------------------------------------------------------

export function actionStraightMove(
  state: GameState,
  unitId: string,
  dir: 'north' | 'south' | 'east' | 'west',
): GameState {
  if (state.turnFlags.straightAheadUnit !== '__pending__' &&
      state.turnFlags.straightAheadUnit !== unitId) {
    return state;
  }

  const unit = state.units.find((u) => u.id === unitId);
  if (!unit || !unit.alive) return state;

  const blocked = new Set(
    state.units
      .filter((u) => u.alive && u.id !== unitId && u.type !== 'egg')
      .map((u) => coordKey(u.position)),
  );

  const { dest } = straightLineMove(unit.position, dir, state.walls, blocked);

  let s = applyMoveUnit(state, unitId, dest);
  s = {
    ...s,
    turnFlags: { ...s.turnFlags, straightAheadUnit: null },
    log: [...s.log, `Straight Ahead: ${unit.type} moved to ${coordLabel(dest)}.`],
  };

  return checkWinConditions(s);
}

// ----------------------------------------------------------------
// Full auto-advance for phases that don't need player input
// ----------------------------------------------------------------

/**
 * Auto-advance through phases that are fully automatic.
 * Stops when a phase needs human input or the game is over.
 * Used by AI driver and for "instant" phases in the UI.
 */
export function autoAdvance(state: GameState): GameState {
  let s = state;
  let limit = 20; // prevent infinite loop

  while (limit-- > 0) {
    if (
      s.phase === 'game_over'    ||
      s.phase === 'choose_mode'  ||
      s.phase === 'move_units'   ||
      s.phase === 'evolution'    ||
      s.phase === 'awaiting_choice'
    ) {
      break;
    }

    switch (s.phase) {
      case 'draw_waste':
        s = actionDrawWaste(s);
        break;
      case 'draw_event':
        s = actionDrawEvent(s);
        break;
      case 'roll_dice':
        s = actionRollDice(s);
        break;
      case 'resolve_combat':
        s = actionResolveCombat(s);
        if (s.combatQueue.length > 0) continue; // Keep resolving
        break;
      case 'egg_placement':
        s = actionPlaceEgg(s);
        break;
      case 'end_turn':
        s = actionEndTurn(s);
        break;
      default:
        limit = 0; // stop on unknown phase
    }
  }

  return s;
}

// ----------------------------------------------------------------
// Utility exports for tests
// ----------------------------------------------------------------

export { EXIT_POSITIONS, WALL_COUNTS };
