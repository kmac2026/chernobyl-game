import { describe, it, expect } from 'vitest';
import { EVENT_DECK_BASE, getEventCardById } from '../engine/data/events';
import { WASTE_DECK } from '../engine/data/wasteDeck';
import { buildInitialDecks } from '../engine/waste';
import { processDrawnEventCard, activateUseLaterCard } from '../engine/eventEffects';
import { createInitialState, actionDrawEvent, checkWinConditions } from '../engine/gameEngine';
import { GameState, EventCard, defaultTurnFlags } from '../engine/types';
import { RNG } from '../engine/rng';

function makeState(): GameState {
  return createInitialState({ players: [{ name: 'P1', type: 'human' }, { name: 'P2', type: 'human' }], seed: 1 });
}

function setWaste(state: GameState, playerId: number, amount: number): GameState {
  const players = state.players.map((p) => p.id === playerId ? { ...p, waste: amount } : p);
  return { ...state, players };
}

describe('EVENT_DECK_BASE', () => {
  it('contains 53 cards total', () => { expect(EVENT_DECK_BASE.length).toBe(53); });
  it('contains exactly 1 shuffle card', () => {
    expect(EVENT_DECK_BASE.filter((c) => c.type === 'shuffle').length).toBe(1);
  });
  it('contains 36 use_now cards', () => {
    expect(EVENT_DECK_BASE.filter((c) => c.type === 'use_now').length).toBe(36);
  });
  it('contains 16 use_later cards', () => {
    expect(EVENT_DECK_BASE.filter((c) => c.type === 'use_later').length).toBe(16);
  });
  it('all cards have non-empty name and description', () => {
    for (const card of EVENT_DECK_BASE) {
      expect(card.name.length).toBeGreaterThan(0);
      expect(card.description.length).toBeGreaterThan(0);
    }
  });
});

describe('WASTE_DECK', () => {
  it('has exactly 50 cards', () => { expect(WASTE_DECK.length).toBe(50); });
  it('all coordinates are within 13x13 board', () => {
    for (const card of WASTE_DECK)
      for (const coord of card.coordinates) {
        expect(coord.col).toBeGreaterThanOrEqualTo(0);
        expect(coord.col).toBeLessThan(13);
        expect(coord.row).toBeGreaterThanOrEqualTo(0);
        expect(coord.row).toBeLessThan(13);
      }
  });
  it('has event symbols on approximately 1/3 of cards', () => {
    const withEvent = WASTE_DECK.filter((c) => c.hasEventSymbol).length;
    expect(withEvent).toBeGreaterThan(10);
    expect(withEvent).toBeLessThan(25);
  });
});

describe('Shuffle card', () => {
  it('shuffle card is placed in middle third of event deck at start', () => {
    const rng = new RNG(42);
    const { eventDeck } = buildInitialDecks(rng);
    const shuffleIdx = eventDeck.findIndex((c) => c.id === 'shuffle');
    expect(shuffleIdx).toBeGreaterThanOrEqualTo(0);
    const lo = Math.floor(eventDeck.length / 3);
    const hi = Math.floor((2 * eventDeck.length) / 3);
    expect(shuffleIdx).toBeGreaterThanOrEqualTo(lo);
    expect(shuffleIdx).toBeLessThanOrEqualTo(hi + 1);
  });

  it('drawing shuffle card reshuffles discards back in', () => {
    let state = makeState();
    const card = getEventCardById('residual_energy_a');
    state = { ...state, eventDiscardPile: [card] };
    const rng = new RNG(7);
    const shuffleCard = getEventCardById('shuffle');
    const after = processDrawnEventCard(state, shuffleCard, rng);
    expect(after.eventDiscardPile.length).toBe(0);
    expect(after.eventDeck.length).toBeGreaterThan(state.eventDeck.length);
    expect(after.eventDeck.some((c) => c.id === 'shuffle')).toBe(true);
  });
});

describe('Use Now: residual_energy', () => {
  it('grants 2 waste to current player', () => {
    let state = makeState();
    state = setWaste(state, 0, 0);
    const rng = new RNG(1);
    const card = getEventCardById('residual_energy_a');
    const after = processDrawnEventCard(state, card, rng);
    expect(after.players[0].waste).toBe(2);
  });
});
describe('Use Now: wall_jam', () => {
  it('sets wallJam flag', () => {
    const state = makeState();
    const rng = new RNG(1);
    const card = getEventCardById('wall_jam');
    const after = processDrawnEventCard(state, card, rng);
    expect(after.turnFlags.wallJam).toBe(true);
  });
});

describe('Use Now: toxic_cloud', () => {
  it('sets toxicCloud flag', () => {
    const after = processDrawnEventCard(makeState(), getEventCardById('toxic_cloud'), new RNG(1));
    expect(after.turnFlags.toxicCloud).toBe(true);
  });
});

describe('Use Now: stunted_growth', () => {
  it('sets stuntedGrowth flag', () => {
    const after = processDrawnEventCard(makeState(), getEventCardById('stunted_growth'), new RNG(1));
    expect(after.turnFlags.stuntedGrowth).toBe(true);
  });
});

describe('Use Now: unnatural_calm', () => {
  it('sets unnaturalCalm flag', () => {
    const after = processDrawnEventCard(makeState(), getEventCardById('unnatural_calm'), new RNG(1));
    expect(after.turnFlags.unnaturalCalm).toBe(true);
  });
});

describe('Use Now: predator_frenzy', () => {
  it('sets predatorFrenzy flag', () => {
    const after = processDrawnEventCard(makeState(), getEventCardById('predator_frenzy'), new RNG(1));
    expect(after.turnFlags.predatorFrenzy).toBe(true);
  });
});

describe('Use Now: infertile_ground', () => {
  it('sets infertileGround flag', () => {
    const after = processDrawnEventCard(makeState(), getEventCardById('infertile_ground'), new RNG(1));
    expect(after.turnFlags.infertileGround).toBe(true);
  });
});

describe('Use Now: contaminated_stockpile', () => {
  it('reduces richest opponent waste by half', () => {
    let state = makeState();
    state = setWaste(state, 0, 5);
    state = setWaste(state, 1, 10); // P2 is richer
    state = { ...state, currentPlayerIndex: 0 };
    const after = processDrawnEventCard(state, getEventCardById('contaminated_stockpile'), new RNG(1));
    expect(after.players[1].waste).toBe(5);  // floor(10/2) = 5 removed
    expect(after.players[0].waste).toBe(5);  // P1 unaffected
  });
});

describe('Use Now: center_heist', () => {
  it('transfers center waste to current player', () => {
    let state = makeState();
    state = setWaste(state, 0, 0);
    // Place waste at center tiles G7 (col=6, row=6)
    state = { ...state, waste: { '6,6': 3, '7,6': 2 } };
    const after = processDrawnEventCard(state, getEventCardById('center_heist'), new RNG(1));
    expect(after.players[0].waste).toBe(5); // 3 + 2
    expect(Object.keys(after.waste).length).toBe(0); // cleared
  });
});

// ----------------------------------------------------------------
// Use Later card: hand management
// ----------------------------------------------------------------
describe('Use Later: hand management', () => {
  it('adds use_later card to player hand', () => {
    const after = processDrawnEventCard(makeState(), getEventCardById('stored_energy'), new RNG(1));
    expect(after.players[0].useLaterHand).toHaveLength(1);
    expect(after.players[0].useLaterHand[0].id).toBe('stored_energy');
  });

  it('discards use_later if hand full (3 cards)', () => {
    let state = makeState();
    const dummy: EventCard = { id: 'second_chance', name: 'Second Chance', type: 'use_later', description: '' };
    state = {
      ...state,
      players: state.players.map((p, i) =>
        i === 0 ? { ...p, useLaterHand: [dummy, dummy, dummy] } : p,
      ),
    };
    const after = processDrawnEventCard(state, getEventCardById('stored_energy'), new RNG(1));
    // Hand still 3 – card discarded
    expect(after.players[0].useLaterHand).toHaveLength(3);
    expect(after.eventDiscardPile.some((c) => c.id === 'stored_energy')).toBe(true);
  });
});

describe('Use Later: stored_energy activation', () => {
  it('grants +3 waste when activated', () => {
    let state = makeState();
    state = setWaste(state, 0, 0);
    const card = getEventCardById('stored_energy');
    state = {
      ...state,
      players: state.players.map((p, i) => i === 0 ? { ...p, useLaterHand: [card] } : p),
    };
    const after = activateUseLaterCard(state, 'stored_energy', new RNG(1));
    expect(after.players[0].waste).toBe(3);
    expect(after.players[0].useLaterHand).toHaveLength(0); // removed from hand
  });
});
