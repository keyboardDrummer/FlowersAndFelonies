import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Each mesh costs the CPU a draw call every frame, however small it is. Models here are built from many little
 * ones; these are joined into as few meshes as look the same, with the colours in the vertices.
 */

/** Materials for joined meshes, white with the colours from the vertices, by everything else about them. */
const shared = new Map<string, THREE.Material>();

type Plain = THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;

/** Whether a mesh can be joined: a plain, solid material that is the only one, and not mirrored. */
function plain(m: THREE.Mesh): m is THREE.Mesh<THREE.BufferGeometry, Plain> {
  const mat = m.material;
  if (Array.isArray(mat) || mat.transparent || m.children.length > 0 || !m.visible || m instanceof THREE.InstancedMesh) return false;
  return (mat instanceof THREE.MeshLambertMaterial || mat instanceof THREE.MeshBasicMaterial) && !mat.map && !mat.vertexColors;
}

const lookOf = (mat: Plain) =>
  mat instanceof THREE.MeshLambertMaterial
    ? ['lambert', mat.side, mat.flatShading, mat.emissive.getHex(), mat.emissiveIntensity].join()
    : ['basic', mat.side].join();

function sharedMaterial(look: string, mat: Plain): THREE.Material {
  let m = shared.get(look);
  if (!m) {
    const c = mat.clone();
    c.color.set(0xffffff);
    c.vertexColors = true;
    shared.set(look, (m = c));
  }
  return m;
}

/**
 * Joins the meshes under `root` that never move against it, by look. What is in `keep`, with all under it,
 * stays as it is: parts that move, hide or change colour on their own. Looks the same as before.
 */
export function mergeStatic<T extends THREE.Object3D>(root: T, keep: Iterable<THREE.Object3D> = []): T {
  const kept = new Set(keep);
  const groups = new Map<string, { mat: THREE.Material; cast: boolean; receive: boolean; geos: THREE.BufferGeometry[]; from: THREE.Mesh[] }>();
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const visit = (o: THREE.Object3D) => {
    if (kept.has(o) || (o !== root && !o.visible)) return;
    if (o !== root && o instanceof THREE.Mesh && plain(o)) {
      const place = new THREE.Matrix4().multiplyMatrices(toRoot, o.matrixWorld);
      if (place.determinant() > 0) {
        const look = lookOf(o.material);
        const key = [look, o.castShadow, o.receiveShadow, o.renderOrder].join();
        let g = groups.get(key);
        if (!g) groups.set(key, (g = { mat: sharedMaterial(look, o.material), cast: o.castShadow, receive: o.receiveShadow, geos: [], from: [] }));
        g.geos.push(painted(o.geometry, o.material.color, place));
        g.from.push(o);
      }
      return;
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  for (const g of groups.values()) {
    if (g.from.length < 2) continue; // Nothing to win.
    const m = new THREE.Mesh(mergeGeometries(g.geos), g.mat);
    m.castShadow = g.cast;
    m.receiveShadow = g.receive;
    m.renderOrder = g.from[0].renderOrder;
    for (const o of g.from) o.removeFromParent();
    root.add(m);
  }
  dropEmpty(root, kept);
  return root;
}

/** A copy of a geometry at its place, in one colour, with only what a plain material needs. */
function painted(geo: THREE.BufferGeometry, color: THREE.Color, place: THREE.Matrix4): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const n = geo.attributes.position.count;
  out.setAttribute('position', geo.attributes.position.clone());
  out.setAttribute('normal', geo.attributes.normal.clone());
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(colors, i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.setIndex(geo.index ? [...geo.index.array] : [...Array(n).keys()]);
  return out.applyMatrix4(place);
}

/** Removes the groups that merging left with nothing in them; named ones may be there to be filled. */
function dropEmpty(o: THREE.Object3D, kept: Set<THREE.Object3D>) {
  for (const c of [...o.children]) {
    if (kept.has(c)) continue;
    dropEmpty(c, kept);
    if (c.type === 'Group' && !c.children.length && !c.name) o.remove(c);
  }
}
