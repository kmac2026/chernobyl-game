// ============================================================
// CHERNOBYL – Engine Types
// Source of truth for all game data structures.
// ============================================================

export const BOARD_COLS = 13; // A–M
export const BOARD_ROWS = 13; // 1–13

// ----------------------------------------------------------
// Coordinates
// col: 0–12  (A=0 … M=12)
// row: 0–12  (1→0 … 13→12)
// ----------------------------------------------------------
export interface Coord {
  col: number;
  row: number;
}

export function coordKey(c: Coord): string {
  return `${c.col},${c.row}`;
}

export function coordFromKey(key: string): Coord {
  const [col, row] = key.split(',').map(Number);
  return { col, row };
}

export function coordLabel(c: Coord): string {
  return `${String.fromCharCode(65 + c.col)}${c.row + 1}`;
}

export function parseCoordLabel(s: string): Coord {
  const col = s.charCodeAt(0) - 65;
  const row = parseInt(s.slice(1), 10) - 1;
  return { col, row };
}

export function coordsEqual(a: Coord, b: Coord): boolean {
  return a.col === b.col && a.row === b.row;
}

// ----------------------------------------------------------
// Units
// ----------------------------------------------------------
export type UnitType = 'queen' | 'warrior' | 'worker' | 'child' | 'egg';
export type PlayerType = 'human' | 'ai';

export interface Unit {
  id: string;
  type: UnitType;
  playerId: number;
  position: Coord;
  alive: boolean;
}

// ----------------------------------------------------------
// Walls  (Quoridor-style, 2-tile spans)
// horizontal wall at (anchorCol, anchorRow):
//   sits between rows anchorRow and anchorRow+1
//   spans cols anchorCol and anchorCol+1
//   blocks vertical movement through those two column edges
// vertical wall at (anchorCol, anchorRow):
//   sits between cols anchorCol and anchorCol+1
//   spans rows anchorRow and anchorRow+1
//   blocks horizontal movement through those two row edges
// Valid anchorCol: 0–11, valid anchorRow: 0–11
// ----------------------------------------------------------
export type WallOrientation = 'horizontal' | 'vertical';

export interface Wall {
  id: string;
  orientation: WallOrientation;
  anchorCol: number; // 0–11
  anchorRow: number; // 0–11
}

// ----------------------------------------------------------
// Cards
// ----------------------------------------------------------
export type EventTiming = 'use_now' | 'use_later' | 'shuffle';

export interface EventCard {
  id: string;
  name: string;
  type: EventTiming;
  description: string;
}

export interface WasteCard {
  id: number;
  coordinates: Coord[];
  hasEventSymbol: boolean;
}

// ----------------------------------------------------------
// Players
// ----------------------------------------------------------
export interface Player {
  id: number;
  name: string;
  type: PlayerType;
  color: string;
  exitPosition: Coord;
  waste: number;
  useLaterHand: EventCard[]; // max 3
  alive: boolean;           // false = eliminated (2-player queen death)
  queenAlive: boolean;      // false = dead queen (3-4 player)
}

// ----------------------------------------------------------
// Movement
// ----------------------------------------------------------
export type MovementMode = 'queen_warrior' | 'worker' | 'child';

// dice indices kept for each mode
// queen_warrior: keep 1 (highest)
// worker:        keep 2 (discard lowest)
// child:         keep all 3
export const MODE_KEPT_COUNT: Record<MovementMode, number> = {
  queen_warrior: 1,
  worker: 2,
  child: 3,
};

// ----------------------------------------------------------
// Turn flags  (reset each turn)
// ----------------------------------------------------------
export interface TurnFlags {
  // combat modifiers
  defensiveInstinct: number | null;   // player id – +1 def die when attacked
  ambushAttack: boolean;              // attackers win ties
  unnaturalCalm: boolean;             // no combat this round
  predatorFrenzy: boolean;            // warriors roll +1 die
  // movement modifiers
  toxicCloud: boolean;                // no waste collection
  wallJam: boolean;                   // no wall movement
  toxicSaturation: boolean;           // children collect double waste
  toxicHarvest: boolean;              // workers collect waste
  stuntedGrowth: boolean;             // no evolutions
  infertileGround: boolean;           // queens can't lay eggs
  nestingSeason: boolean;             // queen lays extra egg en route
  resourceScarcity: boolean;          // waste cards -1 token
  scavengerRush: boolean;             // children +1 movement
  sealedArea: Coord | null;           // top-left of 3×3 sealed zone
  eggShield: number | null;           // player id – eggs immune
  slipThrough: number | null;         // player id – ignore enemy units
  sprintUnit: string | null;          // unit id – +3 movement
  movementHalved: number | null;      // player id
  paralyzed: number | null;           // player id – can't move
  overExposed: number | null;         // player id – children can't collect
  cannibalInstinct: boolean;          // warriors eat friendly eggs for waste
  powerfulChildren: number | null;    // player id – children move walls
  efficientGrowth: number | null;     // player id – next evo free
  eggPower: boolean;                  // gain waste when egg destroyed
  warriorReborn: number | null;       // player id – dead warrior → child
  straightAheadUnit: string | null;   // unit with bonus straight-line move
  doubleStrikeUnit: string | null;    // unit that may attack again
  secondChancePlayer: number | null;  // player id – may re-roll lost combat
  overPowerPlayer: number | null;     // player id – +1 hit in combat
  shieldedQueenPlayer: number | null; // player id – queen +2 dice
  extraTurnFor: number | null;        // player id who gets double turn
  forcedQueenMove: boolean;           // Moment of Panic
}

export function defaultTurnFlags(): TurnFlags {
  return {
    defensiveInstinct: null,
    ambushAttack: false,
    unnaturalCalm: false,
    predatorFrenzy: false,
    toxicCloud: false,
    wallJam: false,
    toxicSaturation: false,
    toxicHarvest: false,
    stuntedGrowth: false,
    infertileGround: false,
    nestingSeason: false,
    resourceScarcity: false,
    scavengerRush: false,
    sealedArea: null,
    eggShield: null,
    slipThrough: null,
    sprintUnit: null,
    movementHalved: null,
    paralyzed: null,
    overExposed: null,
    cannibalInstinct: false,
    powerfulChildren: null,
    efficientGrowth: null,
    eggPower: false,
    warriorReborn: null,
    straightAheadUnit: null,
    doubleStrikeUnit: null,
    secondChancePlayer: null,
    overPowerPlayer: null,
    shieldedQueenPlayer: null,
    extraTurnFor: null,
    forcedQueenMove: false,
  };
}

// ----------------------------------------------------------
// Pending choice  (when an event card needs player input)
// ----------------------------------------------------------
export type PendingChoiceType =
  | 'choose_target_player'   // choose an opponent
  | 'choose_own_egg'         // choose one of your eggs
  | 'choose_any_unit'        // choose any unit on board
  | 'choose_own_unit'        // choose one of your units
  | 'choose_wall_remove'     // choose a wall to remove
  | 'choose_children_swap'   // choose 2 children to swap
  | 'choose_own_units_swap'  // choose 2 of your units to swap
  | 'choose_sprint_unit'     // choose unit to get +3 sprint
  | 'choose_straight_unit';  // choose unit for straight-ahead bonus

export interface PendingChoice {
  cardId: string;
  playerId: number;
  type: PendingChoiceType;
  prompt: string;
  validIds: string[]; // unit ids, wall ids, or player id strings
}

// ----------------------------------------------------------
// Turn phase state machine
// ----------------------------------------------------------
export type TurnPhase =
  | 'setup'               // before game starts
  | 'draw_waste'          // draw waste card (auto)
  | 'spawn_waste'         // place tokens (auto)
  | 'draw_event'          // conditional event draw (auto)
  | 'resolve_event_queue' // resolve pending Use Now / Use Later
  | 'awaiting_choice'     // pending card choice from player/ai
  | 'roll_dice'           // roll 3 dice (human clicks button)
  | 'choose_mode'         // human chooses movement mode
  | 'move_units'          // interactive movement
  | 'resolve_combat'      // resolve queued combats
  | 'egg_placement'       // auto place egg if queen moved
  | 'evolution'           // optional evolution step
  | 'end_turn'            // advance player, reset flags
  | 'game_over';          // game ended

// ----------------------------------------------------------
// Game state  (immutable: engine functions return new state)
// ----------------------------------------------------------
export interface GameState {
  // Players & turn
  players: Player[];
  currentPlayerIndex: number;
  turnNumber: number;

  // Board
  units: Unit[];
  walls: Wall[];
  waste: Record<string, number>; // coordKey → token count

  // Decks
  wasteDeck: WasteCard[];
  wasteDiscardPile: WasteCard[];
  eventDeck: EventCard[];
  eventDiscardPile: EventCard[];
  pendingEvents: EventCard[]; // queue to resolve (chain reaction support)

  // Current turn tracking
  currentWasteCard: WasteCard | null;
  dice: number[];                        // [d1, d2, d3]
  keptDice: number[];                    // values of dice kept by current mode
  usedDiceCount: number;                 // how many kept dice have been consumed
  movementMode: MovementMode | null;
  unitsMoved: string[];                  // unit ids moved this turn
  queenMovedThisTurn: boolean;

  // Combat queue: resolved in resolve_combat phase
  combatQueue: Array<{ attackerId: string; targetId: string }>;

  // Turn flags
  turnFlags: TurnFlags;

  // Pending player choice (event card needs input)
  pendingChoice: PendingChoice | null;

  // Phase
  phase: TurnPhase;

  // Logging
  log: string[];

  // RNG state (Mulberry32 internal state)
  rngState: number;

  // Outcome
  winner: number | null;
  winCondition: 'escape' | 'survival' | null;
}

// ----------------------------------------------------------
// Game config  (used to create initial state)
// ----------------------------------------------------------
export interface PlayerConfig {
  name: string;
  type: PlayerType;
}

export interface GameConfig {
  players: PlayerConfig[]; // 2–4 entries
  seed: number;
}
