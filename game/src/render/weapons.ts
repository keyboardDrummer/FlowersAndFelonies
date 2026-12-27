import * as THREE from 'three';
import { Weapon, WEAPONS } from '../sim/weapons';
import { BOOTS } from '../sim/boots';
import { bootDisplay } from './boots';
import { buildBike } from './bike';
import { buildTrap } from './traps';
import { buildZeppelin } from './zeppelin';

/**
 * The weapons as small three.js models, in the space of the arm that holds them
 * (view.ts): the shield goes on the left arm, everything else in the right hand,
 * and a sword and shield on both.
 */

const mats = new Map<number, THREE.Material>();
const lambert = (color: number) => {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
};
function mesh(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, lambert(color));
  o.position.set(x, y, z);
  o.castShadow = shadow;
  return o;
}

const STEEL = 0xdfe5ec;
const WOOD = 0x7a4a22;
const DARK_WOOD = 0x5a3a22;
const STRING = 0xeeeeee;

/** The round shield, strapped to the left arm. */
function shieldModel(): THREE.Object3D {
  const g = new THREE.Group();
  const board = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 18), 0x9c6b3a);
  const rim = mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 24), 0x8a8a96);
  rim.rotation.x = Math.PI / 2;
  const boss = mesh(new THREE.SphereGeometry(0.08, 8, 6), 0xd8d8e0, 0, 0.04, 0);
  g.add(board, rim, boss);
  g.position.set(0.06, -0.24, 0.14);
  g.rotation.x = Math.PI / 2;
  g.rotation.z = Math.PI / 2;
  return g;
}

/** Which arm holds it. */
export const onLeftArm = (id: Weapon) => id === 'shield';
/** What else it puts on the other (left) arm, if anything. */
export const offHand = (id: Weapon): Weapon | undefined => (id === 'swordShield' ? 'shield' : undefined);

/** The model for the arm that holds it (what is on the other arm: see offHand). */
export function buildWeapon(id: Weapon): THREE.Object3D {
  const g = new THREE.Group();
  switch (id) {
    case 'sword':
    case 'swordShield': {
      g.add(
        mesh(new THREE.BoxGeometry(0.07, 0.75, 0.025), STEEL, 0, -0.62, 0.1),
        mesh(new THREE.BoxGeometry(0.28, 0.05, 0.06), 0x8a6a42, 0, -0.25, 0.1),
        mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.15, 6), DARK_WOOD, 0, -0.17, 0.1),
      );
      g.position.y = -0.1;
      g.rotation.x = Math.PI;
      break;
    }
    case 'spear': {
      // A long shaft held near its middle, with a leaf-shaped iron head.
      g.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.0, 6), WOOD, 0, -0.7, 0.1));
      const head = mesh(new THREE.ConeGeometry(0.06, 0.32, 6), STEEL, 0, -1.85, 0.1);
      head.rotation.x = Math.PI;
      g.add(head, mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 6), 0x8a6a42, 0, -1.68, 0.1));
      g.position.y = -0.1;
      g.rotation.x = Math.PI;
      break;
    }
    case 'axe': {
      // A two-handed haft with a broad, curved blade on one side.
      g.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.15, 6), DARK_WOOD, 0, -0.6, 0.1));
      const blade = new THREE.Shape();
      blade.moveTo(0, 0.12);
      blade.quadraticCurveTo(0.34, 0.3, 0.36, 0);
      blade.quadraticCurveTo(0.34, -0.3, 0, -0.12);
      blade.closePath();
      const geo = new THREE.ExtrudeGeometry(blade, { depth: 0.03, bevelEnabled: false });
      geo.translate(0.02, 0, -0.015);
      const b = mesh(geo, STEEL, 0, -1.05, 0.1);
      b.rotation.y = Math.PI / 2;
      g.add(b, mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), 0x4a4a52, 0, -1.05, 0.1));
      g.position.y = -0.1;
      g.rotation.x = Math.PI;
      break;
    }
    case 'bow':
    case 'longbow': {
      const r = id === 'longbow' ? 0.62 : 0.42;
      const limb = mesh(new THREE.TorusGeometry(r, id === 'longbow' ? 0.028 : 0.03, 6, 18, Math.PI), id === 'longbow' ? 0x9a6a32 : WOOD);
      limb.rotation.y = Math.PI / 2;
      const string = mesh(new THREE.CylinderGeometry(0.006, 0.006, r * 2, 4), STRING, 0, 0, 0, false);
      string.rotation.x = Math.PI / 2;
      g.add(limb, string);
      if (id === 'longbow') g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.14, 6), 0x2e5e3a, 0, 0.6, 0));
      g.position.set(0, -0.3, 0.05);
      g.rotation.x = Math.PI / 2;
      break;
    }
    case 'crossbow': {
      // A stock along the arm, held at the back; short, stiff limbs across its front.
      g.add(mesh(new THREE.BoxGeometry(0.07, 0.62, 0.08), DARK_WOOD, 0, -0.55, 0.06));
      const limbs = mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 14, Math.PI * 0.7), 0x4a4a52, 0, -0.78, 0.06);
      limbs.rotation.set(Math.PI / 2, 0, Math.PI * 0.15 + Math.PI);
      const string = mesh(new THREE.BoxGeometry(0.5, 0.008, 0.008), STRING, 0, -0.68, 0.06, false);
      const bolt = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 4), 0xb0855a, 0, -0.78, 0.11, false);
      bolt.name = 'bolt'; // hidden while reloading
      g.add(limbs, string, bolt);
      break;
    }
    case 'shield': {
      g.add(shieldModel());
      break;
    }
  }
  return g;
}

/** The slingshot everyone has: a forked stick with a rubber band. */
export function buildSlingshot(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.22, 6), 0x8a5a2e));
  for (const side of [-1, 1]) {
    const prong = mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.16, 6), 0x8a5a2e, 0.05 * side, 0.17, 0);
    prong.rotation.z = -0.4 * side;
    g.add(prong);
  }
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.012, 0.012), 0xc0392b, 0, 0.24, 0, false));
  return g;
}

/** A weapon slung across someone's back: flat against it, at a slant. */
export function slungWeapon(id: Weapon): THREE.Object3D {
  const lying = new THREE.Group();
  lying.add(weaponDisplay(id));
  // Its broad side to the back.
  const size = new THREE.Box3().setFromObject(lying).getSize(new THREE.Vector3());
  if (size.x < size.z) lying.rotation.y = Math.PI / 2;
  const g = new THREE.Group();
  g.add(lying);
  g.rotation.z = id === 'shield' ? 0 : 0.6;
  // (A spear would drag over the ground.)
  g.scale.setScalar(Math.min(1, 1.35 / Math.max(size.x, size.y, size.z)));
  return g;
}

/** A weapon on its own, upright and centred around the origin, for the shack's rack and its pictures. */
export function weaponDisplay(id: Weapon): THREE.Object3D {
  const m = buildWeapon(id);
  m.position.set(0, 0, 0);
  const g = new THREE.Group();
  g.add(m);
  if (id === 'shield') m.rotation.set(Math.PI / 2, 0, 0);
  if (offHand(id)) {
    // The sword stands behind the shield.
    const other = weaponDisplay(offHand(id)!);
    other.position.set(0.12, 0.5, 0.25);
    g.add(other);
  }
  const box = new THREE.Box3().setFromObject(g);
  const c = box.getCenter(new THREE.Vector3());
  for (const o of g.children) o.position.sub(c);
  return g;
}

/** A zeppelin without its long ladder, so the rest is not tiny. */
function zeppelinPicture(): THREE.Object3D {
  const z = buildZeppelin(0xd83a2e);
  z.ladder.removeFromParent();
  return z.root;
}

let thumbs: Map<string, string> | null = null;

/** A small picture of every weapon and pair of boots, the slingshot, the trap, the bike and the zeppelin, for the shacks, drawn once with a little offscreen renderer. */
export function shackThumbnails(): Map<string, string> {
  if (thumbs) return thumbs;
  thumbs = new Map();
  let r: THREE.WebGLRenderer;
  try {
    r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    return thumbs;
  }
  const size = 112;
  r.setSize(size, size);
  r.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 3, 4);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  const items = [
    // Lean weapons, so long ones fit and they read as 3D.
    ...WEAPONS.map((w) => ({ id: w.id as string, m: weaponDisplay(w.id), turn: 0.6, lean: w.id === 'shield' || w.id === 'swordShield' ? 0 : 0.7 })),
    ...BOOTS.map((b) => ({ id: b.id as string, m: bootDisplay(b.id), turn: 0.9, lean: 0 })),
    { id: 'slingshot', m: buildSlingshot() as THREE.Object3D, turn: 0.5, lean: 0.3 },
    { id: 'trap', m: buildTrap(false, 0.45) as THREE.Object3D, turn: 0.5, lean: 0 },
    { id: 'bike', m: buildBike().root as THREE.Object3D, turn: 1.1, lean: 0 },
    { id: 'zeppelin', m: zeppelinPicture(), turn: 0.9, lean: 0 },
  ];
  for (const { id, m, turn, lean } of items) {
    m.rotation.set(0, turn, lean);
    scene.add(m);
    const box = new THREE.Box3().setFromObject(m);
    const c = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).length() / 2;
    const d = radius / Math.sin((cam.fov * Math.PI) / 360);
    cam.position.set(c.x, c.y + d * 0.2, c.z + d * 0.98);
    cam.lookAt(c);
    r.render(scene, cam);
    thumbs.set(id, r.domElement.toDataURL());
    scene.remove(m);
  }
  r.dispose();
  r.forceContextLoss();
  return thumbs;
}
