import { describe, expect, it } from 'vitest';
import { inViewCone, VIEW_CONE_BACK } from '../src/render/viewCone';

describe('view cone', () => {
  const me = { x: 10, z: 20 };
  const yaw = 0; // looking towards +z

  it('shows what is ahead and to the side', () => {
    expect(inViewCone(me, yaw, 10, 40)).toBe(true);
    expect(inViewCone(me, yaw, 30, 20)).toBe(true); // straight to the side
    expect(inViewCone(me, yaw, 30, 5)).toBe(true); // ~37 degrees behind the side
  });

  it('hides the 90 degrees right behind you', () => {
    expect(inViewCone(me, yaw, 10, 0)).toBe(false);
    expect(inViewCone(me, yaw, 17, 0)).toBe(false); // ~20 degrees off straight behind
    expect(inViewCone(me, yaw, 40, -20)).toBe(false); // ~36 degrees off
  });

  it('keeps the player themself visible', () => {
    expect(inViewCone(me, yaw, 10, 20)).toBe(true);
    expect(inViewCone(me, yaw, 10.5, 19.4)).toBe(true); // their back
    expect(inViewCone(me, yaw, 10, 20 - VIEW_CONE_BACK - 0.1)).toBe(false);
  });

  it('turns with the camera', () => {
    expect(inViewCone(me, Math.PI, 10, 0)).toBe(true);
    expect(inViewCone(me, Math.PI, 10, 40)).toBe(false);
  });
});
