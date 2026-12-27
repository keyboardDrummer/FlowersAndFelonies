/**
 * What someone under the bone curse looks like: a skeleton, instead of their own body. All of them are exactly the same, so nobody
 * can tell who it is, nor whether it is skeleton zero: no colours, no clothes, nothing in the hands.
 */
import * as THREE from 'three';
import { mergeStatic } from './merge';

/** The parts of a player's body that move; the skeleton has the same, and follows them. */
export interface BodyParts {
  body: THREE.Object3D;
  head: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
}

export interface SkeletonView extends BodyParts {
  body: THREE.Group;
  chest: THREE.Group;
  /** How far it has fallen into a heap: 0 on its feet, 1 lying there. */
  fallen: number;
}

const BONE = new THREE.MeshLambertMaterial({ color: 0xf1ead6, emissive: 0x2a2a30 });
const SHADE = new THREE.MeshLambertMaterial({ color: 0xc9bfa4 });
const DARK = new THREE.MeshBasicMaterial({ color: 0x15131a });
/** A cold light deep in the eye sockets. */
const GLOW = new THREE.MeshBasicMaterial({ color: 0x7fe9ff });

const GEO = {
  skull: new THREE.SphereGeometry(0.36, 18, 14),
  jaw: new THREE.BoxGeometry(0.34, 0.15, 0.26),
  tooth: new THREE.BoxGeometry(0.05, 0.08, 0.03),
  socket: new THREE.SphereGeometry(0.105, 12, 10),
  glow: new THREE.SphereGeometry(0.035, 8, 6),
  nose: new THREE.ConeGeometry(0.045, 0.09, 3),
  spine: new THREE.CylinderGeometry(0.04, 0.05, 0.62, 7),
  rib: new THREE.TorusGeometry(0.2, 0.026, 6, 16, Math.PI * 1.7),
  hip: new THREE.TorusGeometry(0.13, 0.05, 6, 12),
  collar: new THREE.CapsuleGeometry(0.032, 0.46, 3, 6),
  shaft: new THREE.CylinderGeometry(0.032, 0.032, 0.2, 6),
  joint: new THREE.SphereGeometry(0.055, 8, 6),
  finger: new THREE.CapsuleGeometry(0.017, 0.09, 2, 5),
  foot: new THREE.CapsuleGeometry(0.045, 0.13, 3, 6),
};

const HEAD_Y = 1.28;
const HIP_Y = 0.36;
const SHOULDER_Y = 0.78;

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}

/** Two bones and the joints between them, hanging down from its pivot. */
function limb(reach: number) {
  const g = new THREE.Group();
  const half = reach / 2;
  for (const i of [0, 1]) {
    g.add(mesh(GEO.joint, BONE, 0, -i * half, 0));
    const shaft = mesh(GEO.shaft, BONE, 0, -(i + 0.5) * half, 0);
    shaft.scale.y = half / 0.2;
    g.add(shaft);
  }
  g.add(mesh(GEO.joint, BONE, 0, -reach, 0));
  return g;
}

export function buildSkeleton(): SkeletonView {
  const body = new THREE.Group();
  const chest = new THREE.Group();
  chest.add(mesh(GEO.spine, SHADE, 0, 0.66, -0.06));
  for (let i = 0; i < 4; i++) {
    const rib = mesh(GEO.rib, BONE, 0, 0.88 - i * 0.095, 0);
    rib.rotation.set(Math.PI / 2 + 0.12, 0, Math.PI * 0.65 + Math.PI);
    rib.scale.set(1.12 - i * 0.07, 0.85 - i * 0.05, 1);
    chest.add(rib);
  }
  const collar = mesh(GEO.collar, BONE, 0, 0.95, 0);
  collar.rotation.z = Math.PI / 2;
  const hip = mesh(GEO.hip, BONE, 0, 0.4, 0);
  hip.rotation.x = Math.PI / 2;
  chest.add(collar, hip);

  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  const skull = mesh(GEO.skull, BONE, 0, 0.05, 0);
  skull.scale.set(1, 1, 1.02);
  head.add(skull, mesh(GEO.jaw, BONE, 0, -0.25, 0.12));
  for (const side of [-1, 1]) {
    const socket = mesh(GEO.socket, DARK, 0.135 * side, 0.03, 0.29);
    socket.scale.set(1, 1.15, 0.6);
    head.add(socket, mesh(GEO.glow, GLOW, 0.135 * side, 0.03, 0.352));
  }
  const nose = mesh(GEO.nose, DARK, 0, -0.1, 0.35);
  nose.scale.z = 0.4;
  head.add(nose, mesh(GEO.jaw, DARK, 0, -0.205, 0.135));
  head.children[head.children.length - 1].scale.set(0.93, 0.16, 1.02);
  for (let i = -2; i <= 2; i++) head.add(mesh(GEO.tooth, BONE, i * 0.062, -0.2, 0.262));

  const arm = (side: number) => {
    const g = limb(0.34);
    g.position.set(0.31 * side, SHOULDER_Y + 0.08, 0);
    for (let i = -1; i <= 1; i++) {
      const finger = mesh(GEO.finger, BONE, i * 0.045, -0.43, 0.01);
      finger.rotation.z = i * 0.35;
      g.add(finger);
    }
    return g;
  };
  const leg = (side: number) => {
    const g = limb(0.29);
    g.position.set(0.12 * side, HIP_Y, 0);
    const foot = mesh(GEO.foot, BONE, 0, -0.32, 0.05);
    foot.rotation.x = Math.PI / 2;
    g.add(foot);
    return g;
  };
  const parts = { head, armL: arm(1), armR: arm(-1), legL: leg(1), legR: leg(-1) };
  for (const g of [chest, ...Object.values(parts)]) body.add(mergeStatic(g));
  return { body, chest, ...parts, fallen: 1 };
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Puts it in the pose of the player's own body, with its arms reaching out; or in a heap on the ground while it is down. */
export function poseSkeleton(s: SkeletonView, of: BodyParts, down: boolean, speed: number, time: number, dt: number) {
  // It falls apart at once, and gets itself together slowly.
  s.fallen = Math.max(0, Math.min(1, s.fallen + (down ? dt * 5 : -dt * 1.6)));
  const k = s.fallen * s.fallen * (3 - 2 * s.fallen);
  const reach = Math.min(1, speed / 2.5);
  s.body.position.copy(of.body.position).multiplyScalar(1 - k);
  s.body.rotation.set(of.body.rotation.x * (1 - k), 0, of.body.rotation.z * (1 - k));
  s.chest.position.set(0, mix(0, 0.16, k), mix(0, -0.45, k));
  s.chest.rotation.set(mix(0, 1.45, k), 0, mix(0, 0.25, k));
  s.head.position.set(mix(0, 0.42, k), mix(HEAD_Y, 0.34, k), mix(0, 0.3, k));
  s.head.rotation.set(mix(of.head.rotation.x, -0.25, k), mix(of.head.rotation.y, 0.7, k), mix(Math.sin(time * 5) * 0.05 * reach, 0.5, k));
  for (const [part, own, side] of [[s.armL, of.armL, 1], [s.armR, of.armR, -1]] as const) {
    part.position.set(mix(0.31, 0.46, k) * side, mix(SHOULDER_Y + 0.08, 0.07, k), mix(0, side * 0.2, k));
    part.rotation.set(mix(mix(own.rotation.x, -1.45 + own.rotation.x * 0.2, reach), 1.57, k), mix(0, side * 0.9, k), mix(0.16, 0, k) * side);
  }
  for (const [part, own, side] of [[s.legL, of.legL, 1], [s.legR, of.legR, -1]] as const) {
    part.position.set(mix(0.12, 0.2, k) * side, mix(HIP_Y, 0.07, k), mix(0, -0.35 * side, k));
    part.rotation.set(mix(own.rotation.x, 1.57, k), mix(0, side * 2.1, k), mix(own.rotation.z, 0, k));
  }
}
