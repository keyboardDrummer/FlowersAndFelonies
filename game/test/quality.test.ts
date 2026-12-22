import { describe, expect, it } from 'vitest';
import { FpsMeter, Sharpness } from '../src/quality';

describe('fps counter', () => {
  it('shows the frames per second and the work per frame, twice a second', () => {
    const m = new FpsMeter();
    const lines: string[] = [];
    for (let i = 0; i <= 50; i++) {
      const line = m.frame(i * 20, i * 20 + 8);
      if (line) lines.push(line);
    }
    expect(lines).toEqual(['50 fps · CPU 8.0 ms', '50 fps · CPU 8.0 ms']);
  });

  it('adds the time of the graphics card when it is known', () => {
    const m = new FpsMeter();
    m.frame(0, 5, 40);
    expect(m.frame(500, 505, 40)).toBe('2 fps · CPU 5.0 ms · GPU 40.0 ms');
  });

  it('counts a long hitch as the slow time it was', () => {
    const m = new FpsMeter();
    m.frame(0, 5);
    expect(m.frame(1000, 1005)).toBe('1 fps · CPU 5.0 ms');
  });
});

describe('sharpness', () => {
  it('starts within what most cards can do, and at full sharpness on a small window', () => {
    expect(new Sharpness(2, 1200 * 700).ratio).toBe(2);
    expect(new Sharpness(2, 2560 * 1300).ratio).toBeLessThan(1.3);
    expect(new Sharpness(1, 2560 * 1300).ratio).toBe(1);
  });

  it('settles where the card keeps up, and stays there', () => {
    const s = new Sharpness(2, 1200 * 700);
    const card = () => 10 * s.ratio ** 2; // 40 ms at full sharpness
    let changes = 0;
    for (let i = 0; i < 50; i++) if (s.update(card(), 20)) changes++;
    expect(card()).toBeLessThan(22);
    expect(card()).toBeGreaterThan(10);
    expect(changes).toBeLessThan(4);
  });

  it('gets sharper again when there is room, but never sharper than the screen or below 1', () => {
    const s = new Sharpness(2, 2560 * 1300);
    for (let i = 0; i < 50; i++) s.update(3, 20);
    expect(s.ratio).toBe(2);
    for (let i = 0; i < 50; i++) s.update(200, 20);
    expect(s.ratio).toBe(1);
  });

  it('waits for enough measurements', () => {
    const s = new Sharpness(2, 1200 * 700);
    expect(s.update(100, 3)).toBe(false);
    expect(s.update(null, 100)).toBe(false);
  });

  it('stays at what the player chose', () => {
    const s = new Sharpness(2, 2560 * 1300, 'sharp');
    expect(s.ratio).toBe(2);
    expect(s.update(200, 20)).toBe(false);
    s.choose('fast');
    expect(s.ratio).toBeLessThan(1);
    s.setMax(1);
    s.choose('sharp');
    expect(s.ratio).toBe(1);
  });
});
