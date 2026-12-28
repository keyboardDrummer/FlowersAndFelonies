import { describe, expect, it } from 'vitest';
import { MANUAL_SECTIONS } from '../src/manual';
import {
  COINS_PER_DEVIL,
  COINS_PER_FLOWER,
  MAX_KILL_LOOT,
  REVENGE_REWARD,
  SURVIVAL_BOUNTY,
  SURVIVAL_PAY,
} from '../src/sim/sim';

describe('manual', () => {
  it('covers the basics, keys, skills, games and scoring', () => {
    const ids = MANUAL_SECTIONS.map((s) => s.id);
    for (const id of ['basics', 'keys', 'skills', 'sports', 'quests', 'shacks', 'shops', 'scoring']) expect(ids).toContain(id);
  });

  it('fills in every number from the rules', () => {
    for (const s of MANUAL_SECTIONS) expect(s.html()).not.toMatch(/undefined|NaN|\$\{/);
    const scoring = MANUAL_SECTIONS.find((s) => s.id === 'scoring')!.html();
    for (const n of [COINS_PER_FLOWER, MAX_KILL_LOOT, COINS_PER_DEVIL, REVENGE_REWARD, SURVIVAL_PAY]) expect(scoring).toContain(`+${n}<`);
    expect(scoring).toContain(`${SURVIVAL_BOUNTY} × their taxes<`);
  });
});
