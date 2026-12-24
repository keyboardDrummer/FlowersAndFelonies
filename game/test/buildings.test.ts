import { describe, expect, it } from 'vitest';
import { SHACKS } from '../src/buildings';
import { MODELS } from '../src/buildings/models';
import { MANUAL_SECTIONS } from '../src/manual';

describe('the buildings', () => {
  it('each have a digit of their own in the building menu, from 1 up', () => {
    expect(SHACKS.map((b) => b.key)).toEqual(SHACKS.map((_, i) => i + 1));
  });

  it('are all in both lists', () => {
    expect(SHACKS.map((b) => b.id).sort()).toEqual(Object.keys(MODELS).sort());
  });

  it('each have a model and a place in the manual', () => {
    const manual = MANUAL_SECTIONS.find((s) => s.id === 'shacks')!.html();
    for (const b of SHACKS) {
      expect(MODELS[b.id].build ?? MODELS[b.id].whole).toBeTypeOf('function');
      expect(manual).toContain(`<b>${b.name}</b>`);
    }
  });

  it('never pay a devil more than they cost', () => {
    for (const b of SHACKS) expect(b.devilPay ?? 200).toBeLessThan(b.cost);
  });
});
