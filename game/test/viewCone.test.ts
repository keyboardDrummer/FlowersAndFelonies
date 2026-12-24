import { describe, expect, it } from 'vitest';
import {
  BLIND_SPOT_ANGLE,
  blindSpotDistance,
  blindSpotSide,
  inViewCone,
  VIEW_CONE_BACK,
} from '../src/render/viewCone';

describe('view cone', () => {
  const me = { x: 10, z: 20 };
  const yaw = 0; // looking towards +z

  it('shows what is ahead and to the side', () => {
    expect(inViewCone(me, yaw, 10, 40)).toBe(true);
    expect(inViewCone(me, yaw, 30, 20)).toBe(true); // straight to the side
    expect(inViewCone(me, yaw, 30, 15)).toBe(true); // ~14 degrees behind the side
  });

  it('hides the 140 degrees behind you', () => {
    expect(inViewCone(me, yaw, 10, 0)).toBe(false);
    expect(inViewCone(me, yaw, 17, 0)).toBe(false); // ~20 degrees off straight behind
    expect(inViewCone(me, yaw, 40, -20)).toBe(false); // ~37 degrees off
    expect(inViewCone(me, yaw, 40, 5)).toBe(false); // ~63 degrees off, inside the 140 degrees
  });

  it('starts right behind the player', () => {
    expect(inViewCone(me, yaw, 10, 20.5)).toBe(true);
    expect(inViewCone(me, yaw, 10, 19)).toBe(false);
  });

  it('turns with the camera', () => {
    expect(inViewCone(me, Math.PI, 10, 0)).toBe(true);
    expect(inViewCone(me, Math.PI, 10, 40)).toBe(false);
  });
});

describe('blind spot corner', () => {
  const me = { x: 0, z: 0 };
  it('is rounded: the blind spot starts a bit further back than the sharp corner would', () => {
    // Beside the player, just behind the sharp corner's sides, it is still in view.
    expect(blindSpotDistance(me, 0, 0, -VIEW_CONE_BACK)).toBeGreaterThan(0);
    expect(inViewCone(me, 0, 1.5, -VIEW_CONE_BACK - 0.3)).toBe(true);
    expect(inViewCone(me, 0, 0, -VIEW_CONE_BACK - 1)).toBe(false);
  });
  it('keeps its sides far away', () => {
    expect(blindSpotDistance(me, 0, 0, -30)).toBeLessThan(-5);
    // On a side of the sharp corner, far away: on the edge.
    const a = BLIND_SPOT_ANGLE / 2;
    expect(Math.abs(blindSpotDistance(me, 0, 30 * Math.sin(a), -VIEW_CONE_BACK - 30 * Math.cos(a)))).toBeLessThan(1e-6);
  });
});

describe('what is on the edge of the blind spot', () => {
  const me = { x: 0, z: 0 };
  it('tells apart what is all in view, all hidden and partly both', () => {
    expect(blindSpotSide(me, 0, 0, 10, 1)).toBe('shown');
    expect(blindSpotSide(me, 0, 0, -10, 1)).toBe('hidden');
    const a = BLIND_SPOT_ANGLE / 2;
    expect(blindSpotSide(me, 0, 10 * Math.sin(a), -10 * Math.cos(a), 1)).toBe('edge');
  });
  it('calls something big on the edge', () => {
    expect(blindSpotSide(me, 0, 0, -10, 30)).toBe('edge');
  });
  it('never calls anything hidden or shown that has a part on the other side', () => {
    for (let i = 0; i < 2000; i++) {
      const x = ((i * 37) % 60) - 30;
      const z = ((i * 53) % 61) - 30;
      const side = blindSpotSide(me, 0.7, x, z, 2);
      if (side === 'edge') continue;
      for (let k = 0; k < 12; k++) {
        const b = (k / 12) * Math.PI * 2;
        expect(inViewCone(me, 0.7, x + 2 * Math.sin(b), z + 2 * Math.cos(b))).toBe(side === 'shown');
      }
    }
  });
});
