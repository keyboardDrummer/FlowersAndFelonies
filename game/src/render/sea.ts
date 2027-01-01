/** The sea around the island (see World), but for the zones with canyons, which have a canyon around them: one flat sheet of water from a little under the shore to beyond where the fog ends. */
import * as THREE from 'three';
import { SEA, World } from '../sim/world';
import { blendColor } from './zoneLooks';

/** The sheet is made of squares this big (meters), of which those on dry land are left out: the land may lie lower than the sea. */
const CELL = 2;
/** It goes on for this far past the edge of the map (meters). */
const BEYOND = 450;
/** The land is this wide a beach along the shore (meters). */
export const BEACH_WIDTH = 7;

export function buildSea(w: World): THREE.Mesh {
  const verts: number[] = [];
  const colors: number[] = [];
  const c = new THREE.Color();
  const quad = (x0: number, z0: number, x1: number, z1: number) => {
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      verts.push(x, SEA, z);
      blendColor(w, { x: Math.max(-w.halfX, Math.min(w.halfX, x)), z: Math.max(-w.halfZ, Math.min(w.halfZ, z)) }, (l) => l.sea, c);
      colors.push(c.r, c.g, c.b);
    }
  };
  /** Whether what starts at this x is beside a zone with canyons. */
  const dry = (x: number) => w.streamKindAt(x + 0.5) === 'canyon';
  /** Whether any corner of the square that starts here is in the sea, or as good as. */
  const wet = (x: number, z: number) => !dry(x) && [[0, 0], [CELL, 0], [0, CELL], [CELL, CELL]].some(([a, b]) => w.inlandAt({ x: x + a, z: z + b }) < 1);
  for (let z = -w.halfZ; z < w.halfZ; z += CELL) {
    for (let x = -w.halfX; x < w.halfX; x += CELL) {
      if (!wet(x, z)) continue;
      // As much of this row at once as is wet (but in pieces: its colour may change along the way).
      const from = x;
      while (x + CELL < w.halfX && x + CELL - from < 40 && wet(x + CELL, z)) x += CELL;
      quad(from, z, x + CELL, z + CELL);
    }
  }
  // Around the land, in pieces: its colour may change along the way here too.
  const step = w.mixed ? 20 : w.sizeX;
  for (let x = -w.halfX; x < w.halfX; x += step) {
    if (dry(x)) continue;
    quad(x, -w.halfZ - BEYOND, x + step, -w.halfZ);
    quad(x, w.halfZ, x + step, w.halfZ + BEYOND);
  }
  const ends = [-w.halfZ - BEYOND, ...Array.from({ length: Math.round(w.sizeZ / step) + 1 }, (_, i) => -w.halfZ + i * step), w.halfZ + BEYOND];
  for (let i = 1; i < ends.length; i++) {
    if (!dry(-w.halfX)) quad(-w.halfX - BEYOND, ends[i - 1], -w.halfX, ends[i]);
    if (!dry(w.halfX - 1)) quad(w.halfX, ends[i - 1], w.halfX + BEYOND, ends[i]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.9, shininess: 90, specular: 0x99bbdd }));
}
