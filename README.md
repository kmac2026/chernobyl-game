# CHERNOBYL – Game Engine

Prototype rules engine for the CHERNOBYL strategy board game.
Supports 2–4 players (any mix of Human / AI), local hotseat play.

## Quick Start

```bash
npm install
npm test          # run all engine tests
npm run dev       # start dev server (UI – not yet built)
```

## Project Structure

```
chernobyl-game/
├── engine/                   # Pure TypeScript rules engine
│   ├── types.ts              # All type definitions & coordinate helpers
│   ├── rng.ts                # Mulberry32 seedable PRNG
│   ├── board.ts              # Board utilities: pathfinding, wall queries
│   ├── combat.ts             # Combat resolution
│   ├── movement.ts           # Movement modes, dice selection, unit moves
│   ├── evolution.ts          # Evolution (Egg→Child→Worker→Warrior)
│   ├── walls.ts              # Wall placement & worker wall movement
│   ├── waste.ts              # Waste spawning & deck management
│   ├── eventEffects.ts       # All event card effect handlers
│   ├── ai.ts                 # Heuristic AI player
│   ├── gameEngine.ts         # Turn state machine (pure functions)
│   └── data/
│       ├── events.ts         # Canonical event card data (53 cards)
│       └── wasteDeck.ts      # Canonical waste card data (50 cards)
├── tests/
│   ├── combat.test.ts        # Combat resolution tests
│   ├── movement.test.ts      # Movement & wall-blocking tests
│   ├── evolution.test.ts     # Evolution, caps, egg placement
│   ├── walls.test.ts         # Wall placement & sealing prevention
│   ├── events.test.ts        # Event deck, shuffle card, card effects
│   └── turnOrder.test.ts     # Turn order, dead queen rule, win conditions
└── src/                      # React UI (to be added)
```

## Engine Architecture

The engine is built as **pure functions** over an immutable `GameState`:

```typescript
// Every action returns a new state — no mutations
function actionRollDice(state: GameState): GameState
function actionChooseMode(state: GameState, mode: MovementMode): GameState
function actionMoveUnit(state: GameState, unitId: string, dest: Coord): GameState
// ...
```

### Coordinate System

| Label | col (0-indexed) | row (0-indexed) |
|-------|----------------|-----------------|
| A1    | 0              | 0               |
| M13   | 12             | 12              |

### Turn Phase Sequence

```
draw_waste → draw_event → roll_dice → choose_mode
  → move_units → resolve_combat → egg_placement
  → evolution → end_turn → (repeat)
```

### Movement Modes

| Mode          | Dice kept  | Eligible units               |
|---------------|-----------|------------------------------|
| queen_warrior | 1 (max)   | Queen, ≤1 Warrior (splittable) |
| worker        | 2 (top 2) | Workers, Children             |
| child         | 3 (all)   | Children only                 |

### Evolution Costs

| From   | To      | Waste cost |
|--------|---------|-----------|
| Egg    | Child   | 1         |
| Child  | Worker  | 2         |
| Worker | Warrior | 3         |

Max 3 per type (Child / Worker / Warrior). One step per unit per turn.

### Dead Queen Rule

- **2-player**: queen death → immediate elimination.
- **3–4-player**: queen death → player stays but cannot win or lay eggs; all their eggs removed.

### Event Deck

53 cards: 36 Use Now, 16 Use Later, 1 Shuffle card.
Shuffle card is inserted in the middle third at setup and reshuffles discards when drawn.

### Reproducibility

Every random decision flows through the seeded `RNG` class
(Mulberry32). The current RNG state is stored in `GameState.rngState`,
so any game can be deterministically replayed from `seed + action log`.

## Running Tests

```bash
npm test              # one-shot
npm run test:watch    # watch mode
```

111 tests across 6 test files covering:
- Wall blocking & board connectivity
- Combat resolution with all flag combinations
- Exact movement & unit blocking rules
- Evolution caps & costs
- Event deck shuffle card mechanic
- All major Use Now / Use Later card effects
- Turn order, dead queen rule (2/3/4 players)
- Win conditions (escape + survival)
- AI full-turn completion
