import { describe, expect, it } from 'vitest';
import { Music, SONG_SECONDS } from '../src/audio';
import { STYLES } from '../src/songs';
import { price, PRICE_BASE, sanitizeWardrobe } from '../src/sim/cosmetics';
import {
  FREE_TRACK,
  nextSong,
  ownsTrack,
  STATIONS,
  stationSongs,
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

const ids = (owned: string[], station: string) => stationSongs(owned, station).map((t) => t.id);

describe('songs for the radio', () => {
  it('every song can be played', () => {
    expect(Object.keys(STYLES).sort()).toEqual(TRACKS.map((t) => t.id).sort());
    for (const [id, s] of Object.entries(STYLES)) {
      const steps = [...s.bassSteps, ...(s.chordSteps ?? []), ...Object.values(s.drums).flatMap((d) => [...d.kick, ...d.snare])];
      expect(steps.every((x) => x < s.steps), id).toBe(true);
      expect(s.chords !== 'stab' || !!s.chordSteps, id).toBe(true);
      expect([...s.scale].sort((a, b) => a - b), id).toEqual(s.scale);
    }
  });

  it('every station has one free song, and more to buy', () => {
    for (const s of STATIONS) {
      expect(stationSongs([], s.id).length, s.id).toBe(1);
      expect(TRACKS.filter((t) => t.station === s.id).length, s.id).toBeGreaterThan(2);
    }
    for (const t of TRACKS) expect(STATIONS.map((s) => s.id)).toContain(t.station);
  });

  it('free songs are not for sale', () => {
    expect(ownsTrack([], FREE_TRACK)).toBe(true);
    const { sim, p, buy } = ghostAtShop(1000);
    for (const t of TRACKS.filter((x) => x.free)) {
      expect(sim.priceFor(p, t.id)).toBe(Infinity);
      buy(t.id);
    }
    expect(p.owned).toEqual([]);
    expect(p.coins).toBe(1000);
  });

  it('a station plays the songs you have for it in turn', () => {
    expect(nextSong([], 'meadow')).toBe('meadow');
    const owned = ['highland-air', 'sea-shanty', 'barn-dance'];
    expect(nextSong(owned, 'meadow')).toBe('barn-dance');
    expect(nextSong(owned, 'barn-dance')).toBe('highland-air');
    expect(nextSong(owned, 'highland-air')).toBe('meadow');
  });

  it('the radio moves on to the next song by itself, but only within the station', () => {
    const music = new Music();
    // Only its clock: nothing is heard.
    const inside = music as unknown as { ctx: { currentTime: number }; playStep: () => void; schedule: () => void };
    inside.ctx = { currentTime: 0 };
    inside.playStep = () => {};
    const listen = (seconds: number) => {
      const heard = [music.track];
      for (const end = inside.ctx.currentTime + seconds; inside.ctx.currentTime < end; inside.ctx.currentTime += 0.05) {
        inside.schedule();
        if (music.track !== heard[heard.length - 1]) heard.push(music.track);
      }
      return heard;
    };
    expect(listen(3 * SONG_SECONDS)).toEqual(['meadow']);
    music.owned = ['harvest-song', 'moonlit-waltz'];
    expect(listen(2.5 * SONG_SECONDS).slice(0, 3)).toEqual(['meadow', 'harvest-song', 'meadow']);
    music.setStation('night');
    expect(music.station).toBe('night');
    expect(new Set(listen(3 * SONG_SECONDS))).toEqual(new Set(['firefly-lullaby', 'moonlit-waltz']));
  });

  it('a ghost at a market buys a song like clothes, and it joins its station', () => {
    const { sim, p, buy } = ghostAtShop(1000);
    const waltz = track('moonlit-waltz')!;
    expect(sim.priceFor(p, waltz.id)).toBe(price(waltz, 0));
    expect(price(waltz, 0)).toBe(PRICE_BASE * 2);
    buy(waltz.id);
    expect(p.owned).toEqual([waltz.id]);
    expect(p.coins).toBe(1000 - PRICE_BASE * 2);
    expect(p.outfit).toEqual({});
    expect(ids(p.owned, 'night')).toEqual(['firefly-lullaby', waltz.id]);
    expect(ids(p.owned, 'meadow')).toEqual([FREE_TRACK]);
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
