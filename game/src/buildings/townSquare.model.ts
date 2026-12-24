import * as THREE from 'three';
import { pavingMesh } from '../render/roads';
import { TOWER_HEIGHT, TOWN_REACH } from './townSquare';
import {
  BuildingModel,
  DARK,
  lambert,
  shade,
  Site,
  STONE,
  WOOD,
} from './modelKit';
import { roadNodeModel } from './waypoint.model';

/** The paving reaches this far from the middle, around the foot of the tower. */
const PAVED = 3.4;
const CREAM = 0xfff3df;
const BOARD_W = 512;
const BOARD_H = 128;

/** A clock tower: a stone shaft with a clock on every side under a pointed roof, and a board with the name of the town. A banner turns on top. */
function tower(s: Site): THREE.Object3D {
  const d = s.damage;
  const h = TOWER_HEIGHT - 1.5;
  s.box(1, 0.35, 1, shade(STONE, 0.8), 0, 0.17, 0);
  s.box(0.7, h, 0.7, STONE, 0, h / 2, 0);
  s.box(0.86, 0.12, 0.86, shade(STONE, 0.8), 0, h - 0.95, 0);
  for (let i = 0; i < 4; i++) {
    // A clock on each side, but for those that were knocked off.
    if (i < [0, 1, 3][d]) continue;
    const side = new THREE.Group();
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 20), lambert(CREAM));
    face.rotation.x = Math.PI / 2;
    const hand = (len: number, turn: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, len, 0.02), lambert(DARK));
      m.position.set((Math.sin(turn) * len) / 2, (Math.cos(turn) * len) / 2, 0.035);
      m.rotation.z = -turn;
      return m;
    };
    side.add(face, hand(0.22, 0), hand(0.16, 2));
    side.children.forEach((m) => (m.position.z += 0.37));
    s.add(side, 0, h - 0.45, 0, 0, (i * Math.PI) / 2, 0);
  }
  if (d > 0) s.hole(0.1, 1.1, 0.36, 0, 0.18);
  if (d < 2) s.add(new THREE.Mesh(new THREE.ConeGeometry(0.78, 1, 4), lambert(s.color)), 0, h + 0.5, 0, 0, Math.PI / 4, d * 0.12);
  // The board hangs askew after a hit. Its front gets the name (see animate).
  const board = new THREE.Group();
  board.name = 'board';
  for (const turn of [0, Math.PI]) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 0.06), lambert(WOOD));
    const text = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), lambert(CREAM));
    text.name = 'text';
    text.position.z = 0.035;
    const g = new THREE.Group();
    g.add(plank, text);
    g.rotation.y = turn;
    g.position.z = Math.cos(turn) * 0.42;
    board.add(g);
  }
  s.add(board, 0, 1.95, 0, 0, 0, [0, 0.1, -0.3][d]);
  const sign = new THREE.Group();
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.32, 0.03), lambert(s.color));
  flag.position.set(0.3, 0.45, 0);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6), lambert(DARK));
  pole.position.y = 0.3;
  sign.add(flag, pole);
  return sign;
}

/** The name in as big letters as fit. (None outside a browser.) */
function lettering(name: string): THREE.Material | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = BOARD_W;
  c.height = BOARD_H;
  const x = c.getContext('2d');
  if (!x) return null;
  x.fillStyle = '#fff3df';
  x.fillRect(0, 0, BOARD_W, BOARD_H);
  x.fillStyle = '#4a3020';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const room = BOARD_W - 40;
  let size = 84;
  const font = () => (x.font = `bold ${size}px Georgia, 'Times New Roman', serif`);
  for (font(); size > 24 && x.measureText(name).width > room; font()) size -= 4;
  x.fillText(name, BOARD_W / 2, BOARD_H / 2 + 4, room);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshLambertMaterial({ map });
}

export const townSquareModel: BuildingModel = {
  ...roadNodeModel,
  build: tower,
  base: () => new THREE.BoxGeometry(1, 1.4, 1),
  signY: TOWER_HEIGHT - 0.55,
  loose: ['board'],
  ground: (w, at) => pavingMesh(w, at, false, PAVED),
  // It also shows which shops will be in the town: a ring a little above the ground.
  preview(arrow) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(TOWN_REACH - 0.15, TOWN_REACH, 64));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.35;
    return [...roadNodeModel.preview(arrow), ring];
  },
  animate(group, shack) {
    if (!shack.town || group.userData.lettered === shack.town) return;
    group.userData.lettered = shack.town;
    const letters = (group.userData.letters = lettering(shack.town));
    if (letters) group.traverse((o) => o.name === 'text' && ((o as THREE.Mesh).material = letters));
  },
  dispose(group) {
    const letters = group.userData.letters as THREE.MeshLambertMaterial | undefined;
    letters?.map?.dispose();
    letters?.dispose();
  },
};
