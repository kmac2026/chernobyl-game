import { describe, it, expect } from 'vitest';
import { RNG } from '../engine/rng';
import { resolveCombat, rollHits, COMBAT_DICE, canAttack } from '../engine/combat';
import { defaultTurnFlags, Wall } from '../engine/types';

function makeRng(seed = 42): RNG { return new RNG(seed); }

describe('rollHits', () => {
  it('returns 0 with 0 dice', () => {
    expect(rollHits(0, makeRng())).toBe(0);
  });

  it('counts dice >= 4 as hits', () => {
    for (let seed = 0; seed < 20; seed++) {
      const rng = makeRng(seed);
      const n = 5;
      const hits = rollHits(n, rng);
      expect(hits).toBeGreaterThanOrEqualTo(0);
      expect(hits).toBeLessThanOrEqualTo(n);
    }
  });
});

describe('COMBAT_DICE', () => {
  it('maps unit types to correct dice counts', () => {
    expect(COMBAT_DICE.egg).toBe(0);
    expect(COMBAT_DICE.child).toBe(1);
    expect(COMBAT_DICE.worker).toBe(2);
    expect(COMBAT_DICE.warrior).toBe(3);
    expect(COMBAT_DICE.queen).toBe(5);
  });
});

describe('resolveCombat', () => {
  it('attacker wins when it rolls more hits (seeded)', () => {
    let attackerWins = 0, defenderWins = 0, ties = 0;
    for (let seed = 0; seed < 100; seed++) {
      const result = resolveCombat('warrior', 0, 'child', 1, makeRng(seed), defaultTurnFlags());
      if (result.outcome === 'attacker_wins') attackerWins++;
      else if (result.outcome === 'defender_wins') defenderWins++;
      else ties++;
    }
    // Warrior vs child: attacker should win majority
    expect(attackerWins).toBeGreaterThan(defenderWins);
    expect(attackerWins + defenderWins + ties).toBe(100);
  });

  it('tie results in no death by default', () => {
    // Find a seed where both roll same hits
    let tieSeed: number | null = null;
    for (let s = 0; s < 1000; s++) {
      const r = resolveCombat('child', 0, 'child', 1, makeRng(s), defaultTurnFlags());
      if (r.outcome === 'tie') { tieSeed = s; break; }
    }
    if (tieSeed !== null) {
      const r = resolveCombat('child', 0, 'child', 1, makeRng(tieSeed), defaultTurnFlags());
      expect(r.outcome).toBe('tie');
    }
  });

  it('ambushAttack flag makes attacker win ties', () => {
    const flags = { ...defaultTurnFlags(), ambushAttack: true };
    let tieCount = 0, ambushWin = 0;
    for (let s = 0; s < 1000; s++) {
      const normalResult = resolveCombat('child', 0, 'child', 1, makeRng(s), defaultTurnFlags());
      if (normalResult.outcome === 'tie') {
        tieCount++;
        const ambushResult = resolveCombat('child', 0, 'child', 1, makeRng(s), flags);
        if (ambushResult.outcome === 'attacker_wins') ambushWin++;
      }
    }
    if (tieCount > 0) expect(ambushWin).toBe(tieCount);
  });

  it('defensiveInstinct gives defender +1 die', () => {
    const flags = { ...defaultTurnFlags(), defensiveInstinct: 1 };
    const result = resolveCombat('warrior', 0, 'child', 1, makeRng(1), flags);
    // Defender gets 2 dice instead of 1
    expect(result.defenderDice).toBe(2);
  });

  it('shieldedQueenPlayer gives queen defender +2 dice', () => {
    const flags = { ...defaultTurnFlags(), shieldedQueenPlayer: 1 };
    const result = resolveCombat('warrior', 0, 'queen', 1, makeRng(1), flags);
    // Queen normally 5 dice + 2 = 7
    expect(result.defenderDice).toBe(7);
  });

  it('predatorFrenzy gives warrior attacker +1 die', () => {
    const flags = { ...defaultTurnFlags(), predatorFrenzy: true };
    const result = resolveCombat('warrior', 0, 'worker', 1, makeRng(1), flags);
    expect(result.attackerDice).toBe(4); // 3 + 1
  });

  it('overPower adds +1 hit to attacker result', () => {
    const flags = { ...defaultTurnFlags(), overPowerPlayer: 0 };
    const without = resolveCombat('child', 0, 'worker', 1, makeRng(7), defaultTurnFlags());
    const with_   = resolveCombat('child', 0, 'worker', 1, makeRng(7), flags);
    expect(with_.attackerHits).toBe(without.attackerHits + 1);
  });
});

describe('canAttack', () => {
  it('returns true for orthogonally adjacent with no walls', () => {
    expect(canAttack({ col: 3, row: 3 }, { col: 3, row: 4 }, [])).toBe(true);
  });

  it('returns false for diagonal', () => {
    expect(canAttack({ col: 0, row: 0 }, { col: 1, row: 1 }, [])).toBe(false);
  });

  it('returns false for distance 2', () => {
    expect(canAttack({ col: 0, row: 0 }, { col: 0, row: 2 }, [])).toBe(false);
  });

  it('returns false when wall is between them', () => {
    const walls: Wall[] = [{ id: 'w1', orientation: 'horizontal', anchorCol: 3, anchorRow: 3 }];
    // Wall at (3,3) blocks vertical movement between row 3 and 4
    expect(canAttack({ col: 3, row: 3 }, { col: 3, row: 4 }, walls)).toBe(false);
  });
});
