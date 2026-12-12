import { describe, expect, it } from 'vitest';
import { MANUAL_SECTIONS } from '../src/manual';
import { PRESTIGE_PER_DISARM, PRESTIGE_PER_FLOWER, PRESTIGE_PER_KILL } from '../src/sim/sim';

describe('manual', () => {
  it('covers the basics, keys, skills, games and scoring', () => {
    const ids = MANUAL_SECTIONS.map((s) => s.id);
    for (const id of ['basics', 'keys', 'skills', 'sports', 'quests', 'shops', 'scoring']) expect(ids).toContain(id);
  });

  it('fills in every number from the rules', () => {
    for (const s of MANUAL_SECTIONS) expect(s.html()).not.toMatch(/undefined|NaN|\$\{/);
    const scoring = MANUAL_SECTIONS.find((s) => s.id === 'scoring')!.html();
    for (const n of [PRESTIGE_PER_FLOWER, PRESTIGE_PER_KILL, PRESTIGE_PER_DISARM]) expect(scoring).toContain(`+${n}<`);
  });
});
