/** How storm kites look: a diamond with a tail in its flier's colour, high under the edge of the cloud, on a string from their hand. */
import * as THREE from 'three';
import { len, Vec2 } from '../sim/math';
import { STORM_HEIGHT } from '../sim/storm';

/** How high a kite flies over the ground at the storm (meters), and how far it goes from its flier to the storm's middle (0 to 1). */
const HEIGHT = STORM_HEIGHT - 5;
const OUT = 0.45;
const HAND = 1.7;
const BOWS = 5;
const STRING_POINTS = 12;

const shape = (points: number[][], z = 0) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(([x, y]) => [x, y, z]), 3));
  geo.computeVertexNormals();
  return geo;
};
// (Two halves, in two shades.)
const LEFT = shape([[0, 1.3], [-0.95, 0.3], [0, -1.5]]);
const RIGHT = shape([[0, 1.3], [0, -1.5], [0.95, 0.3]]);
const BOW = shape([[0, 0], [-0.28, 0.16], [-0.28, -0.16], [0, 0], [0.28, -0.16], [0.28, 0.16]]);
const STRING_MAT = new THREE.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0.75 });

interface KiteView {
  kite: THREE.Group;
  tail: THREE.Mesh[];
  string: THREE.Line;
  mats: THREE.Material[];
  /** 0 on the ground, 1 up in the air. */
  up: number;
}

/** One kite to draw: whose, and where its flier and the storm are (the copies nearest the viewer), with the ground's height. */
export interface Flown {
  id: number;
  color: number;
  hand: Vec2;
  handY: number;
  storm: Vec2;
  groundY: number;
  /** Whether the storm follows: then the string is taut. */
  pulls: boolean;
}

export class KiteViews {
  private readonly views = new Map<number, KiteView>();
  constructor(private readonly scene: THREE.Scene) {}

  update(flown: Flown[], time: number, dt: number) {
    for (const f of flown) {
      let kv = this.views.get(f.id);
      if (!kv) this.views.set(f.id, (kv = this.make(f.color)));
      kv.up = Math.min(1, kv.up + dt / 1.5);
      const k = kv.up * (2 - kv.up);
      const [dx, dz] = [f.storm.x - f.hand.x, f.storm.z - f.hand.z];
      const away = Math.max(0.1, len({ x: dx, z: dz }));
      // It weaves from side to side, less so when it pulls.
      const sway = Math.sin(time * 1.3 + f.id * 2) * (f.pulls ? 0.5 : 1.6) * k;
      const [sx, sz] = [-dz / away, dx / away];
      const x = f.hand.x + dx * OUT * k + sx * sway;
      const z = f.hand.z + dz * OUT * k + sz * sway;
      const y0 = f.handY + HAND;
      const y = y0 + (Math.max(f.handY, f.groundY) + HEIGHT + Math.sin(time * 2.1 + f.id) * 0.4 - y0) * k;
      kv.kite.position.set(x, y, z);
      // Its face to its flier.
      kv.kite.rotation.set(-0.45, Math.atan2(-dx, -dz), -sway * 0.18, 'YXZ');
      kv.tail.forEach((bow, i) => {
        bow.position.set(Math.sin(time * 5 - i * 0.9 + f.id) * 0.12 * (i + 1), -1.8 - i * 0.45, 0);
        bow.rotation.z = Math.sin(time * 6 - i) * 0.5;
      });
      const at = kv.string.geometry.getAttribute('position') as THREE.BufferAttribute;
      const sag = (f.pulls ? 0.2 : 1.6) * k;
      for (let i = 0; i < STRING_POINTS; i++) {
        const t = i / (STRING_POINTS - 1);
        at.setXYZ(i, f.hand.x + (x - f.hand.x) * t, y0 + (y - y0) * t - Math.sin(Math.PI * t) * sag, f.hand.z + (z - f.hand.z) * t);
      }
      at.needsUpdate = true;
    }
    for (const [id, kv] of this.views) {
      if (flown.some((f) => f.id === id)) continue;
      this.scene.remove(kv.kite, kv.string);
      kv.string.geometry.dispose();
      for (const m of kv.mats) m.dispose();
      this.views.delete(id);
    }
  }

  private make(color: number): KiteView {
    const mat = (c: THREE.Color) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, side: THREE.DoubleSide });
    const main = mat(new THREE.Color(color));
    const light = mat(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55));
    const kite = new THREE.Group();
    kite.add(new THREE.Mesh(LEFT, main), new THREE.Mesh(RIGHT, light));
    const tail = Array.from({ length: BOWS }, (_, i) => new THREE.Mesh(BOW, i % 2 ? main : light));
    kite.add(...tail);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(STRING_POINTS * 3), 3));
    const string = new THREE.Line(geo, STRING_MAT);
    // (Its points move: what it was first is no guide to whether it is in sight.)
    string.frustumCulled = false;
    this.scene.add(kite, string);
    return { kite, tail, string, mats: [main, light], up: 0 };
  }
}
