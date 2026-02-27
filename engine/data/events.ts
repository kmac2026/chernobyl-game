// CHERNOBYL – Event Deck  (canonical data, do not alter names)
// 36 Use Now + 16 Use Later + 1 Shuffle card = 53 total.
// Effect logic lives in engine/eventEffects.ts; this file is
// pure data so it can be imported without side-effects.

import { EventCard } from '../types';

// ----------------------------------------------------------------
// USE NOW cards
// ----------------------------------------------------------------
const USE_NOW: EventCard[] = [
  { id: 'defensive_instinct',    name: 'Defensive Instinct',    type: 'use_now', description: 'If you are attacked this round, roll +1 die in defense.' },
  { id: 'ambush_attack',         name: 'Ambush Attack',         type: 'use_now', description: 'All attackers win ties this round.' },
  { id: 'radiation_storm',       name: 'Radiation Storm',       type: 'use_now', description: "All players roll 1 die. The lowest roller loses 1 unit of the highest roller's choice (Queen excluded)." },
  { id: 'moment_of_panic',       name: 'Moment of Panic',       type: 'use_now', description: 'Each player must move their Queen if able.' },
  { id: 'scavenger_rush',        name: 'Scavenger Rush',        type: 'use_now', description: 'All children move +1 this turn.' },
  { id: 'resource_scarcity',     name: 'Resource Scarcity',     type: 'use_now', description: 'Waste cards place 1 fewer token this round.' },
  { id: 'chain_reaction',        name: 'Chain Reaction',        type: 'use_now', description: 'Draw and resolve 2 event cards immediately.' },
  { id: 'unnatural_calm',        name: 'Unnatural Calm',        type: 'use_now', description: 'No combat is allowed this round.' },
  { id: 'deep_cache',            name: 'Deep Cache',            type: 'use_now', description: 'Place 4 waste in a straight line from the center.' },
  { id: 'radiation_leak',        name: 'Radiation Leak',        type: 'use_now', description: 'Roll a die. Gain half the waste tokens instantly (rounded up).' },
  { id: 'toxic_cloud',           name: 'Toxic Cloud',           type: 'use_now', description: 'No waste may be collected this round.' },
  { id: 'center_heist',          name: 'Center Heist',          type: 'use_now', description: 'Collect all waste from the center 3×3 area.' },
  { id: 'over_exposure',         name: 'Over Exposure',         type: 'use_now', description: "All players roll a die. If odd, your children can't collect waste this turn." },
  { id: 'toxic_harvest',         name: 'Toxic Harvest',         type: 'use_now', description: 'All workers may collect waste this turn.' },
  { id: 'contaminated_stockpile',name: 'Contaminated Stockpile',type: 'use_now', description: 'Choose a player; they must discard half their waste (rounded down).' },
  { id: 'wall_jam',              name: 'Wall Jam',              type: 'use_now', description: 'No walls may be moved this round.' },
  { id: 'straight_ahead',        name: 'Straight Ahead',        type: 'use_now', description: 'You may move one of your units in a straight line until it hits a wall, in addition to your normal move.' },
  { id: 'emergency_dig',         name: 'Emergency Dig',         type: 'use_now', description: 'The current player may place a wall anywhere legal.' },
  { id: 'residual_energy_a',     name: 'Residual Energy',       type: 'use_now', description: 'The current player gains 2 waste instantly.' },
  { id: 'sealed_section',        name: 'Sealed Section',        type: 'use_now', description: 'Choose a 3×3 area; no movement is allowed through it this round.' },
  { id: 'stunted_growth',        name: 'Stunted Growth',        type: 'use_now', description: 'No evolutions are allowed this turn.' },
  { id: 'cannibal_instinct',     name: 'Cannibal Instinct',     type: 'use_now', description: 'All warriors may destroy friendly eggs to gain 1 waste this round.' },
  { id: 'toxic_headache',        name: 'Toxic Headache',        type: 'use_now', description: 'Your movement is halved this turn.' },
  { id: 'radioactive_paralysis', name: 'Radioactive Paralysis', type: 'use_now', description: 'You are unable to move this turn.' },
  { id: 'confused_children',     name: 'Confused Children',     type: 'use_now', description: 'Swap the positions of two children on the board.' },
  { id: 'time_distortion',       name: 'Time Distortion',       type: 'use_now', description: 'The next player takes two turns in a row.' },
  { id: 'party_time',            name: 'Party Time',            type: 'use_now', description: 'Roll a die. You may move a child, worker, and warrior this turn.' },
  { id: 'partial_cave_in',       name: 'Partial Cave-In',       type: 'use_now', description: 'Choose a wall; it is removed permanently.' },
  { id: 'nesting_season',        name: 'Nesting Season',        type: 'use_now', description: 'Your queen may lay one extra egg on route this turn if they move.' },  // USE_NOW continued:
  { id: 'radiated_growth',       name: 'Radiated Growth',       type: 'use_now', description: 'One egg instantly becomes a child for free.' },
  { id: 'mutation_surge',        name: 'Mutation Surge',        type: 'use_now', description: 'One egg, child, or worker may evolve for free.' },
  { id: 'infertile_ground',      name: 'Infertile Ground',      type: 'use_now', description: 'All queens cannot lay eggs this turn.' },
  { id: 'predator_frenzy',       name: 'Predator Frenzy',       type: 'use_now', description: 'All warriors roll +1 die this round.' },
  { id: 'toxic_saturation',      name: 'Toxic Saturation',      type: 'use_now', description: 'Children collect double waste this turn.' },
  { id: 'instant_shuffle',       name: 'Instant Shuffle',       type: 'use_now', description: 'Take all used cards and reshuffle them into the event deck.' },
  { id: 'residual_energy_b',     name: 'Residual Energy',       type: 'use_now', description: 'The current player gains 2 waste instantly.' },
];

// ----------------------------------------------------------------
// USE LATER cards
// ----------------------------------------------------------------
const USE_LATER: EventCard[] = [
  { id: 'second_chance',      name: 'Second Chance',      type: 'use_later', description: 'Play when you lose a battle to have a second chance (re-roll combat).' },
  { id: 'over_power',         name: 'Over Power',         type: 'use_later', description: 'Play before rolling combat. Add +1 hit to your result.' },
  { id: 'combat_retreat',     name: 'Combat Retreat',     type: 'use_later', description: 'Move your unit 1 space away and cancel the fight.' },
  { id: 'shielded_queen',     name: 'Shielded Queen',     type: 'use_later', description: 'Play when your queen is attacked. She rolls +2 dice this fight.' },
  { id: 'double_strike',      name: 'Double Strike',      type: 'use_later', description: 'Play before combat. If you win, attack another adjacent unit immediately.' },
  { id: 'powerful_children',  name: 'Powerful Children',  type: 'use_later', description: 'Your children can move an adjacent wall before they move this turn.' },
  { id: 'forced_detour',      name: 'Forced Detour',      type: 'use_later', description: 'You may move and control another player this turn (you collect the waste).' },
  { id: 'reposition_power',   name: 'Reposition Power',   type: 'use_later', description: 'Swap the positions of two of your units.' },
  { id: 'efficient_growth',   name: 'Efficient Growth',   type: 'use_later', description: 'Next evolution costs 0 waste.' },
  { id: 'warrior_reborn',     name: 'Warrior Reborn',     type: 'use_later', description: 'When a warrior dies, replace it with a child instead.' },
  { id: 'stored_energy',      name: 'Stored Energy',      type: 'use_later', description: 'Play anytime to gain +3 waste.' },
  { id: 'egg_shield',         name: 'Egg Shield',         type: 'use_later', description: 'All your eggs cannot be destroyed this round.' },
  { id: 'slip_through',       name: 'Slip Through',       type: 'use_later', description: 'Ignore enemy units for movement this turn.' },
  { id: 'super_sprint',       name: 'Super Sprint',       type: 'use_later', description: 'One unit gets +3 movement this turn.' },
  { id: 'egg_power',          name: 'Egg Power',          type: 'use_later', description: 'Gain +1 waste for every egg you eat.' },
  { id: 'home_base',          name: 'Home Base',          type: 'use_later', description: 'Instantly return your queen to your exit (starting point).' },
];

// ----------------------------------------------------------------
// SHUFFLE card
// ----------------------------------------------------------------
const SHUFFLE_CARD: EventCard = {
  id: 'shuffle',
  name: 'Shuffle',
  type: 'shuffle',
  description: 'Shuffle all discarded event cards back into the deck, then reinsert this card near the middle.',
};

// ----------------------------------------------------------------
// Full deck (ordered; will be shuffled at game start)
// ----------------------------------------------------------------
export const EVENT_DECK_BASE: readonly EventCard[] = [
  ...USE_NOW,
  ...USE_LATER,
  SHUFFLE_CARD,
] as const;

// Lookup by id
const _lookup = new Map<string, EventCard>(
  EVENT_DECK_BASE.map((c) => [c.id, c]),
);
export function getEventCardById(id: string): EventCard {
  const card = _lookup.get(id);
  if (!card) throw new Error(`Unknown event card id: ${id}`);
  return card;
}
