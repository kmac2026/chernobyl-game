// ============================================================
// CHERNOBYL – Waste Engine
// Spawning waste tokens from waste cards, and applying the
// Shuffle card mechanic for the event deck.
// ============================================================

import {
  GameState,
  WasteCard,
  EventCard,
  Coord,
  coordKey,
  coordLabel,
} from './types';
import { WASTE_DECK } from './data/wasteDeck';
import { EVENT_DECK_BASE } from './data/events';
import { RNG } from './rng';
import { removeWall } from './walls';
import { applyFreeEvolve } from './evolution';

// ----------------------------------------------------------
// Build initial decks (exported for tests and engine)
// ----------------------------------------------------------

/** Shuffle waste + event decks and insert the shuffle card near the middle. */
export function buildInitialDecks(rng: RNG): { wasteDeck: WasteCard[]; eventDeck: EventCard[] } {
  const wasteDeck = rng.shuffle([...WASTE_DECK]);
  const shuffleCard = EVENT_DECK_BASE.find((c) => c.id === 'shuffle')!;
  const otherCards = EVENT_DECK_BASE.filter((c) => c.id !== 'shuffle');
  const shuffledOthers = rng.shuffle(otherCards);
  const lo = Math.floor(shuffledOthers.length / 3);
  const hi = Math.floor((2 * shuffledOthers.length) / 3);
  const insertAt = rng.nextInt(lo, Math.max(lo, hi));
  const eventDeck = [
    ...shuffledOthers.slice(0, insertAt),
    shuffleCard,
    ...shuffledOthers.slice(insertAt),
  ];
  return { wasteDeck, eventDeck };
}

// ----------------------------------------------------------
// Internal helpers used by event card effects
// ----------------------------------------------------------

const BOARD_CENTER: Coord = { col: 6, row: 6 };

function giveCurrentPlayerWaste(
  state: GameState,
  amount: number,
  reason: string,
): GameState {
  const players = state.players.map((p, i) =>
    i === state.currentPlayerIndex ? { ...p, waste: p.waste + amount } : p,
  );
  return {
    ...state,
    players,
    log: [
      ...state.log,
      `${reason}: ${players[state.currentPlayerIndex].name} gains ${amount} waste.`,
    ],
  };
}

function getCenterArea(): Coord[] {
  const coords: Coord[] = [];
  for (let dc = -1; dc <= 1; dc++) {
    for (let dr = -1; dr <= 1; dr++) {
      coords.push({ col: BOARD_CENTER.col + dc, row: BOARD_CENTER.row + dr });
    }
  }
  return coords;
}

function handleShuffleCard(state: GameState, rng: RNG): GameState {
  return applyShuffleCard(state, rng);
}

// ----------------------------------------------------------
// Waste spawning
// ----------------------------------------------------------

/**
 * Spawn waste tokens from the given waste card.
 * - resourceScarcity flag: remove 1 token from the card's count.
 * - Tokens stack on occupied cells.
 * Each coordinate on card gets exactly 1 token
 * (the card defines which cells receive tokens, not a multiplier).
 */
export function applySpawnWaste(state: GameState, card: WasteCard): GameState {
  const waste = { ...state.waste };
  const log = [...state.log];
  const scarcity = state.turnFlags.resourceScarcity;

  // How many coords to actually spawn
  const coords = scarcity
    ? card.coordinates.slice(0, Math.max(0, card.coordinates.length - 1))
    : card.coordinates;

  for (const coord of coords) {
    const key = coordKey(coord);
    waste[key] = (waste[key] ?? 0) + 1;
    log.push(`Waste spawned at ${coordLabel(coord)}`);
  }

  return { ...state, waste, log, currentWasteCard: card };
}

// ----------------------------------------------------------
// Waste deck management
// ----------------------------------------------------------

/**
 * Draw one waste card from the deck.  If the deck is empty,
 * reshuffle the discard pile.  Returns the new state with the card
 * moved to the discard pile and `currentWasteCard` set.
 */
export function drawWasteCard(state: GameState, rng: RNG): GameState {
  let deck = [...state.wasteDeck];
  let discard = [...state.wasteDiscardPile];

  if (deck.length === 0) {
    deck = rng.shuffle(discard);
    discard = [];
  }

  if (deck.length === 0) {
    // No cards at all – shouldn't happen with 50-card deck
    return { ...state, log: [...state.log, 'Waste deck empty!'] };
  }

  const card = deck[0];
  deck = deck.slice(1);
  discard = [...discard, card];

  const log = [
    ...state.log,
    `Waste card #${card.id} drawn${card.hasEventSymbol ? ' [EVENT]' : ''}`,
  ];

  return {
    ...state,
    wasteDeck: deck,
    wasteDiscardPile: discard,
    currentWasteCard: card,
    rngState: rng.getState(),
    log,
  };
}

// ----------------------------------------------------------
// Event deck management
// ----------------------------------------------------------

/**
 * Draw one event card from the event deck.  If the deck is
 * empty, return null (shuffle card handles recycling mid-game).
 */
export function drawEventCard(
  state: GameState,
  rng: RNG,
): { state: GameState; card: EventCard | null } {
  let deck = [...state.eventDeck];
  const discard = [...state.eventDiscardPile];

  if (deck.length === 0) {
    return { state, card: null };
  }

  const card = deck[0];
  deck = deck.slice(1);

  const log = [...state.log, `Event card drawn: "${card.name}"`];

  const newState: GameState = {
    ...state,
    eventDeck: deck,
    eventDiscardPile: [...discard, card],
    rngState: rng.getState(),
    log,
  };

  return { state: newState, card };
}

/**
 * Handle the Shuffle card:
 * 1. Shuffle all discarded event cards back into the deck.
 * 2. Reinsert the Shuffle card near the middle of the new deck.
 */
export function applyShuffleCard(state: GameState, rng: RNG): GameState {
  const shuffleCard = state.eventDiscardPile.find((c) => c.id === 'shuffle');
  const otherDiscard = state.eventDiscardPile.filter((c) => c.id !== 'shuffle');

  // Combine current deck + discards (excluding shuffle card itself)
  const combined = rng.shuffle([...state.eventDeck, ...otherDiscard]);

  // Reinsert shuffle card near the middle (between 1/3 and 2/3)
  const lo = Math.floor(combined.length / 3);
  const hi = Math.floor((2 * combined.length) / 3);
  const insertAt = rng.nextInt(lo, Math.max(lo, hi));
  const newDeck = [
    ...combined.slice(0, insertAt),
    ...(shuffleCard ? [shuffleCard] : []),
    ...combined.slice(insertAt),
  ];

  const log = [
    ...state.log,
    'Shuffle card: event discard reshuffled into deck.',
  ];

  return {
    ...state,
    eventDeck: newDeck,
    eventDiscardPile: [],
    rngState: rng.getState(),
    log,
  };
}

// ----------------------------------------------------------
// Build initial decks (called from createInitialState)
// ----------------------------------------------------------

/**
 * Shuffle waste + event decks and insert the shuffle card near
 * the middle of the event deck.
 */
type EffectFn = (state: GameState, rng: RNG) => GameState;

const USE_NOW_EFFECTS: Record<string, EffectFn> = {

  defensive_instinct(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, defensiveInstinct: state.currentPlayerIndex },
      log: [...state.log, 'Defensive Instinct: +1 defence die if attacked this round.'],
    };
  },

  ambush_attack(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, ambushAttack: true },
      log: [...state.log, 'Ambush Attack: attackers win ties this round.'],
    };
  },

  radiation_storm(state, rng) {
    const rolls = state.players.map((p) => ({
      playerId: p.id,
      name: p.name,
      roll: rng.rollDie(),
    }));
    const minRoll = Math.min(...rolls.map((r) => r.roll));
    const maxRoll = Math.max(...rolls.map((r) => r.roll));
    const loser = rolls.find((r) => r.roll === minRoll)!;
    const winner = rolls.find((r) => r.roll === maxRoll)!;

    let units = [...state.units];
    let log = [
      ...state.log,
      `Radiation Storm! Rolls: ${rolls.map((r) => `${r.name}:${r.roll}`).join(', ')}`,
    ];

    if (loser.playerId !== winner.playerId) {
      // Winner chooses a non-queen unit from the loser to destroy
      // (auto: pick weakest unit)
      const victims = units.filter(
        (u) =>
          u.alive &&
          u.playerId === loser.playerId &&
          u.type !== 'queen',
      );
      if (victims.length > 0) {
        // Pick the weakest (egg < child < worker < warrior)
        const priority = ['egg', 'child', 'worker', 'warrior'];
        victims.sort(
          (a, b) => priority.indexOf(a.type) - priority.indexOf(b.type),
        );
        const victim = victims[0];
        units = units.map((u) =>
          u.id === victim.id ? { ...u, alive: false } : u,
        );
        log.push(
          `${winner.name} eliminates ${state.players[loser.playerId].name}'s ${victim.type}.`,
        );
      } else {
        log.push(`${state.players[loser.playerId].name} has no non-queen units to lose.`);
      }
    } else {
      log.push('Tie in Radiation Storm – no unit lost.');
    }

    return { ...state, units, log, rngState: rng.getState() };
  },

  moment_of_panic(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, forcedQueenMove: true },
      log: [...state.log, 'Moment of Panic: all queens must move if able.'],
    };
  },

  scavenger_rush(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, scavengerRush: true },
      log: [...state.log, 'Scavenger Rush: children move +1 this turn.'],
    };
  },

  resource_scarcity(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, resourceScarcity: true },
      log: [...state.log, 'Resource Scarcity: waste cards place 1 fewer token.'],
    };
  },

  chain_reaction(state, rng) {
    // Draw 2 more event cards and resolve them
    let s = { ...state, log: [...state.log, 'Chain Reaction: drawing 2 extra events!'] };
    for (let i = 0; i < 2; i++) {
      const { state: s2, card } = drawEventCard(s, rng);
      if (!card) break;
      s = resolveUseNowCard(s2, card, rng);
    }
    return s;
  },

  unnatural_calm(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, unnaturalCalm: true },
      log: [...state.log, 'Unnatural Calm: no combat this round.'],
    };
  },

  deep_cache(state, _rng) {
    // Place 4 waste in a straight line from the center (east)
    const waste = { ...state.waste };
    const log = [...state.log, 'Deep Cache: 4 waste placed east of center.'];
    for (let i = 0; i < 4; i++) {
      const coord: Coord = { col: BOARD_CENTER.col + i, row: BOARD_CENTER.row };
      if (coord.col < 13) {
        const key = coordKey(coord);
        waste[key] = (waste[key] ?? 0) + 1;
        log.push(`Waste at ${coordLabel(coord)}`);
      }
    }
    return { ...state, waste, log };
  },

  radiation_leak(state, rng) {
    const roll = rng.rollDie();
    const gain = Math.ceil(roll / 2);
    return giveCurrentPlayerWaste(
      { ...state, rngState: rng.getState() },
      gain,
      `Radiation Leak (rolled ${roll})`,
    );
  },

  toxic_cloud(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, toxicCloud: true },
      log: [...state.log, 'Toxic Cloud: no waste collection this round.'],
    };
  },

  center_heist(state, _rng) {
    const area = getCenterArea();
    const waste = { ...state.waste };
    let total = 0;
    for (const c of area) {
      const key = coordKey(c);
      if (waste[key]) {
        total += waste[key];
        delete waste[key];
      }
    }
    const players = state.players.map((p, i) =>
      i === state.currentPlayerIndex ? { ...p, waste: p.waste + total } : p,
    );
    return {
      ...state,
      waste,
      players,
      log: [
        ...state.log,
        `Center Heist: ${players[state.currentPlayerIndex].name} collected ${total} waste from center.`,
      ],
    };
  },

  over_exposure(state, rng) {
    const logs: string[] = [];
    const rolls = state.players.map((p) => {
      const roll = rng.rollDie();
      logs.push(`${p.name} rolled ${roll} (${roll % 2 !== 0 ? 'odd – children blocked' : 'even – ok'})`);
      return { playerId: p.id, roll };
    });
    // For current player: if their roll is odd, set overExposed
    const myRoll = rolls[state.currentPlayerIndex].roll;
    const turnFlags = myRoll % 2 !== 0
      ? { ...state.turnFlags, overExposed: state.currentPlayerIndex }
      : state.turnFlags;
    return {
      ...state,
      turnFlags,
      rngState: rng.getState(),
      log: [...state.log, 'Over Exposure!', ...logs],
    };
  },

  toxic_harvest(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, toxicHarvest: true },
      log: [...state.log, 'Toxic Harvest: workers may collect waste this turn.'],
    };
  },

  contaminated_stockpile(state, _rng) {
    // Auto-target: richest opponent
    const opponents = state.players
      .filter((p, i) => i !== state.currentPlayerIndex && p.alive)
      .sort((a, b) => b.waste - a.waste);
    if (opponents.length === 0) return state;
    const target = opponents[0];
    const loss = Math.floor(target.waste / 2);
    const players = state.players.map((p) =>
      p.id === target.id ? { ...p, waste: p.waste - loss } : p,
    );
    return {
      ...state,
      players,
      log: [
        ...state.log,
        `Contaminated Stockpile: ${target.name} loses ${loss} waste.`,
      ],
    };
  },

  wall_jam(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, wallJam: true },
      log: [...state.log, 'Wall Jam: no wall movement this round.'],
    };
  },

  straight_ahead(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, straightAheadUnit: '__pending__' },
      log: [...state.log, 'Straight Ahead: choose a unit for a bonus straight-line move.'],
    };
  },

  emergency_dig(state, _rng) {
    return {
      ...state,
      log: [...state.log, 'Emergency Dig: current player may place a wall anywhere legal.'],
      pendingChoice: {
        cardId: 'emergency_dig',
        playerId: state.currentPlayerIndex,
        type: 'choose_own_unit', // repurposed: signals "place wall" action
        prompt: 'Emergency Dig: place a wall anywhere legal.',
        validIds: ['__place_wall__'],
      },
    };
  },

  residual_energy_a: (state, _rng) => giveCurrentPlayerWaste(state, 2, 'Residual Energy'),
  residual_energy_b: (state, _rng) => giveCurrentPlayerWaste(state, 2, 'Residual Energy'),

  sealed_section(state, _rng) {
    // Seal the center 3×3 (simplified – UI can let human choose corner)
    const sealedArea: Coord = { col: BOARD_CENTER.col - 1, row: BOARD_CENTER.row - 1 };
    return {
      ...state,
      turnFlags: { ...state.turnFlags, sealedArea },
      log: [...state.log, 'Sealed Section: center 3×3 is impassable this round.'],
    };
  },

  stunted_growth(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, stuntedGrowth: true },
      log: [...state.log, 'Stunted Growth: no evolutions this turn.'],
    };
  },

  cannibal_instinct(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, cannibalInstinct: true },
      log: [...state.log, 'Cannibal Instinct: warriors may eat friendly eggs for +1 waste.'],
    };
  },

  toxic_headache(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, movementHalved: state.currentPlayerIndex },
      log: [...state.log, 'Toxic Headache: your movement is halved.'],
    };
  },

  radioactive_paralysis(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, paralyzed: state.currentPlayerIndex },
      log: [...state.log, 'Radioactive Paralysis: you cannot move this turn.'],
    };
  },

  confused_children(state, rng) {
    const children = state.units.filter(
      (u) => u.alive && u.type === 'child',
    );
    if (children.length < 2) {
      return { ...state, log: [...state.log, 'Confused Children: fewer than 2 children on board.'] };
    }
    // Pick two at random
    const shuffled = rng.shuffle(children);
    const [a, b] = shuffled;
    const units = state.units.map((u) => {
      if (u.id === a.id) return { ...u, position: { ...b.position } };
      if (u.id === b.id) return { ...u, position: { ...a.position } };
      return u;
    });
    return {
      ...state,
      units,
      rngState: rng.getState(),
      log: [
        ...state.log,
        `Confused Children: swapped children at ${coordLabel(a.position)} and ${coordLabel(b.position)}.`,
      ],
    };
  },

  time_distortion(state, _rng) {
    // Next player in turn order gets an extra turn.
    const nextIdx = (state.currentPlayerIndex + 1) % state.players.length;
    return {
      ...state,
      turnFlags: { ...state.turnFlags, extraTurnFor: nextIdx },
      log: [...state.log, `Time Distortion: ${state.players[nextIdx].name} will take two turns.`],
    };
  },

  party_time(state, rng) {
    const roll = rng.rollDie();
    return {
      ...state,
      rngState: rng.getState(),
      log: [
        ...state.log,
        `Party Time: rolled ${roll}. You may move a child, worker, and warrior with it.`,
      ],
      // Store bonus in keptDice so movement phase can use it
      keptDice: [...state.keptDice, roll],
    };
  },

  partial_cave_in(state, rng) {
    if (state.walls.length === 0) {
      return { ...state, log: [...state.log, 'No walls to remove.'] };
    }
    // Auto: remove a random wall (human UI would prompt for choice)
    const idx = rng.nextInt(0, state.walls.length - 1);
    const wall = state.walls[idx];
    return removeWall(
      { ...state, rngState: rng.getState() },
      wall.id,
    );
  },

  nesting_season(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, nestingSeason: true },
      log: [...state.log, 'Nesting Season: your queen lays an extra egg on route.'],
    };
  },

  radiated_growth(state, _rng) {
    // Free egg → child
    const egg = state.units.find(
      (u) =>
        u.alive &&
        u.type === 'egg' &&
        u.playerId === state.currentPlayerIndex,
    );
    if (!egg) {
      return { ...state, log: [...state.log, 'Radiated Growth: no egg to evolve.'] };
    }
    const result = applyFreeEvolve(state, egg.id);
    if ('error' in result) {
      return { ...state, log: [...state.log, `Radiated Growth: ${result.error}`] };
    }
    return { ...result, log: [...result.log, 'Radiated Growth: egg → child for free!'] };
  },

  mutation_surge(state, _rng) {
    // Free evolution for one egg/child/worker
    const candidates = state.units.filter(
      (u) =>
        u.alive &&
        u.playerId === state.currentPlayerIndex &&
        (u.type === 'egg' || u.type === 'child' || u.type === 'worker'),
    );
    if (candidates.length === 0) {
      return { ...state, log: [...state.log, 'Mutation Surge: no eligible units.'] };
    }
    // Pick most evolved candidate for best effect
    const priority = ['worker', 'child', 'egg'];
    candidates.sort(
      (a, b) => priority.indexOf(a.type) - priority.indexOf(b.type),
    );
    const result = applyFreeEvolve(state, candidates[0].id);
    if ('error' in result) {
      return { ...state, log: [...state.log, `Mutation Surge: ${result.error}`] };
    }
    return { ...result, log: [...result.log, 'Mutation Surge: free evolution!'] };
  },

  infertile_ground(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, infertileGround: true },
      log: [...state.log, 'Infertile Ground: queens cannot lay eggs this turn.'],
    };
  },

  predator_frenzy(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, predatorFrenzy: true },
      log: [...state.log, 'Predator Frenzy: warriors roll +1 die this round.'],
    };
  },

  toxic_saturation(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, toxicSaturation: true },
      log: [...state.log, 'Toxic Saturation: children collect double waste.'],
    };
  },

  instant_shuffle(state, rng) {
    return applyShuffleCard(state, rng);
  },
};

// ----------------------------------------------------------------
// USE LATER activation handlers
// ----------------------------------------------------------------

export const USE_LATER_EFFECTS: Record<string, EffectFn> = {

  second_chance(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, secondChancePlayer: state.currentPlayerIndex },
      log: [...state.log, 'Second Chance: you may re-roll if you lose combat.'],
    };
  },

  over_power(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, overPowerPlayer: state.currentPlayerIndex },
      log: [...state.log, 'Over Power: +1 hit in your next combat.'],
    };
  },

  combat_retreat(state, _rng) {
    // Handled in gameEngine combat phase: if this flag is set, allow retreat.
    return {
      ...state,
      log: [...state.log, 'Combat Retreat: choose a unit to retreat 1 space.'],
      pendingChoice: {
        cardId: 'combat_retreat',
        playerId: state.currentPlayerIndex,
        type: 'choose_own_unit',
        prompt: 'Choose a unit to retreat 1 space and cancel combat.',
        validIds: state.units
          .filter((u) => u.alive && u.playerId === state.currentPlayerIndex && u.type !== 'egg')
          .map((u) => u.id),
      },
    };
  },

  shielded_queen(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, shieldedQueenPlayer: state.currentPlayerIndex },
      log: [...state.log, 'Shielded Queen: your queen rolls +2 dice if attacked.'],
    };
  },

  double_strike(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, doubleStrikeUnit: '__pending__' },
      log: [...state.log, 'Double Strike: if you win combat, you may attack again.'],
    };
  },

  powerful_children(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, powerfulChildren: state.currentPlayerIndex },
      log: [...state.log, 'Powerful Children: your children may move an adjacent wall.'],
    };
  },

  forced_detour(state, _rng) {
    // Complex card – notify via log; AI auto-handles
    return {
      ...state,
      log: [...state.log, 'Forced Detour played (control another player this turn – advanced).'],
    };
  },

  reposition_power(state, _rng) {
    return {
      ...state,
      pendingChoice: {
        cardId: 'reposition_power',
        playerId: state.currentPlayerIndex,
        type: 'choose_own_units_swap',
        prompt: 'Reposition Power: choose 2 of your units to swap positions.',
        validIds: state.units
          .filter((u) => u.alive && u.playerId === state.currentPlayerIndex)
          .map((u) => u.id),
      },
      log: [...state.log, 'Reposition Power: swap two of your units.'],
    };
  },

  efficient_growth(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, efficientGrowth: state.currentPlayerIndex },
      log: [...state.log, 'Efficient Growth: next evolution is free.'],
    };
  },

  warrior_reborn(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, warriorReborn: state.currentPlayerIndex },
      log: [...state.log, 'Warrior Reborn: your next fallen warrior becomes a child.'],
    };
  },

  stored_energy: (state, _rng) => giveCurrentPlayerWaste(state, 3, 'Stored Energy'),

  egg_shield(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, eggShield: state.currentPlayerIndex },
      log: [...state.log, 'Egg Shield: your eggs cannot be destroyed this round.'],
    };
  },

  slip_through(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, slipThrough: state.currentPlayerIndex },
      log: [...state.log, 'Slip Through: ignore enemy units for movement this turn.'],
    };
  },

  super_sprint(state, _rng) {
    return {
      ...state,
      pendingChoice: {
        cardId: 'super_sprint',
        playerId: state.currentPlayerIndex,
        type: 'choose_sprint_unit',
        prompt: 'Super Sprint: choose a unit to grant +3 movement.',
        validIds: state.units
          .filter((u) => u.alive && u.playerId === state.currentPlayerIndex && u.type !== 'egg')
          .map((u) => u.id),
      },
      log: [...state.log, 'Super Sprint: choose a unit for +3 movement.'],
    };
  },

  egg_power(state, _rng) {
    return {
      ...state,
      turnFlags: { ...state.turnFlags, eggPower: true },
      log: [...state.log, 'Egg Power: gain +1 waste per egg destroyed this turn.'],
    };
  },

  home_base(state, _rng) {
    const queen = state.units.find(
      (u) =>
        u.alive &&
        u.type === 'queen' &&
        u.playerId === state.currentPlayerIndex,
    );
    if (!queen) {
      return { ...state, log: [...state.log, 'Home Base: no queen to teleport.'] };
    }
    const exit = state.players[state.currentPlayerIndex].exitPosition;
    const units = state.units.map((u) =>
      u.id === queen.id ? { ...u, position: { ...exit } } : u,
    );
    return {
      ...state,
      units,
      log: [
        ...state.log,
        `Home Base: ${state.players[state.currentPlayerIndex].name}'s queen teleported to exit.`,
      ],
    };
  },
};

// ----------------------------------------------------------------
// Dispatch
// ----------------------------------------------------------------

/**
 * Resolve a Use Now card immediately.
 * (Use Later cards are added to the player's hand.)
 */
export function resolveUseNowCard(
  state: GameState,
  card: EventCard,
  rng: RNG,
): GameState {
  const handler = USE_NOW_EFFECTS[card.id];
  if (!handler) {
    return {
      ...state,
      log: [...state.log, `[WARN] No handler for Use Now card: ${card.name}`],
    };
  }
  return handler(state, rng);
}

/**
 * Activate a Use Later card from the player's hand.
 * Removes it from the hand and resolves the effect.
 */
export function activateUseLaterCard(
  state: GameState,
  cardId: string,
  rng: RNG,
): GameState {
  const currentPlayer = state.players[state.currentPlayerIndex];
  const cardIdx = currentPlayer.useLaterHand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) {
    return { ...state, log: [...state.log, `Card ${cardId} not in hand.`] };
  }

  // Remove from hand
  const players = state.players.map((p, i) =>
    i === state.currentPlayerIndex
      ? {
          ...p,
          useLaterHand: p.useLaterHand.filter((_, idx) => idx !== cardIdx),
        }
      : p,
  );

  const card = currentPlayer.useLaterHand[cardIdx];

  // Move to discard
  const eventDiscardPile = [...state.eventDiscardPile, card];

  let s: GameState = { ...state, players, eventDiscardPile };

  const handler = USE_LATER_EFFECTS[cardId];
  if (!handler) {
    return {
      ...s,
      log: [...s.log, `[WARN] No handler for Use Later card: ${card.name}`],
    };
  }
  return handler(s, rng);
}

/**
 * Process a drawn event card:
 * - Use Now: resolve immediately.
 * - Use Later: add to player's hand (if < 3).
 * - Shuffle: reshuffle deck.
 */
export function processDrawnEventCard(
  state: GameState,
  card: EventCard,
  rng: RNG,
): GameState {
  if (card.type === 'shuffle') {
    return handleShuffleCard(state, rng);
  }

  if (card.type === 'use_now') {
    return resolveUseNowCard(state, card, rng);
  }



  // use_later
  const currentPlayer = state.players[state.currentPlayerIndex];
  if (currentPlayer.useLaterHand.length >= 3) {
    return {
      ...state,
      log: [
        ...state.log,
        `${currentPlayer.name} hand full (3). Use Later card "${card.name}" discarded.`,
      ],
      eventDiscardPile: [...state.eventDiscardPile, card],
    };
  }

  const players = state.players.map((p, i) =>
    i === state.currentPlayerIndex
      ? { ...p, useLaterHand: [...p.useLaterHand, card] }
      : p,
  );

  return {
    ...state,
    players,
    log: [
      ...state.log,
      `${currentPlayer.name} takes "${card.name}" into hand.`,
    ],
  };
}


