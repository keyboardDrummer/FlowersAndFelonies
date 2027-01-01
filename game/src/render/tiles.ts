/**
 * The land in tiles. A big world has more trees, grass and ground than can be drawn every frame, and fog hides most of it anyway: in
 * groups by place, whatever is out of view or too far away is skipped.
 */
import * as THREE from 'three';

/** How big a tile is (meters). */
export const TILE = 125;

/** The numbers of things, in groups of those on the same tile. */
export function byPlace(places: THREE.Matrix4[]): number[][] {
  const groups = new Map<string, number[]>();
  places.forEach((m, i) => {
    const key = `${Math.floor(m.elements[12] / TILE)},${Math.floor(m.elements[14] / TILE)}`;
    const group = groups.get(key);
    if (group) group.push(i);
    else groups.set(key, [i]);
  });
  return [...groups.values()];
}

/** A piece of ground in tiles that share their points, each with only its own triangles. */
export function pieces(geo: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const pos = geo.getAttribute('position');
  const index = geo.getIndex()!;
  const tiles = new Map<number, number[]>();
  for (let f = 0; f < index.count; f += 3) {
    const a = index.getX(f);
    const key = Math.floor(pos.getX(a) / TILE) * 4096 + Math.floor(pos.getZ(a) / TILE);
    let tile = tiles.get(key);
    if (!tile) tiles.set(key, (tile = []));
    tile.push(a, index.getX(f + 1), index.getX(f + 2));
  }
  return [...tiles.values()].map((tile) => {
    const part = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geo.attributes)) part.setAttribute(name, attribute);
    part.setIndex(new THREE.BufferAttribute(new Uint32Array(tile), 1));
    // (Around its own points: those of the others do not count.)
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (const i of tile) box.expandByPoint(p.fromBufferAttribute(pos, i));
    part.boundingBox = box;
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return part;
  });
}
