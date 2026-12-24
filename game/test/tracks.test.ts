import { describe, expect, it } from 'vitest';
import { MUSIC_STYLES } from '../src/audio';
import { price, PRICE_BASE, sanitizeWardrobe } from '../src/sim/cosmetics';
import {
  FREE_TRACK,
  ownsTrack,
  radioStations,
  track,
  TRACKS,
} from '../src/sim/tracks';
import { emptyInput, Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function ghostAtShop(coins: number) {
  const sim = new Sim(world, 3);
  const shop = sim.placeShack('fun', sim.findTotemSpot(), 0);
  const p = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: { ...shop.pos, x: shop.pos.x + 2 }, wardrobe: { coins, owned: [], outfit: {} } });
  p.ghost = true;
  const buy = (id: string) => {
    p.input = { ...emptyInput(), buy: id };
    sim.step(DT);
  };
  return { sim, p, buy };
}

describe('songs for the radio', () => {
  it('every song can be played', () => {
    for (const t of TRACKS) expect(MUSIC_STYLES).toContain(t.id);
  });

  it('the meadow song is free and always on the radio', () => {
    expect(ownsTrack([], FREE_TRACK)).toBe(true);
    expect(radioStations([]).map((t) => t.id)).toEqual([FREE_TRACK]);
    const { sim, p, buy } = ghostAtShop(1000);
    expect(sim.priceFor(p, FREE_TRACK)).toBe(Infinity);
    buy(FREE_TRACK);
    expect(p.owned).toEqual([]);
    expect(p.coins).toBe(1000);
  });

  it('a ghost at a market buys a song like clothes, and it joins the radio', () => {
    const { sim, p, buy } = ghostAtShop(1000);
    const waltz = track('moonlit-waltz')!;
    expect(sim.priceFor(p, waltz.id)).toBe(price(waltz, 0));
    expect(price(waltz, 0)).toBe(PRICE_BASE * 2);
    buy(waltz.id);
    expect(p.owned).toEqual([waltz.id]);
    expect(p.coins).toBe(1000 - PRICE_BASE * 2);
    expect(p.outfit).toEqual({});
    expect(radioStations(p.owned).map((t) => t.id)).toEqual([FREE_TRACK, waltz.id]);
    expect(sim.events.some((e) => e.type === 'buy' && e.text.includes(waltz.name))).toBe(true);
    buy(waltz.id); // only once
    expect(p.owned).toEqual([waltz.id]);
  });

  it('songs need enough coins and a market', () => {
    const { sim, p, buy } = ghostAtShop(10);
    buy('ghost-choir');
    expect(p.owned).toEqual([]);
    p.coins = 10000;
    p.pos = { ...p.pos, x: p.pos.x + 10 };
    buy('ghost-choir');
    expect(p.owned).toEqual([]);
    expect(sim.shopAt(p)).toBeUndefined();
  });

  it('owned songs survive the wardrobe clean-up; unknown ones do not', () => {
    const w = sanitizeWardrobe({ coins: 5, owned: ['sea-shanty', 'beanie', 'polka', FREE_TRACK], outfit: { hat: 'sea-shanty' } });
    expect(w.owned).toEqual(['sea-shanty', 'beanie']);
    expect(w.outfit).toEqual({});
  });
});
