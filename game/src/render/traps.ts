/** How traps look: an iron plate between two toothed jaws, flat on the ground until someone steps in and they snap shut. */
import * as THREE from 'three';
import type { Vec2 } from '../sim/math';

const IRON = new THREE.MeshLambertMaterial({ color: 0x5d5f68 });
const RUST = new THREE.MeshLambertMaterial({ color: 0x8a5a3a });
/** Your own: with a blue plate, so you know where you can walk. */
const OWN = new THREE.MeshLambertMaterial({ color: 0x3a7bd5, emissive: 0x3a7bd5, emissiveIntensity: 0.35 });
const R = 0.42;
const JAW = new THREE.TorusGeometry(R, 0.03, 6, 16, Math.PI);
const TOOTH = new THREE.ConeGeometry(0.035, 0.13, 5);
const PLATE = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12);
const BAR = new THREE.BoxGeometry(R * 2.2, 0.03, 0.06);
const TEETH = 7;

/** One jaw, lying flat, away from the middle; its hinge is along x. */
function jaw(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(JAW, IRON));
  for (let i = 0; i < TEETH; i++) {
    const a = ((i + 0.5) / TEETH) * Math.PI;
    const tooth = new THREE.Mesh(TOOTH, IRON);
    tooth.position.set(Math.cos(a) * R, Math.sin(a) * R, 0.06);
    tooth.rotation.x = Math.PI / 2;
    g.add(tooth);
  }
  return g;
}

/** A trap standing on its own origin. `shut`: 0 is open, flat on the ground, 1 is closed. */
export function buildTrap(own: boolean, shut = 0): THREE.Group {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(PLATE, own ? OWN : RUST);
  plate.position.y = 0.04;
  const bar = new THREE.Mesh(BAR, IRON);
  bar.position.y = 0.025;
  g.add(plate, bar);
  for (const side of [0, Math.PI]) {
    const hinge = new THREE.Group();
    hinge.rotation.y = side;
    const j = jaw();
    // Flat (teeth up) when open, nearly upright when shut.
    j.rotation.x = -Math.PI / 2 + shut * 1.25;
    hinge.position.y = 0.03;
    hinge.add(j);
    g.add(hinge);
  }
  for (const o of g.children) o.castShadow = true;
  return g;
}

/** One trap to draw: where it lies (the copy nearest the viewer), and whether it has someone in it. */
export interface TrapShown {
  key: string;
  at: Vec2;
  y: number;
  own: boolean;
  shut: boolean;
}

/** All traps in sight, and those that hold someone. */
export class TrapViews {
  private readonly views = new Map<string, THREE.Group>();
  constructor(private readonly scene: THREE.Scene) {}

  update(shown: TrapShown[]) {
    for (const t of shown) {
      let g = this.views.get(t.key);
      if (!g) {
        this.views.set(t.key, (g = buildTrap(t.own, t.shut ? 1 : 0)));
        g.rotation.y = t.at.x * 7;
        this.scene.add(g);
      }
      g.position.set(t.at.x, t.y, t.at.z);
    }
    // (Geometry and materials are shared by all: nothing to dispose of.)
    for (const [key, g] of this.views) {
      if (shown.some((t) => t.key === key)) continue;
      this.scene.remove(g);
      this.views.delete(key);
    }
  }
}
