import { describe, expect, it } from 'vitest';
import { inViewCone, VIEW_CONE_BACK } from '../src/render/viewCone';

describe('view cone', () => {
  const me = { x: 10, z: 20 };
  const yaw = 0; // looking towards +z

  it('shows what is ahead', () => {
    expect(inViewCone(me, yaw, 10, 40)).toBe(true);
    expect(inViewCone(me, yaw, 25, 40)).toBe(true); // ~37 degrees off
  });

  it('hides what is behind and far to the side', () => {
    expect(inViewCone(me, yaw, 10, 10)).toBe(false);
    expect(inViewCone(me, yaw, 30, 20)).toBe(false); // straight to the side
    expect(inViewCone(me, yaw, 40, 30)).toBe(false); // ~60 degrees off
  });

  it('keeps the player themself inside it', () => {
    expect(inViewCone(me, yaw, 10, 20)).toBe(true);
    expect(inViewCone(me, yaw, 10.5, 19.6)).toBe(true); // their back and shoulder
    expect(inViewCone(me, yaw, 10, 20 - VIEW_CONE_BACK - 0.1)).toBe(false);
  });

  it('turns with the camera', () => {
    expect(inViewCone(me, Math.PI, 10, 10)).toBe(true);
    expect(inViewCone(me, Math.PI / 2, 30, 20)).toBe(true);
  });
});
