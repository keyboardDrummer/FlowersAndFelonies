/** Flares over what lookouts warned about, and the glint of binoculars that point at you. */
import * as THREE from 'three';
import type { Vec2 } from '../sim/math';
import { dist, wrapDX, wrapDZ } from '../sim/math';
import { SPY_HALF } from '../sim/shacks';
import type { Sim } from '../sim/sim';
import type { Player } from '../sim/rules';

/** The two round pictures: how big, and how far from the middle, against the height of the screen. */
const LENS_R = 0.4;
const LENS_X = 0.27;
/** The camera's field of view (degrees, up and down) with which the lenses show SPY_HALF to either side. */
export const SPY_FOV = (2 * Math.atan((Math.tan(SPY_HALF) * 0.5) / (LENS_R + LENS_X)) * 180) / Math.PI;

/** The dark around the lenses, with a small mark in the middle. */
export function makeLenses(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'lenses';
  const lens = (x: number, r: number, fill: string) => `<circle cx="${x * 100}" cy="0" r="${r * 100}" fill="${fill}"/>`;
  const both = (r: number, fill: string) => lens(-LENS_X, r, fill) + lens(LENS_X, r, fill);
  el.innerHTML = `<svg viewBox="-50 -50 100 100"><defs><mask id="lens-holes"><rect x="-500" y="-60" width="1000" height="120" fill="#fff"/>${both(LENS_R, '#000')}</mask></defs>
    <rect x="-500" y="-60" width="1000" height="120" fill="#07080a" mask="url(#lens-holes)"/>
    <path d="M-3 0H-1M1 0H3M0 -3V-1M0 1V3" stroke="#fff" stroke-opacity="0.75" stroke-width="0.3" fill="none"/></svg>`;
  return el;
}

/** Binoculars held to the eyes of a character, looking along +z from the middle of its head. */
export function buildBinoculars(): THREE.Object3D {
  const g = new THREE.Group();
  const dark = new THREE.MeshLambertMaterial({ color: 0x24262b });
  const glass = new THREE.MeshBasicMaterial({ color: 0xbfe4ff });
  for (const x of [-0.1, 0.1]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.07, 0.26, 12), dark);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(x, 0, 0.42);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), glass);
    lens.position.set(x, 0, 0.552);
    g.add(tube, lens);
  }
  return g;
}

const FLARE_COLOR = 0xff3524;
/** It climbs to this height, this fast (seconds). */
const FLARE_HEIGHT = 26;
const FLARE_RISE = 1.2;

interface FlareView {
  root: THREE.Group;
  star: THREE.Mesh;
  beam: THREE.Mesh;
}

export class LookoutViews {
  private readonly flares = new Map<number, FlareView>();
  private readonly glints: THREE.Sprite[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly near: (p: Vec2) => Vec2,
  ) {}

  /** Everything is seen through any haze: that is what it is for. */
  update(sim: Sim, me: Player, time: number) {
    for (const f of sim.flares) {
      let fv = this.flares.get(f.id);
      if (!fv) this.flares.set(f.id, (fv = this.makeFlare()));
      const at = this.near(f.pos);
      const age = sim.time - f.at;
      const up = Math.min(1, age / FLARE_RISE);
      const fade = Math.max(0, Math.min(1, (f.until - sim.time) / 3));
      fv.root.position.set(at.x, sim.world.groundAt(f.pos), at.z);
      fv.star.position.y = FLARE_HEIGHT * (1 - (1 - up) ** 2);
      fv.star.scale.setScalar((1 + 0.18 * Math.sin(time * 17)) * Math.max(0.2, fade));
      fv.beam.scale.y = Math.max(0.01, fv.star.position.y);
      // (Right next to it the beam would fill the screen.)
      const far = Math.max(0.12, Math.min(1, (dist(me.pos, f.pos) - 6) / 24));
      (fv.beam.material as THREE.MeshBasicMaterial).opacity = (0.4 + 0.08 * Math.sin(time * 11)) * fade * far;
    }
    for (const [id, fv] of this.flares) {
      if (sim.flares.some((f) => f.id === id)) continue;
      this.scene.remove(fv.root);
      fv.root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.flares.delete(id);
    }
    const watching = me.ghost ? [] : sim.players.filter((p) => p !== me && p.ride?.spying && sim.spies(p, me.pos) && dist(p.pos, me.pos) > 4);
    while (this.glints.length < watching.length) this.glints.push(this.makeGlint());
    this.glints.forEach((g, i) => {
      const p = watching[i];
      g.visible = !!p;
      if (!p) return;
      const at = this.near(p.pos);
      // Just in front of the lenses, or the head would hide it.
      const d = dist(p.pos, me.pos);
      g.position.set(at.x + (wrapDX(me.pos.x - p.pos.x) / d) * 1.2, sim.footing(p) + 1.5, at.z + (wrapDZ(me.pos.z - p.pos.z) / d) * 1.2);
      // About as big on the screen from any distance.
      g.scale.setScalar(d * (0.06 + 0.04 * Math.abs(Math.sin(time * 5))) + 0.4);
    });
  }

  private makeFlare(): FlareView {
    const light = (opacity: number) => new THREE.MeshBasicMaterial({ color: FLARE_COLOR, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const star = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), light(1));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 1, 10, 1, true).translate(0, 0.5, 0), light(0.4));
    const root = new THREE.Group();
    root.add(star, beam);
    this.scene.add(root);
    return { root, star, beam };
  }

  private makeGlint(): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const glow = x.createRadialGradient(32, 32, 0, 32, 32, 18);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.35, '#ffffff');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    x.fillStyle = glow;
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = 'rgba(255, 255, 255, 0.95)';
    for (const turn of [0, Math.PI / 2]) {
      x.save();
      x.translate(32, 32);
      x.rotate(turn);
      x.beginPath();
      x.moveTo(-31, 0);
      x.quadraticCurveTo(0, -7, 31, 0);
      x.quadraticCurveTo(0, 7, -31, 0);
      x.fill();
      x.restore();
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
    this.scene.add(s);
    return s;
  }
}
