import * as THREE from 'three';
import { Outfit, SLOTS } from '../sim/cosmetics';
import {
  finishSpec,
  MonumentDesign,
  monumentHp,
  MonumentPose,
  monumentWear,
} from '../sim/monuments';
import { buildCosmetic } from './cosmetics';
import { buildDeer } from './deer';
import { mergeStatic } from './merge';
import { weaponDisplay } from './weapons';

/**
 * A monument: a statue of its builder in the clothes they wore, all in one material, on a plinth with their name and
 * text, and a donation box in front. Its front faces +z. The figure has the build of the characters in view.ts, but
 * with elbows, so it can strike a pose.
 */

export interface MonumentLook extends MonumentDesign {
  outfit: Outfit;
}

/** The height of a standing figure, hat aside; a pose that is higher or lower says so (Pose.tall). */
const FIGURE = 1.72;
const PLINTH_SHARE = 0.28;
/** Half the width of the plinth, per meter of monument. */
const HALF = 0.2;

type P3 = [number, number, number];
/**
 * A pose, in the measures of a standing figure facing +z with its feet at 0: hips at 0.4, shoulders at 0.8, the middle of
 * the big head (radius 0.4) at 1.28. Left is +x.
 */
interface Pose {
  /** Elbow and hand of each arm. */
  left: [P3, P3];
  right: [P3, P3];
  /** Knee and foot of each leg; standing with the feet this far apart when it says nothing. */
  legs?: { left: [P3, P3]; right: [P3, P3] };
  spread?: number;
  /** How the body bends at the hips: forward, turned, sideways. (The arms' points stay where they are.) */
  lean?: P3;
  /** Head: nod (down is positive), turn and tilt. */
  head: P3;
  /** Then the whole figure is moved, and turned about its feet. */
  at?: P3;
  spin?: P3;
  /** The whole statue, props and all, is turned to show its best side. */
  yaw?: number;
  /** How high it all is. */
  tall?: number;
  /** What it holds: a sword or an axe in this direction, from the right hand. */
  sword?: P3;
  axe?: { at: P3; dir: P3 };
  /** Fingers pointing on from a hand. */
  points?: ('left' | 'right')[];
  prop?: 'rock' | 'deer' | 'cloud' | 'ring' | 'pigeons';
}
const HIP_HAND: { left: [P3, P3]; right: [P3, P3] } = { left: [[0.52, 0.66, -0.04], [0.31, 0.5, 0.12]], right: [[-0.52, 0.66, -0.04], [-0.31, 0.5, 0.12]] };
const POSE: Record<MonumentPose, Pose> = {
  proud: { ...HIP_HAND, spread: 0.18, head: [-0.14, 0, 0] },
  hero: {
    left: HIP_HAND.left, right: [[-0.5, 0.92, 0.06], [-0.6, 1.14, 0.1]], head: [-0.12, 0, 0.06], sword: [-0.12, 1, 0.08],
    legs: { left: [[0.15, 0.27, 0.16], [0.16, 0.06, 0.22]], right: [[-0.15, 0.22, -0.06], [-0.18, 0.06, -0.14]] },
  },
  flex: { left: [[0.55, 0.84, 0], [0.56, 1.08, 0.02]], right: [[-0.55, 0.84, 0], [-0.56, 1.08, 0.02]], spread: 0.22, head: [-0.06, 0, 0] },
  // After Rodin: sitting on a rock, bent over, the right elbow on the left thigh and the chin on the back of the hand.
  thinker: {
    prop: 'rock', at: [0, 0.14, -0.16], tall: 1.62, yaw: 0.5,
    lean: [0.5, 0.22, 0], head: [-0.2, -0.12, 0.08],
    legs: { left: [[0.2, 0.46, 0.42], [0.18, -0.06, 0.4]], right: [[-0.2, 0.42, 0.42], [-0.19, -0.06, 0.24]] },
    right: [[0.14, 0.58, 0.48], [0.05, 0.76, 0.63]],
    left: [[0.47, 0.56, 0.3], [0.24, 0.5, 0.55]],
  },
  // The general on a rearing horse; but this is a deer.
  rider: {
    prop: 'deer', at: [0, 0.97, -0.06], tall: 2.5, yaw: 1.15,
    lean: [0.12, 0, 0], head: [-0.05, -0.5, 0], sword: [-0.35, 1, 0.45],
    legs: { left: [[0.36, 0.28, 0.2], [0.34, 0.02, 0.08]], right: [[-0.36, 0.28, 0.2], [-0.34, 0.02, 0.08]] },
    right: [[-0.52, 0.94, 0.1], [-0.64, 1.18, 0.2]], left: [[0.42, 0.68, 0.24], [0.12, 0.66, 0.44]],
  },
  // Flying, one fist first, on a trail of cloud.
  superfly: {
    prop: 'cloud', at: [0, 0.72, -0.85], spin: [0.98, 0, 0], tall: 2.15, yaw: 1.15,
    head: [-0.7, -0.4, 0],
    legs: { left: [[0.12, 0.2, 0], [0.12, -0.05, -0.02]], right: [[-0.13, 0.28, 0.2], [-0.13, 0.1, 0.02]] },
    right: [[-0.52, 1.24, 0.08], [-0.5, 1.88, 0.16]], left: [[0.46, 0.62, -0.1], [0.36, 0.42, 0.04]],
  },
  // Break dancing upside down.
  headspin: {
    at: [0, 1.7, 0], spin: [0, 0, Math.PI], tall: 1.95, yaw: -0.3,
    lean: [0, 0, 0], head: [0, 0, 0],
    legs: { left: [[0.42, 0.16, 0.12], [0.62, -0.12, 0.05]], right: [[-0.34, 0.28, 0.28], [-0.16, -0.02, 0.36]] },
    left: [[0.5, 1.0, 0.1], [0.62, 1.4, 0.16]], right: [[-0.5, 1.0, 0.1], [-0.62, 1.4, 0.16]],
  },
  crane: {
    head: [0.05, 0, 0], tall: 1.76,
    legs: { left: [[0.09, 0.23, 0.04], [0.04, 0.06, 0]], right: [[-0.18, 0.56, 0.36], [-0.17, 0.26, 0.46]] },
    left: [[0.52, 1.02, 0], [0.76, 1.3, 0.04]], right: [[-0.52, 1.02, 0], [-0.76, 1.3, 0.04]], points: [],
  },
  // Legs crossed, floating over the plinth with nothing to hold it up.
  lotus: {
    prop: 'ring', at: [0, 0.3, 0], tall: 2.0, head: [0.06, 0, 0],
    legs: { left: [[0.44, 0.34, 0.2], [-0.12, 0.27, 0.4]], right: [[-0.44, 0.34, 0.2], [0.12, 0.35, 0.36]] },
    left: [[0.5, 0.62, 0.08], [0.46, 0.48, 0.3]], right: [[-0.5, 0.62, 0.08], [-0.46, 0.48, 0.3]],
  },
  // On the knees, leaning back, shredding a great axe.
  rockstar: {
    at: [0, -0.08, 0], tall: 1.5, yaw: 0.25,
    lean: [-0.38, 0, 0.1], head: [-0.2, 0, 0.25],
    legs: { left: [[0.26, 0.17, 0.2], [0.28, 0.16, -0.24]], right: [[-0.26, 0.17, 0.2], [-0.28, 0.16, -0.24]] },
    axe: { at: [0.04, 0.62, 0.36], dir: [-1, -0.45, 0.1] },
    right: [[-0.52, 0.72, 0.08], [-0.2, 0.55, 0.42]], left: [[0.52, 0.72, 0.1], [0.36, 0.78, 0.4]],
  },
  disco: {
    lean: [0, 0, 0.12], head: [-0.1, 0.35, 0.12], points: ['right'], tall: 1.8,
    legs: { left: [[0.26, 0.24, 0.06], [0.36, 0.06, 0.02]], right: [[-0.12, 0.24, 0.12], [-0.2, 0.06, 0.02]] },
    right: [[-0.56, 1.04, 0.04], [-0.78, 1.36, 0.08]], left: HIP_HAND.left,
  },
  dab: {
    lean: [0.1, 0, 0.1], head: [0.38, -0.3, 0.3], tall: 1.7,
    legs: { left: [[0.26, 0.24, 0.08], [0.32, 0.06, 0]], right: [[-0.24, 0.24, 0.1], [-0.3, 0.06, 0]] },
    right: [[-0.52, 0.94, 0.36], [0.02, 1.16, 0.56]], left: [[0.52, 0.98, 0], [0.8, 1.22, 0]],
  },
  // Arms out like a scarecrow, and it has been found out.
  pigeons: { prop: 'pigeons', head: [0, 0, -0.1], spread: 0.1, tall: 1.9, left: [[0.56, 0.84, 0], [0.88, 0.88, 0]], right: [[-0.56, 0.84, 0], [-0.88, 0.88, 0]] },
};

const mats = new Map<string, THREE.MeshLambertMaterial>();
const lambert = (color: number, side: THREE.Side = THREE.FrontSide) => {
  const key = `${color}/${side}`;
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshLambertMaterial({ color, side })));
  return m;
};
const metals = new Map<string, THREE.Material>();
/** The gleaming version of a plain material. */
function metal(m: THREE.MeshLambertMaterial, shine: number): THREE.Material {
  const key = [m.vertexColors, m.side, m.vertexColors ? 0 : m.color.getHex(), shine].join();
  let out = metals.get(key);
  if (!out) {
    out = new THREE.MeshPhongMaterial({ color: m.color, vertexColors: m.vertexColors, side: m.side, specular: new THREE.Color(shine).multiplyScalar(0.85), shininess: 45, emissive: new THREE.Color(shine).multiplyScalar(0.07) });
    metals.set(key, out);
  }
  return out;
}
const mesh = (g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, lambert(color));
  o.position.set(x, y, z);
  return o;
};
const shade = (color: number, k: number) => new THREE.Color(color).multiplyScalar(k).getHex();

/** A rounded limb from one point to another. */
function limb(from: P3, to: P3, r: number, color: number) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const m = mesh(new THREE.CapsuleGeometry(r, a.distanceTo(b), 4, 8), color);
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return m;
}

/** What a statue is of loses its colours, but keeps its contrasts. */
function drain(o: THREE.Object3D) {
  o.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const c = (m.material as THREE.MeshLambertMaterial).color;
    const l = 0.45 + 0.5 * Math.sqrt(0.3 * c.r + 0.6 * c.g + 0.1 * c.b);
    m.material = lambert(new THREE.Color().setScalar(l).getHex(), (m.material as THREE.Material).side);
  });
  return o;
}

const UP = new THREE.Vector3(0, 1, 0);
const HIP_Y = 0.42;
const BASE = 0xe6e6e6;

/** The figure in its pose, with its props. Colours are plain greys: how light each part is in the statue. At wear 2 its left arm is gone. */
function figure(pose: Pose, outfit: Outfit, wear: number): THREE.Group {
  const DARK = 0x4c4c4c;
  const CLOTH = 0xcfcfcf;
  const all = new THREE.Group();
  const g = new THREE.Group();
  g.position.set(...(pose.at ?? [0, 0, 0]));
  g.rotation.set(...(pose.spin ?? [0, 0, 0]));
  all.add(g);
  // The upper body bends at the hips.
  const upper = new THREE.Group();
  upper.position.y = HIP_Y;
  upper.rotation.set(...(pose.lean ?? [0, 0, 0]));
  const body = new THREE.Group();
  body.position.y = -HIP_Y;
  const torso = mesh(new THREE.CapsuleGeometry(0.27, 0.22, 6, 14), CLOTH, 0, 0.62, 0);
  torso.scale.z = 0.85;
  body.add(torso);
  upper.add(body);
  g.add(upper);
  upper.updateMatrix();
  ([[1, pose.left, 'left'], [-1, pose.right, 'right']] as const).forEach(([side, [elbow, hand], name]) => {
    const shoulder = new THREE.Vector3(0.27 * side, 0.8 - HIP_Y, 0).applyMatrix4(upper.matrix);
    const from: P3 = [shoulder.x, shoulder.y, shoulder.z];
    if (side > 0 && wear > 1) {
      // Only a stump is left.
      const stump = shoulder.clone().lerp(new THREE.Vector3(...elbow), 0.35);
      g.add(limb(from, [stump.x, stump.y, stump.z], 0.085, CLOTH));
      return;
    }
    g.add(limb(from, elbow, 0.085, CLOTH), limb(elbow, hand, 0.078, CLOTH), mesh(new THREE.SphereGeometry(0.1, 10, 8), BASE, ...hand));
    if (pose.points?.includes(name)) {
      const dir = new THREE.Vector3(...hand).sub(new THREE.Vector3(...elbow)).normalize();
      const tip = new THREE.Vector3(...hand).addScaledVector(dir, 0.2);
      g.add(limb(hand, [tip.x, tip.y, tip.z], 0.03, BASE));
    }
  });
  const s = pose.spread ?? 0.1;
  const stand = (side: number): [P3, P3] => [[(0.12 + s * 0.17) * side, 0.23, 0.01], [(0.12 + s * 0.34) * side, 0.06, 0]];
  const shoes = ([[1, pose.legs?.left ?? stand(1)], [-1, pose.legs?.right ?? stand(-1)]] as const).map(([side, [knee, foot]]) => {
    g.add(limb([0.12 * side, HIP_Y - 0.03, 0], knee, 0.092, 0xb4b4b4), limb(knee, foot, 0.085, 0xb4b4b4));
    // The shoe goes on at the end of the shin. (Clothes for the feet are made for a hip 0.3 above the shoe.)
    const ankle = new THREE.Group();
    ankle.position.set(...foot);
    ankle.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...knee).sub(ankle.position).normalize());
    const l = new THREE.Group();
    l.position.y = 0.3;
    const shoe = mesh(new THREE.SphereGeometry(0.11, 10, 8), 0x9a9a9a, 0, -0.3, 0.04);
    shoe.scale.set(1, 0.7, 1.35);
    l.add(shoe);
    ankle.add(l);
    g.add(ankle);
    return l;
  });
  const head = new THREE.Group();
  head.position.y = 1.28;
  head.rotation.set(pose.head[0], pose.head[1], pose.head[2] + (wear > 1 ? 0.18 : 0));
  const hair = mesh(new THREE.SphereGeometry(0.42, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), 0xa8a8a8, 0, 0.03, -0.02);
  hair.rotation.x = -0.35;
  head.add(mesh(new THREE.SphereGeometry(0.4, 20, 16), BASE), hair);
  for (const a of [-0.6, 0, 0.6]) head.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), 0xa8a8a8, Math.sin(a) * 0.24, 0.26, 0.2));
  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.055, 10, 8), DARK, 0.13 * side, 0, 0.37);
    eye.scale.set(0.85, 1.2, 0.6);
    head.add(eye);
  }
  const smile = mesh(new THREE.TorusGeometry(0.07, 0.016, 6, 14, Math.PI), DARK, 0, -0.1, 0.385);
  smile.rotation.z = Math.PI;
  head.add(smile);
  body.add(head);
  let top = 0.42;
  for (const slot of SLOTS) {
    const id = outfit[slot];
    if (!id) continue;
    const parts = buildCosmetic(id);
    if (parts.top) top = Math.max(top, parts.top);
    for (const [to, part] of [[head, parts.head], [body, parts.body], [shoes[0], parts.legL], [shoes[1], parts.legR]] as const) if (part) to.add(drain(part));
  }
  // On its head, the hat is what it stands on.
  if (pose.spin?.[2] === Math.PI) g.position.y += top - 0.42;
  const hold = (id: 'sword' | 'axe', at: THREE.Vector3, dir: P3) => {
    const w = weaponDisplay(id);
    w.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...dir).normalize());
    if (id === 'axe') w.rotateY(Math.PI / 2); // its blade to the front
    w.position.copy(at);
    w.traverse((o) => o instanceof THREE.Mesh && (o.material = lambert(BASE)));
    g.add(w);
  };
  if (pose.sword) hold('sword', new THREE.Vector3(...pose.right[1]).addScaledVector(new THREE.Vector3(...pose.sword).normalize(), 0.38), pose.sword);
  if (pose.axe) hold('axe', new THREE.Vector3(...pose.axe.at), pose.axe.dir);
  if (pose.prop) all.add(PROPS[pose.prop](pose, top));
  all.rotation.y = pose.yaw ?? 0;
  return new THREE.Group().add(all);
}

/** What poses need around them, on the plinth. */
const PROPS: Record<NonNullable<Pose['prop']>, (pose: Pose, top: number) => THREE.Object3D> = {
  rock() {
    const g = new THREE.Group();
    const stone = (r: number, x: number, y: number, z: number, sy: number, turn: number) => {
      const m = mesh(new THREE.DodecahedronGeometry(r), 0x8c8c8c, x, y, z);
      m.scale.y = sy;
      m.rotation.y = turn;
      g.add(m);
    };
    stone(0.4, 0, 0.16, -0.2, 0.75, 0.4);
    stone(0.27, -0.26, 0.1, -0.02, 0.7, 1.3);
    stone(0.27, 0.27, 0.1, -0.12, 0.75, 2.2);
    return g;
  },
  deer() {
    // Rearing on its hind legs: the body turns about the hips, the legs hang from it.
    const { root, body, neck, legs } = buildDeer(true);
    const up = 0.62;
    body.rotation.x = -up;
    body.position.set(0, 0.64 - 0.64 * Math.cos(up) + 0.32 * Math.sin(up), -0.32 + 0.64 * Math.sin(up) + 0.32 * Math.cos(up));
    legs[0].rotation.x = -1.1;
    legs[1].rotation.x = -0.6;
    legs[2].rotation.x = up;
    legs[3].rotation.x = up - 0.12;
    neck.rotation.x = 1.15;
    // Sturdier legs than a live one, to carry all that metal.
    for (const l of legs) l.scale.set(1.8, 1, 1.8);
    root.scale.setScalar(1.35);
    root.position.z = 0.12;
    return drain(root);
  },
  cloud() {
    const g = new THREE.Group();
    const puffs: [number, number, number, number][] = [[0.3, 0.12, -0.42, 0.14], [0.27, 0.1, -0.16, -0.12], [0.24, 0.1, -0.68, -0.1], [0.21, 0.36, -0.42, 0], [0.16, 0.56, -0.4, 0.03], [0.13, 0.73, -0.36, 0]];
    for (const [r, y, z, x] of puffs) g.add(mesh(new THREE.SphereGeometry(r, 14, 10), 0xf4f4f4, x, y, z));
    return g;
  },
  ring() {
    const g = new THREE.Group();
    for (const [r, y] of [[0.5, 0.05], [0.36, 0.2], [0.22, 0.33]]) {
      const m = mesh(new THREE.TorusGeometry(r, 0.03, 8, 36), 0xf4f4f4, 0, y, 0.08);
      m.rotation.x = Math.PI / 2;
      g.add(m);
    }
    return g;
  },
  pigeons(_, top) {
    const g = new THREE.Group();
    const at: [number, number, number, number][] = [[0.54, 0.91, 0, 0.3], [0.86, 0.95, 0, -0.5], [-0.5, 0.905, 0, 2.7], [-0.84, 0.945, 0, 0.6], [0.02, 1.31 + top, 0, 0.9], [0.4, 0.07, 0.36, -0.9]];
    for (const [x, y, z, turn] of at) {
      const p = pigeon();
      p.position.set(x, y, z);
      p.rotation.y = turn;
      g.add(p);
    }
    return g;
  },
};

/** A plump pigeon sitting on y = 0, its beak to +z. */
function pigeon() {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(0.12, 12, 9), 0xdadada, 0, 0.1, 0);
  const neck = limb([0, 0.13, 0.07], [0, 0.23, 0.11], 0.052, 0xb4b4b4);
  body.scale.set(0.95, 0.9, 1.35);
  const beak = mesh(new THREE.ConeGeometry(0.02, 0.07, 6), BASE, 0, 0.26, 0.2);
  beak.rotation.x = Math.PI / 2;
  const tail = mesh(new THREE.BoxGeometry(0.1, 0.025, 0.16), 0x9a9a9a, 0, 0.11, -0.2);
  tail.rotation.x = 0.2;
  g.add(body, neck, mesh(new THREE.SphereGeometry(0.07, 10, 8), 0xb4b4b4, 0, 0.26, 0.11), beak, tail);
  for (const side of [-1, 1]) {
    const wing = mesh(new THREE.SphereGeometry(0.1, 10, 8), 0xa8a8a8, 0.09 * side, 0.12, -0.03);
    wing.scale.set(0.35, 0.7, 1.4);
    g.add(wing, mesh(new THREE.SphereGeometry(0.013, 6, 5), 0x4c4c4c, 0.055 * side, 0.28, 0.15));
  }
  return g;
}

/** Where a statue gleams: the points that stick out furthest in a few directions, on the side you see. */
function gleams(statue: THREE.Object3D): THREE.Vector3[] {
  const dirs = [[-0.7, 0.7, 0.5], [0.8, 0.5, 0.5], [0, 0.35, 1], [-0.8, -0.1, 0.7], [0.5, -0.3, 0.9]].map((d) => new THREE.Vector3(...d));
  const best = dirs.map(() => ({ d: -Infinity, at: new THREE.Vector3() }));
  const p = new THREE.Vector3();
  statue.updateMatrixWorld(true);
  const toStatue = statue.matrixWorld.clone().invert();
  statue.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = new THREE.Matrix4().multiplyMatrices(toStatue, o.matrixWorld);
    const pos = (o.geometry as THREE.BufferGeometry).attributes.position;
    for (let i = 0; i < pos.count; i += 2) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m);
      dirs.forEach((dir, k) => {
        const d = p.x * dir.x + (p.y - 0.8) * dir.y + p.z * dir.z;
        if (d > best[k].d) best[k] = { d, at: p.clone() };
      });
    }
  });
  return best.map((b, k) => b.at.addScaledVector(dirs[k], 0.04));
}

/** A standing monument. `name` is its builder's; `hp` the hits it can still take. */
export function buildMonument(m: MonumentLook, name: string, hp = monumentHp(m.size)): THREE.Group {
  const wear = monumentWear(m, hp);
  const spec = finishSpec(m.finish);
  const color = new THREE.Color(spec.color);
  const root = new THREE.Group();
  const half = HALF * m.size;
  const plinthH = PLINTH_SHARE * m.size;

  // The plinth: rough stone under a stone statue, dark marble under a metal one. It reaches into the ground, for slopes.
  const base = new THREE.Group();
  const marble = spec.shine ? 0x474b57 : 0x8f8d86;
  const block = (w: number, y0: number, y1: number, c: number) => base.add(mesh(new THREE.BoxGeometry(w * 2, y1 - y0, w * 2), c, 0, (y0 + y1) / 2, 0));
  block(half, -half - 0.8, plinthH * 0.12, shade(marble, 0.85));
  block(half * 0.88, plinthH * 0.12, plinthH * 0.9, marble);
  block(half * 0.97, plinthH * 0.9, plinthH, shade(marble, 1.12));
  // The donation box, beside the plate: a little chest with a slot and a coin on its front, always the same size.
  const bx = half + 0.27;
  const bz = half - 0.1;
  base.add(
    mesh(new THREE.BoxGeometry(0.42, 1.1, 0.34), 0x8a5a2e, bx, 0, bz),
    mesh(new THREE.BoxGeometry(0.5, 0.09, 0.42), 0x5a3a22, bx, 0.59, bz),
    mesh(new THREE.BoxGeometry(0.2, 0.02, 0.05), 0x17100b, bx, 0.64, bz),
  );
  const coin = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 18), 0xffcc33, bx, 0.33, bz + 0.18);
  coin.rotation.x = Math.PI / 2;
  base.add(coin);
  // Cracks across the plinth, and chips around it.
  const cracks: [number, number, number, number][] = [[-0.6, 0.75, 0.5, 0.9], [0.66, 0.35, 0.45, -0.8], [0.1, 0.84, 0.35, 0.5], [-0.7, 0.3, 0.4, -1.1], [0.72, 0.72, 0.4, 1.2]];
  for (const [x, y, l, a] of cracks.slice(0, [0, 3, 5][wear])) {
    for (let face = 0; face < 4; face++) {
      const side = new THREE.Group();
      side.rotation.y = (face * Math.PI) / 2;
      const c = mesh(new THREE.BoxGeometry(half * l, m.size * 0.008, 0.02), 0x1c1a18, x * half * 0.8, y * plinthH, half * 0.885);
      c.rotation.z = a;
      side.add(c);
      base.add(side);
    }
  }
  for (let i = 0; i < [0, 6, 14][wear]; i++) {
    const a = i * 2.4 + 0.7;
    const r = half * (1.15 + (i % 3) * 0.12);
    const chip = mesh(new THREE.DodecahedronGeometry(m.size * (0.018 + 0.008 * (i % 3))), i % 2 ? spec.color : marble, Math.sin(a) * r, 0.05, Math.cos(a) * r);
    chip.rotation.set(a, a * 1.7, 0);
    base.add(chip);
  }
  base.traverse((o) => ((o.castShadow = true), (o.receiveShadow = true)));
  mergeStatic(base);
  root.add(base);

  // The statue: the figure's greys tinted by what it is made of.
  const statue = figure(POSE[m.pose], m.outfit, wear);
  statue.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = true;
    const old = o.material as THREE.MeshLambertMaterial;
    o.material = lambert(old.color.clone().multiply(color).getHex(), old.side);
  });
  mergeStatic(statue);
  if (spec.shine) statue.traverse((o) => o instanceof THREE.Mesh && (o.material = metal(o.material as THREE.MeshLambertMaterial, spec.shine!)));
  const k = (m.size * (1 - PLINTH_SHARE)) / (POSE[m.pose].tall ?? FIGURE);
  const shiny = spec.shine ? gleams(statue) : [];
  statue.scale.setScalar(k);
  statue.position.y = plinthH;
  statue.rotation.z = [0, 0.03, 0.09][wear];
  root.add(statue);

  const plate = nameplate(name, m.text, spec.shine ? spec.color : null);
  if (plate) {
    const w = half * 1.68;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * PLATE_H / PLATE_W), new THREE.MeshLambertMaterial({ map: plate }));
    p.name = 'plate';
    p.position.set(0, plinthH * 0.52, half * 0.88 + 0.015);
    root.add(p);
  }
  if (spec.shine) {
    const glints = new THREE.Group();
    glints.name = 'glints';
    const map = glintTexture();
    if (map) {
      for (const at of shiny) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: spec.shine, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        s.position.copy(at).multiplyScalar(k).setY(plinthH + at.y * k);
        s.userData.size = 0.16 * m.size;
        s.scale.setScalar(0.001);
        glints.add(s);
      }
    }
    root.add(glints);
  }
  return root;
}

/** The glints flash one after another, each now and then. */
export function twinkle(monument: THREE.Object3D, time: number) {
  monument.getObjectByName('glints')?.children.forEach((s, i) => {
    const flash = Math.max(0, Math.sin(time * 1.1 + i * 1.257)) ** 24;
    s.scale.setScalar(Math.max(0.001, flash * (s.userData.size as number)));
  });
}

/** Frees what a model of a monument holds on the graphics card, next to its geometry. */
export function disposeMonument(root: THREE.Object3D) {
  const plate = root.getObjectByName('plate') as THREE.Mesh<THREE.BufferGeometry, THREE.Material> | undefined;
  if (plate) {
    (plate.material as THREE.MeshLambertMaterial).map?.dispose();
    plate.material.dispose();
  }
  root.getObjectByName('glints')?.children.forEach((s) => (s as THREE.Sprite).material.dispose());
}

const PLATE_W = 640;
const PLATE_H = 360;

/** The plate on the front: the name, and the builder's text under it in as big letters as fit. (None outside a browser.) */
function nameplate(name: string, text: string, metalColor: number | null): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = PLATE_W;
  c.height = PLATE_H;
  const x = c.getContext('2d');
  if (!x) return null;
  const ink = metalColor === null ? '#2c2a27' : `#${metalColor.toString(16).padStart(6, '0')}`;
  x.fillStyle = metalColor === null ? '#c9c5ba' : '#1d1f27';
  x.fillRect(0, 0, PLATE_W, PLATE_H);
  x.strokeStyle = x.fillStyle = ink;
  x.lineWidth = 8;
  x.strokeRect(14, 14, PLATE_W - 28, PLATE_H - 28);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const room = PLATE_W - 80;
  let size = 96;
  const font = (px: number, bold = false) => (x.font = `${bold ? 'bold ' : ''}${px}px Georgia, 'Times New Roman', serif`);
  for (font(size, true); size > 30 && x.measureText(name).width > room; font(size, true)) size -= 4;
  x.fillText(name, PLATE_W / 2, text ? 88 : PLATE_H / 2, room);
  if (text) {
    x.fillRect(PLATE_W / 2 - 90, 146, 180, 4);
    let lines: string[] = [];
    let px = 60;
    for (; px >= 26; px -= 2) {
      font(px);
      lines = wrapWords(text, (s) => x.measureText(s).width <= room);
      if (lines.length * px * 1.15 <= PLATE_H - 190) break;
    }
    lines.forEach((l, i) => x.fillText(l, PLATE_W / 2, 158 + (PLATE_H - 184) / 2 + (i - (lines.length - 1) / 2) * px * 1.15, room));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Breaks a text into lines that fit; a word too long for a line is broken too. */
export function wrapWords(text: string, fits: (line: string) => boolean): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of text.split(' ')) {
    if (line && fits(`${line} ${word}`)) {
      line += ` ${word}`;
      continue;
    }
    if (line) lines.push(line);
    while (!fits(word) && [...word].length > 1) {
      const chars = [...word];
      let n = chars.length - 1;
      while (n > 1 && !fits(chars.slice(0, n).join(''))) n--;
      lines.push(chars.slice(0, n).join(''));
      word = chars.slice(n).join('');
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

let glint: THREE.Texture | null = null;
/** A four-pointed star of light. */
function glintTexture(): THREE.Texture | null {
  if (glint || typeof document === 'undefined') return glint;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  if (!x) return null;
  x.translate(32, 32);
  x.fillStyle = '#fff';
  x.beginPath();
  for (let i = 0; i < 8; i++) x.lineTo(Math.cos((i * Math.PI) / 4) * (i % 2 ? 4 : 31), Math.sin((i * Math.PI) / 4) * (i % 2 ? 4 : 31));
  x.fill();
  return (glint = new THREE.CanvasTexture(c));
}

/** Draws a design for the building menu, on a canvas of its own. */
export class MonumentPhoto {
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(2, 3, 4);
    this.scene.add(sun);
  }

  draw(m: MonumentLook, name: string) {
    try {
      this.renderer ??= new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
    } catch {
      return; // No WebGL to spare: no picture.
    }
    // Always drawn as big: the size is shown by a person next to it.
    const model = buildMonument(m, name);
    model.rotation.y = -0.35;
    const person = new THREE.Group();
    person.add(mesh(new THREE.CapsuleGeometry(0.27, 0.6, 6, 14), 0x7aa6c8, 0, 0.6, 0), mesh(new THREE.SphereGeometry(0.4, 16, 12), 0x9cc3e0, 0, 1.28, 0));
    person.position.set(-HALF * m.size * 1.3 - 0.7, 0, HALF * m.size);
    const both = new THREE.Group();
    both.add(model, person);
    this.scene.add(both);
    // Room for a high hat.
    const h = Math.max(m.size * 1.12, new THREE.Box3().setFromObject(model).max.y * 1.04);
    const d = (h * 0.62) / Math.tan((this.cam.fov * Math.PI) / 360);
    this.cam.aspect = this.canvas.width / this.canvas.height;
    this.cam.position.set(-0.05 * m.size, h * 0.5, d);
    this.cam.lookAt(-0.05 * m.size, h * 0.45, 0);
    this.cam.updateProjectionMatrix();
    twinkle(model, 1.25);
    this.renderer.setSize(this.canvas.width, this.canvas.height, false);
    this.renderer.render(this.scene, this.cam);
    this.scene.remove(both);
    disposeMonument(model);
    both.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
  }

  /** Gives the graphics card its memory back. */
  close() {
    this.renderer?.dispose();
  }
}
