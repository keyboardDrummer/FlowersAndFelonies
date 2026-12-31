import * as THREE from 'three';
import { Crate, crateLevel, GOODS } from '../sim/crates';
import { crateSpot } from './wagon';

/**
 * Crates of goods: stacked on a town's square, on someone's head, on a wagon, or lying where they were lost. Each is one box: the planks are
 * in its picture, with a band in the colour of what is in it, so you see from afar what someone carries.
 */
const SIZE = 0.56;
const HIGH = 0.46;
const box = new THREE.BoxGeometry(SIZE, HIGH, SIZE);
const materials = new Map<string, THREE.Material>();

function materialFor(goods: string): THREE.Material {
  let m = materials.get(goods);
  if (m) return m;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c08a4e';
  g.fillRect(0, 0, 64, 64);
  // Four planks, a frame around them, and the band.
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#b47f45' : '#c99559';
    g.fillRect(0, i * 16, 64, 15);
    g.fillStyle = '#7c5228';
    g.fillRect(0, i * 16 + 15, 64, 1);
  }
  const i = Math.max(0, (GOODS as readonly string[]).indexOf(goods));
  g.fillStyle = `hsl(${Math.round((i * 137.5) % 360)} 70% 48%)`;
  g.fillRect(0, 24, 64, 16);
  g.strokeStyle = '#8a5c2e';
  g.lineWidth = 9;
  g.strokeRect(2, 2, 60, 60);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  m = new THREE.MeshLambertMaterial({ map });
  materials.set(goods, m);
  return m;
}

interface View {
  mesh: THREE.Mesh;
  /** Who carries it, when that shows. */
  carrier: number | null;
}

export class CrateViews {
  private readonly views = new Map<number, View>();
  constructor(private readonly scene: THREE.Scene) {}

  /**
   * Call every frame. `body`: the body of a carrier the viewer sees, if they do, and how high the top of their head is. (A crate floating about would give away someone who
   * hides.) `wagon`: a wagon as drawn, if it shows.
   */
  update(crates: readonly Crate[], now: number, time: number, ground: (p: Crate['pos']) => number, body: (id: number) => { on: THREE.Object3D; top: number } | undefined, wagon: (id: number) => THREE.Object3D | undefined) {
    const loaded = new Map<number, number>();
    for (const c of crates) {
      let v = this.views.get(c.id);
      if (!v) {
        const mesh = new THREE.Mesh(box, materialFor(c.goods));
        mesh.castShadow = mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.views.set(c.id, (v = { mesh, carrier: null }));
      }
      const { mesh } = v;
      v.carrier = c.carrier;
      if (c.carrier !== null) {
        const b = body(c.carrier);
        mesh.visible = !!b;
        if (!b) continue;
        b.on.updateWorldMatrix(true, false);
        mesh.position.set(0, b.top + HIGH / 2, 0).applyMatrix4(b.on.matrixWorld);
        b.on.getWorldQuaternion(mesh.quaternion);
        continue;
      }
      if (c.wagon !== null) {
        const place = loaded.get(c.wagon) ?? 0;
        loaded.set(c.wagon, place + 1);
        const on = wagon(c.wagon);
        mesh.visible = !!on;
        if (!on) continue;
        on.updateWorldMatrix(true, false);
        mesh.position.copy(crateSpot(place)).applyMatrix4(on.matrixWorld).y += HIGH / 2;
        on.getWorldQuaternion(mesh.quaternion);
        continue;
      }
      const at = c.pos;
      mesh.position.set(at.x, ground(c.pos) + HIGH / 2 + (c.slot === null ? 0 : crateLevel(c.slot) * HIGH), at.z);
      mesh.rotation.set(0, c.id * 2.4 * (c.slot === null ? 1 : 0.1), 0);
      // One that lies about blinks in its last seconds.
      mesh.visible = c.until === null || c.until - now > 8 || Math.sin(time * 10) > -0.3;
    }
    for (const [id, { mesh }] of this.views) {
      if (crates.some((c) => c.id === id)) continue;
      this.scene.remove(mesh);
      this.views.delete(id);
    }
  }

  /** Those that move: the ones someone else carries. */
  carried(me: number): THREE.Object3D[] {
    return [...this.views.values()].filter((v) => v.carrier !== null && v.carrier !== me && v.mesh.visible).map((v) => v.mesh);
  }
}
