import * as THREE from 'three';
import type { Vec2 } from '../sim/math';
import type { RunSpot } from '../sim/sim';

/** The colour of the swift shoes, and of the light over whoever runs in them. */
export const RUN_COLOR = 0x1fe0c0;

const shoeMat = new THREE.MeshLambertMaterial({ color: RUN_COLOR, emissive: RUN_COLOR, emissiveIntensity: 0.55 });
const soleMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25 });
const toe = new THREE.SphereGeometry(0.135, 12, 8);
const sole = new THREE.CylinderGeometry(0.14, 0.14, 0.04, 16);
const collar = new THREE.TorusGeometry(0.105, 0.03, 6, 16);
const flash = new THREE.BoxGeometry(0.014, 0.04, 0.2);

/** One swift shoe, in the space of the leg that wears it, like the boots (see boots.ts): it goes over whatever else is on the foot. */
export function buildSwiftShoe(side: number): THREE.Object3D {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  add(toe, shoeMat, 0, -0.29, 0.04).scale.set(1, 0.8, 1.45);
  add(sole, soleMat, 0, -0.36, 0.04).scale.z = 1.45;
  add(collar, shoeMat, 0, -0.2, 0).rotation.x = Math.PI / 2;
  add(flash, soleMat, side * 0.132, -0.28, 0.05).rotation.x = -0.35;
  return g;
}

/** A pillar of light that is brightest at the foot and fades out above the trees. */
function lightGeometry(radius: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius, radius, height, 14, 6, true).translate(0, height / 2, 0);
  const at = geo.getAttribute('position');
  const colors = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) colors.set([1, 1, 1, Math.pow(1 - at.getY(i) / height, 0.7)], i * 4);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  return geo;
}
const tall = lightGeometry(0.55, 34);
const small = lightGeometry(0.4, 7);

interface View {
  shoes: THREE.Group;
  light: THREE.Mesh;
}

/** The swift shoes on the ground, and the light that shows everyone from afar where they are: tall over a runner, low over shoes nobody wears. */
export class RunnerView {
  private readonly views: View[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  /** `spot`: where to draw each run, and how high the ground (or whoever wears the shoes) is there. `me`: your own light hardly shows, or you could not see where you run. */
  update(runs: readonly RunSpot[], me: number, spot: (r: RunSpot) => { at: Vec2; y: number }, time: number) {
    while (this.views.length < runs.length) {
      const shoes = new THREE.Group();
      for (const side of [1, -1]) {
        const s = buildSwiftShoe(side);
        s.position.set(0.17 * side, 0.4, 0);
        shoes.add(s);
      }
      shoes.scale.setScalar(1.7);
      const light = new THREE.Mesh(
        tall,
        new THREE.MeshBasicMaterial({ color: RUN_COLOR, transparent: true, opacity: 0.5, depthWrite: false, fog: false, side: THREE.DoubleSide, vertexColors: true }),
      );
      this.scene.add(shoes, light);
      this.views.push({ shoes, light });
    }
    this.views.forEach(({ shoes, light }, i) => {
      const r: RunSpot | undefined = runs[i];
      const here = !!r && r.nextAt === null;
      // While a runner waits for chasers the shoes still lie there, under a tall light.
      const worn = here && r.runner !== null && r.callUntil === null;
      shoes.visible = here && !worn;
      light.visible = here;
      if (!here) return;
      const { at, y } = spot(r);
      shoes.position.set(at.x, y + 0.12 + 0.08 * Math.sin(time * 2.4), at.z);
      shoes.rotation.y = time * 0.9;
      light.geometry = r.runner === null ? small : tall;
      light.position.set(at.x, y, at.z);
      (light.material as THREE.MeshBasicMaterial).opacity = worn && r.runner === me ? 0.08 : (r.runner === null ? 0.45 : 0.6) + 0.08 * Math.sin(time * 5);
    });
  }
}
