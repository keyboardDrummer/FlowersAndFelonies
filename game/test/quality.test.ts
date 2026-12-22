import { describe, expect, it } from 'vitest';
import { FpsMeter } from '../src/quality';

describe('fps counter', () => {
  it('shows the frames per second and the work per frame, twice a second', () => {
    const m = new FpsMeter();
    const lines: string[] = [];
    for (let i = 0; i <= 50; i++) {
      const line = m.frame(i * 20, i * 20 + 8);
      if (line) lines.push(line);
    }
    expect(lines).toEqual(['50 fps · 8.0 ms per frame', '50 fps · 8.0 ms per frame']);
  });

  it('counts a long hitch as the slow time it was', () => {
    const m = new FpsMeter();
    m.frame(0, 5);
    expect(m.frame(1000, 1005)).toBe('1 fps · 5.0 ms per frame');
  });
});
