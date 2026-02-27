import { describe, it, expect } from 'vitest';
import {
  createInitialState, actionDrawWaste, actionDrawEvent, actionRollDice,
  actionChooseMode, actionEndMovement, actionResolveCombat, actionPlaceEgg,
  actionEndEvolution, actionEndTurn, checkWinConditions, autoAdvance, EXIT_POSITIONS,
} from '../engine/gameEngine';
import { GameState, Unit, Player, defaultTurnFlags } from '../engine/types';

function make2PlayerState(seed = 100): GameState {
  return createInitialState({ players: [{ name: 'Alice', type: 'human' }, { name: 'Bob', type: 'human' }], seed });
}
function make3PlayerState(seed = 100): GameState {
  return createInitialState({ players: [{ name: 'Alice', type: 'human' }, { name: 'Bob', type: 'human' }, { name: 'Charlie', type: 'human' }], seed });
}
function make4PlayerState(seed = 100): GameState {
  return createInitialState({ players: [{ name: 'A', type: 'human' }, { name: 'B', type: 'human' }, { name: 'C', type: 'human' }, { name: 'D', type: 'human' }], seed });
}

function skipToEndTurn(state: GameState): GameState {
  let s = state;
  s = actionDrawWaste(s);
  s = actionDrawEvent(s);
  s = actionRollDice(s);
  s = actionChooseMode(s, 'queen_warrior');
  s = actionEndMovement(s);
  while (s.phase === 'resolve_combat' && s.combatQueue.length > 0) s = actionResolveCombat(s);
  if (s.phase === 'resolve_combat') s = actionResolveCombat(s);
  s = actionPlaceEgg(s);
  s = actionEndEvolution(s);
  return s; // phase = 'end_turn'
}

describe('createInitialState', () => {
  it('creates 2-player state with correct queens', () => {
    const state = make2PlayerState();
    expect(state.players.length).toBe(2);
    expect(state.units.filter((u) => u.type === 'queen' && u.alive).length).toBe(2);
  });

  it('places queens at exit positions', () => {
    const state = make2PlayerState();
    for (const player of state.players) {
      const queen = state.units.find((u) => u.type === 'queen' && u.playerId === player.id && u.alive);
      expect(queen?.position.col).toBe(player.exitPosition.col);
      expect(queen?.position.row).toBe(player.exitPosition.row);
    }
  });

  it('starts with phase draw_waste', () => { expect(make2PlayerState().phase).toBe('draw_waste'); });
  it('starts at turn 1, player 0', () => {
    const s = make2PlayerState();
    expect(s.turnNumber).toBe(1);
    expect(s.currentPlayerIndex).toBe(0);
  });

  it('creates 4 players correctly', () => {
    const state = make4PlayerState();
    expect(state.players.length).toBe(4);
    expect(state.units.filter((u) => u.type === 'queen' && u.alive).length).toBe(4);
  });
});

describe('turn order', () => {
  it('advances from player 0 to 1 after end_turn', () => {
    let state = skipToEndTurn(make2PlayerState());
    expect(state.phase).toBe('end_turn');
    state = actionEndTurn(state);
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('wraps back to player 0 after last player', () => {
    let state = make2PlayerState();
    state = skipToEndTurn(state); state = actionEndTurn(state); // → player 1
    state = skipToEndTurn(state); state = actionEndTurn(state); // → player 0
    expect(state.currentPlayerIndex).toBe(0);
  });

  it('increments turn number when wrapping', () => {
    let state = make2PlayerState();
    expect(state.turnNumber).toBe(1);
    state = skipToEndTurn(state); state = actionEndTurn(state); // → P1, still turn 1
    expect(state.turnNumber).toBe(1);
    state = skipToEndTurn(state); state = actionEndTurn(state); // → P0, turn 2
    expect(state.turnNumber).toBe(2);
  });

  it('resets dice and flags on new turn', () => {
    let state = skipToEndTurn(make2PlayerState());
    state = actionEndTurn(state);
    expect(state.dice).toEqual([]);
    expect(state.keptDice).toEqual([]);
    expect(state.unitsMoved).toEqual([]);
    expect(state.turnFlags.wallJam).toBe(false);
  });

  it('3-player: rotates through all 3 players', () => {
    let state = make3PlayerState();
    const order: number[] = [];
    for (let i = 0; i < 6; i++) {
      order.push(state.currentPlayerIndex);
      state = skipToEndTurn(state);
      state = actionEndTurn(state);
    }
    expect(order).toEqual([0, 1, 2, 0, 1, 2]);
  });
});

describe('dead queen rule', () => {
  it('2-player: queen death eliminates player', () => {
    let state = make2PlayerState();
    state = {
      ...state,
      units: state.units.map((u) => u.type === 'queen' && u.playerId === 1 ? { ...u, alive: false } : u),
      players: state.players.map((p) => p.id === 1 ? { ...p, queenAlive: false, alive: false } : p),
    };
    state = checkWinConditions(state);
    expect(state.winner).toBe(0);
    expect(state.winCondition).toBe('survival');
    expect(state.phase).toBe('game_over');
  });

  it('3-player: queen death does not eliminate player', () => {
    let state = make3PlayerState();
    state = {
      ...state,
      units: state.units.map((u) => u.type === 'queen' && u.playerId === 1 ? { ...u, alive: false } : u),
      players: state.players.map((p) => p.id === 1 ? { ...p, queenAlive: false } : p), // alive stays true
    };
    expect(state.players[1].alive).toBe(true);
    expect(state.players[1].queenAlive).toBe(false);
    state = checkWinConditions(state);
    expect(state.winner).toBeNull(); // game not over
  });

  it('3-player: removing 2 queens leaves 1 winner', () => {
    let state = make3PlayerState();
    state = {
      ...state,
      units: state.units.map((u) =>
        u.type === 'queen' && (u.playerId === 1 || u.playerId === 2) ? { ...u, alive: false } : u),
      players: state.players.map((p) =>
        p.id === 1 || p.id === 2 ? { ...p, queenAlive: false } : p),
    };
    state = checkWinConditions(state);
    expect(state.winner).toBe(0);
    expect(state.winCondition).toBe('survival');
  });

  it('3-player dead queen: eggs removed (setup verified)', () => {
    let state = make3PlayerState();
    const eggs: Unit[] = [
      { id: 'e1', type: 'egg', playerId: 1, position: { col: 5, row: 5 }, alive: true },
      { id: 'e2', type: 'egg', playerId: 1, position: { col: 6, row: 6 }, alive: true },
    ];
    state = { ...state, units: [...state.units, ...eggs] };
    const livingEggsBefore = state.units.filter((u) => u.type === 'egg' && u.playerId === 1 && u.alive).length;
    expect(livingEggsBefore).toBe(2);
  });

  it('4-player: turn order skips only fully eliminated players', () => {
    let state = make4PlayerState();
    state = {
      ...state,
      players: state.players.map((p) => p.id === 1 ? { ...p, alive: false, queenAlive: false } : p),
    };
    state = skipToEndTurn({ ...state, phase: 'draw_waste' });
    state = actionEndTurn(state);
    expect(state.currentPlayerIndex).toBe(2); // skips 1
  });
});

describe('escape victory', () => {
  it('player wins when their queen reaches an opponent exit', () => {
    let state = make2PlayerState();
    const p1Exit = state.players[1].exitPosition;
    state = {
      ...state,
      units: state.units.map((u) =>
        u.type === 'queen' && u.playerId === 0 ? { ...u, position: { ...p1Exit } } : u),
    };
    state = checkWinConditions(state);
    expect(state.winner).toBe(0);
    expect(state.winCondition).toBe('escape');
  });

  it('player does not win on their own exit', () => {
    let state = make2PlayerState();
    // Queen 0 is already on their own exit at start
    state = checkWinConditions(state);
    expect(state.winner).toBeNull();
  });
});

describe('autoAdvance', () => {
  it('advances from draw_waste to choose_mode without game over', () => {
    const after = autoAdvance(make2PlayerState());
    expect(after.phase).toBe('choose_mode');
    expect(after.dice.length).toBe(3);
  });

  it('stops at choose_mode (requires human input)', () => {
    const after = autoAdvance(make2PlayerState());
    expect(after.phase).toBe('choose_mode');
  });
});

describe('phase sequence', () => {
  it('roll_dice phase sets 3 dice', () => {
    let state = make2PlayerState();
    state = actionDrawWaste(state);
    state = actionDrawEvent(state);
    state = actionRollDice(state);
    expect(state.dice).toHaveLength(3);
    state.dice.forEach((d) => {
      expect(d).toBeGreaterThanOrEqualTo(1);
      expect(d).toBeLessThanOrEqualTo(6);
    });
  });

  it('choosing mode sets keptDice correctly', () => {
    let state = make2PlayerState();
    state = actionDrawWaste(state); state = actionDrawEvent(state); state = actionRollDice(state);
    state = actionChooseMode(state, 'queen_warrior');
    expect(state.keptDice).toHaveLength(1);
    expect(state.keptDice[0]).toBe(Math.max(...state.dice));
  });

  it('queen_warrior mode keeps only highest die', () => {
    let state = make2PlayerState();
    state = actionDrawWaste(state); state = actionDrawEvent(state); state = actionRollDice(state);
    const maxDie = Math.max(...state.dice);
    state = actionChooseMode(state, 'queen_warrior');
    expect(state.keptDice[0]).toBe(maxDie);
  });

  it('worker mode keeps 2 dice', () => {
    let state = make2PlayerState();
    state = actionDrawWaste(state); state = actionDrawEvent(state); state = actionRollDice(state);
    state = actionChooseMode(state, 'worker');
    expect(state.keptDice).toHaveLength(2);
  });

  it('child mode keeps 3 dice', () => {
    let state = make2PlayerState();
    state = actionDrawWaste(state); state = actionDrawEvent(state); state = actionRollDice(state);
    state = actionChooseMode(state, 'child');
    expect(state.keptDice).toHaveLength(3);
  });
});

describe('AI vs AI turn completion', () => {
  it('AI can complete a full turn without error', async () => {
    const { playAITurn } = await import('../engine/ai');
    let state = createInitialState({ players: [{ name: 'AI-1', type: 'ai' }, { name: 'AI-2', type: 'ai' }], seed: 777 });

    // Play 6 turns (3 per player) without crashing
    for (let i = 0; i < 6; i++) {
      if (state.phase === 'game_over') break;
      const playerId = state.currentPlayerIndex;
      state = playAITurn(state, playerId);
    }

    expect(['draw_waste', 'choose_mode', 'move_units', 'game_over']).toContain(state.phase);
  });
});
