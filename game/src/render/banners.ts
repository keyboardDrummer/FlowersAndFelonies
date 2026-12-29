/** The banners that captains plant (see sim/rules/captains.ts): tall, so that a town finds them between the trees. */
import * as THREE from 'three';
import type { Vec2 } from '../sim/math';
import type { Sim } from '../sim/sim';

const POLE = 8;
const CLOTH = { wide: 2.6, high: 1.7 };

interface BannerView {
  root: THREE.Group;
  cloth: THREE.Mesh;
}

export class BannerViews {
  private readonly shown = new Map<number, BannerView>();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly near: (p: Vec2) => Vec2,
  ) {}

  update(sim: Sim, time: number) {
    for (const b of sim.banners) {
      let bv = this.shown.get(b.id);
      if (!bv) this.shown.set(b.id, (bv = this.make()));
      const at = this.near(b.pos);
      // It goes up in half a second, and down again at the end.
      const up = Math.max(0.01, Math.min(1, (sim.time - b.at) * 2, b.until - sim.time));
      bv.root.position.set(at.x, sim.world.groundAt(b.pos), at.z);
      bv.root.scale.y = up;
      const corners = bv.cloth.geometry.getAttribute('position');
      for (let i = 0; i < corners.count; i++) {
        const x = corners.getX(i);
        corners.setZ(i, Math.sin(x * 2.4 - time * 5) * 0.16 * x);
      }
      corners.needsUpdate = true;
    }
    for (const [id, bv] of this.shown) {
      if (sim.banners.some((b) => b.id === id)) continue;
      this.scene.remove(bv.root);
      bv.root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.shown.delete(id);
    }
  }

  private make(): BannerView {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, POLE, 8).translate(0, POLE / 2, 0), new THREE.MeshLambertMaterial({ color: 0x6b4a2b }));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8).translate(0, POLE + 0.1, 0), new THREE.MeshLambertMaterial({ color: 0xe8b93c }));
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(CLOTH.wide, CLOTH.high, 10, 1).translate(CLOTH.wide / 2, 0, 0),
      new THREE.MeshLambertMaterial({ color: 0xc62f22, emissive: 0x4a0d08, side: THREE.DoubleSide }),
    );
    cloth.position.y = POLE - CLOTH.high / 2 - 0.1;
    const root = new THREE.Group();
    root.add(pole, tip, cloth);
    pole.castShadow = cloth.castShadow = true;
    this.scene.add(root);
    return { root, cloth };
  }
}
