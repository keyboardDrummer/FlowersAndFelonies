/** Golf: the tees and flags, the balls with their trails, the club and how it is swung, and the dots that show where you aim. */
import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { golfSigns } from '../golfing';
import { dist, Vec2 } from '../sim/math';
import {
  GOLF_BALL_RADIUS,
  GOLF_POLE_HEIGHT,
  GOLF_PUTT_LOFT,
  GolfBall,
  GolfShot,
  Player,
  Sim,
  tryShot,
} from '../sim/sim';

/** The colour of golf, on the map and on the screen, and that of the light on the flag. */
export const GOLF_COLOR = 0x9be34b;
const FLAG_COLOR = 0xff4f6d;

const lambert = (color: number, glow = 0) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow });
const basic = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });

// ---- the club ------------------------------------------------------------------

const shaftGeo = new THREE.CylinderGeometry(0.018, 0.014, 0.66, 6);
const gripGeo = new THREE.CylinderGeometry(0.028, 0.024, 0.2, 6);
const headGeo = new THREE.BoxGeometry(0.09, 0.09, 0.2);

/** A club in the right hand: it hangs from the hand along the arm, and reaches the ground. */
function buildClub(): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(shaftGeo, lambert(0xd5dbe3));
  shaft.position.y = -0.6;
  const grip = new THREE.Mesh(gripGeo, lambert(0x2b2b33));
  grip.position.y = -0.3;
  const head = new THREE.Mesh(headGeo, lambert(0x8f5a2c));
  head.position.set(0, -0.93, 0.05);
  for (const m of [shaft, grip, head]) m.castShadow = true;
  g.add(shaft, grip, head);
  return g;
}

interface Limbs {
  body: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
}

/** Where the arms hang with the club at the ball, how far they go back at full power, and where the swing ends. */
const ADDRESS = -0.45;
const BACK = 2.1;
const THROUGH = -2.7;

/** The swing: back with the power, and through in a flash once the ball is hit. */
function poseSwing({ body, armL, armR }: Limbs, power: number, since: number | null) {
  let x = ADDRESS + (BACK - ADDRESS) * power;
  let turn = -0.75 * power;
  if (since !== null) {
    const k = Math.min(1, since / 0.13);
    const ease = 1 - (1 - k) * (1 - k);
    x += (ADDRESS + (THROUGH - ADDRESS) * (0.35 + 0.65 * power) - x) * ease;
    turn += (0.7 * power - turn) * ease;
  } else if (power > 0.97) x += Math.sin(performance.now() / 18) * 0.03;
  armR.rotation.x = armL.rotation.x = x;
  armR.rotation.z = -0.35;
  armL.rotation.z = -0.55;
  body.rotation.y = turn;
  body.rotation.x = 0.16;
}

// ---- the tee and the flag --------------------------------------------------------

/** The post at the tee is this much bigger, to stand out. */
const TEE_SIZE = 1.4;

function buildFlag(): { root: THREE.Group; cloth: THREE.Mesh; light: THREE.Mesh } {
  const root = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, GOLF_POLE_HEIGHT, 8), lambert(0xffffff, 0.25));
  pole.position.y = GOLF_POLE_HEIGHT / 2;
  pole.castShadow = true;
  const shape = new THREE.PlaneGeometry(2.6, 1.6, 8, 1).translate(1.3, 0, 0);
  const cloth = new THREE.Mesh(shape, new THREE.MeshLambertMaterial({ color: FLAG_COLOR, emissive: FLAG_COLOR, emissiveIntensity: 0.5, side: THREE.DoubleSide }));
  cloth.position.y = GOLF_POLE_HEIGHT - 0.85;
  // Tall and thin, through any haze: to be seen from the tee, over the trees.
  const light = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 70, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: FLAG_COLOR, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  light.position.y = 35 + GOLF_POLE_HEIGHT;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2), basic(0x10180c));
  hole.position.y = 0.05;
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 28).rotateX(-Math.PI / 2), basic(0xffffff));
  rim.position.y = 0.055;
  root.add(pole, cloth, light, hole, rim);
  return { root, cloth, light };
}

/** A post with a big ball on it in a ring on the ground, and a green light: as tall as the flag's, and wider. */
function buildTee(): { root: THREE.Group; sign: THREE.Group; ball: THREE.Mesh; light: THREE.Mesh } {
  const root = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 8), lambert(0x8a5a30));
  post.position.y = 0.75;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.08, 0.25, 12), lambert(0xe9e2cf));
  cup.position.y = 1.55;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 12), lambert(0xffffff, 0.3));
  post.castShadow = ball.castShadow = true;
  const sign = new THREE.Group();
  sign.add(post, cup, ball);
  sign.scale.setScalar(TEE_SIZE);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.85, 40).rotateX(-Math.PI / 2), basic(GOLF_COLOR, 0.85));
  ring.position.y = 0.08;
  const light = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 70, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: GOLF_COLOR, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  light.position.y = 35 + 2.4 * TEE_SIZE;
  root.add(sign, ring, light);
  return { root, sign, ball, light };
}

function wave(cloth: THREE.Mesh, time: number) {
  const at = cloth.geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(time * 5 - at.getX(i) * 2.2) * 0.1 * at.getX(i));
  at.needsUpdate = true;
}

// ---- the balls -------------------------------------------------------------------

const ballGeo = new THREE.SphereGeometry(GOLF_BALL_RADIUS, 14, 10);
const stripeGeo = new THREE.TorusGeometry(GOLF_BALL_RADIUS * 0.97, 0.022, 6, 18);
const whiteMat = lambert(0xffffff, 0.35);
const shadowGeo = new THREE.CircleGeometry(GOLF_BALL_RADIUS * 1.1, 16).rotateX(-Math.PI / 2);
const TRAIL = 22;
/** The signs over the tee and the flag show from this close (meters). */
const SIGN_SEEN = 40;

interface BallView {
  root: THREE.Group;
  shadow: THREE.Mesh;
  /** A little arrow that hops over your own ball. */
  marker: THREE.Mesh;
  trail: THREE.Mesh;
  been: THREE.Vector3[];
  seenAt: number;
}

export class GolfViews {
  private readonly clubs = new Map<number, THREE.Group>();
  private readonly balls = new Map<number, BallView>();
  private readonly flags = new Map<number, ReturnType<typeof buildFlag>>();
  private readonly tees = new Map<number, ReturnType<typeof buildTee>>();
  private readonly signs = new Map<string, CSS2DObject>();
  private readonly dots: THREE.InstancedMesh;
  private readonly landing: THREE.Mesh;

  constructor(private readonly scene: THREE.Scene) {
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false }), 40);
    this.dots.frustumCulled = false;
    this.landing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    this.dots.visible = this.landing.visible = false;
    scene.add(this.dots, this.landing);
  }

  /** The club and the swing of a player, over how they stood. True if they hold a club: then nothing else shows in their hands. */
  pose(sim: Sim, p: Player, limbs: Limbs): boolean {
    const a = p.action?.kind === 'golf' ? p.action : null;
    const holds = !!a || (!p.action && !!sim.hittableBall(p));
    let club = this.clubs.get(p.id);
    if (!holds) {
      if (club) club.visible = false;
      return false;
    }
    if (!club) {
      this.clubs.set(p.id, (club = buildClub()));
      limbs.armR.add(club);
    }
    club.visible = true;
    if (a) poseSwing(limbs, a.power ?? 0, a.step ? sim.time - a.start : null);
    else if (Math.hypot(p.vel.x, p.vel.z) < 0.5) poseSwing(limbs, 0, null);
    return true;
  }

  forget(player: number) {
    this.clubs.delete(player);
  }

  private ballView(b: GolfBall, color: number, own: boolean): BallView {
    const root = new THREE.Group();
    const ball = new THREE.Mesh(ballGeo, whiteMat);
    ball.castShadow = true;
    root.add(ball, new THREE.Mesh(stripeGeo, lambert(color, 0.5)));
    const shadow = new THREE.Mesh(shadowGeo, basic(0x000000, 0.35));
    const marker = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color, fog: false }));
    marker.visible = own;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 4), 4));
    geo.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
    const trail = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    trail.frustumCulled = false;
    this.scene.add(root, shadow, marker, trail);
    const bv = { root, shadow, marker, trail, been: [], seenAt: 0 };
    this.balls.set(b.id, bv);
    return bv;
  }

  /** A streak behind a ball, facing the camera, in the owner's colour: widest and brightest at the ball. */
  private drawTrail(bv: BallView, at: THREE.Vector3, speed: number, color: number, camera: THREE.Camera) {
    if (bv.been[0] && bv.been[0].distanceTo(at) > 8) bv.been = [];
    bv.been.unshift(at.clone());
    bv.been.length = Math.min(bv.been.length, TRAIL);
    const bright = Math.min(1, Math.max(0, (speed - 3) / 9));
    bv.trail.visible = bright > 0 && bv.been.length > 2;
    if (!bv.trail.visible) return;
    const pos = bv.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = bv.trail.geometry.getAttribute('color') as THREE.BufferAttribute;
    const c = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45);
    const last = bv.been.length - 1;
    for (let i = 0; i < TRAIL; i++) {
      const p = bv.been[Math.min(i, last)];
      const along = bv.been[Math.max(0, Math.min(i, last) - 1)].clone().sub(bv.been[Math.min(i + 1, last)]);
      const side = along.cross(camera.position.clone().sub(p)).normalize().multiplyScalar(GOLF_BALL_RADIUS * (1 - i / TRAIL));
      pos.setXYZ(2 * i, p.x + side.x, p.y + side.y, p.z + side.z);
      pos.setXYZ(2 * i + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      const a = i >= last ? 0 : 0.75 * bright * (1 - i / TRAIL);
      col.setXYZW(2 * i, c.r, c.g, c.b, a);
      col.setXYZW(2 * i + 1, c.r, c.g, c.b, a);
    }
    pos.needsUpdate = col.needsUpdate = true;
  }

  update(sim: Sim, me: Player, shot: GolfShot | null, near: (p: Vec2) => Vec2, camera: THREE.Camera, time: number) {
    const w = sim.world;
    for (const b of sim.golfBalls) {
      const owner = sim.player(b.owner);
      const color = owner?.color ?? 0xffffff;
      const bv = this.balls.get(b.id) ?? this.ballView(b, color, b.owner === me.id);
      const at = near(b.pos);
      const speed = Math.hypot(b.vel.x, b.vel.z);
      const far = dist(b.pos, me.pos);
      const shown = b.state === 'still' || b.state === 'moving';
      bv.root.visible = bv.shadow.visible = shown;
      // From further away it is drawn a little bigger, or nobody would see where it went.
      const size = 1 + Math.min(2.2, Math.max(0, far - 8) / 22);
      bv.root.position.set(at.x, b.y + GOLF_BALL_RADIUS * size, at.z);
      bv.root.scale.setScalar(size);
      if (speed > 0.1) {
        const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(b.vel.z, 0, -b.vel.x).normalize(), Math.min(0.5, speed * 0.05));
        bv.root.quaternion.premultiply(roll);
      }
      const ground = w.groundAt(b.pos);
      bv.shadow.position.set(at.x, ground + 0.04, at.z);
      bv.shadow.scale.setScalar(size * (1 + Math.min(2, (b.y - ground) * 0.12)));
      bv.marker.visible = b.owner === me.id && shown && far > 3;
      const m = 1 + far * 0.035;
      bv.marker.position.set(at.x, b.y + 0.9 * m + Math.abs(Math.sin(time * 4)) * 0.25 * m, at.z);
      bv.marker.rotation.y = time * 2;
      bv.marker.scale.setScalar(m);
      if (shown) this.drawTrail(bv, bv.root.position, Math.hypot(speed, b.vy), color, camera);
      else {
        bv.trail.visible = false;
        bv.been = [];
      }
      bv.seenAt = time;
    }
    for (const [id, bv] of this.balls) {
      if (bv.seenAt === time) continue;
      this.scene.remove(bv.root, bv.shadow, bv.marker, bv.trail);
      bv.trail.geometry.dispose();
      this.balls.delete(id);
    }
    this.drawAim(sim, me, shot, near);
  }

  /** While you swing back: dots along the way the ball will fly with the power so far, up to where it first comes down. */
  private drawAim(sim: Sim, me: Player, shot: GolfShot | null, near: (p: Vec2) => Vec2) {
    const ball = shot && sim.hittableBall(me);
    this.dots.visible = this.landing.visible = !!ball;
    if (!ball) return;
    const putt = shot.loft < GOLF_PUTT_LOFT;
    let { path } = tryShot(sim.world, ball.pos, shot, null, { flightOnly: true });
    // A putt only shows its direction: how far it rolls is for you to judge.
    if (putt) path = path.filter((p) => dist(p.pos, ball.pos) < 2.5);
    const m = new THREE.Matrix4();
    const n = this.dots.count;
    for (let i = 0; i < n; i++) {
      const p = path[Math.round(((i + 1) / n) * (path.length - 1))];
      const at = near(p.pos);
      const s = 0.7 + dist(p.pos, me.pos) * 0.045;
      m.makeScale(s, s, s).setPosition(at.x, p.y + GOLF_BALL_RADIUS, at.z);
      this.dots.setMatrixAt(i, m);
    }
    this.dots.instanceMatrix.needsUpdate = true;
    const end = path[path.length - 1];
    const at = near(end.pos);
    this.landing.visible = !putt;
    this.landing.position.set(at.x, sim.world.surfaceAt(end.pos) + 0.12, at.z);
    this.landing.scale.setScalar(1 + dist(end.pos, me.pos) * 0.03);
  }

  /** What moves, and so is not drawn in the blind spot behind you: other players' balls. (You always know where your own is.) */
  movers(me: Player, sim: Sim): THREE.Object3D[] {
    return sim.golfBalls.filter((b) => b.owner !== me.id).flatMap((b) => {
      const bv = this.balls.get(b.id);
      return bv ? [bv.root, bv.shadow, bv.trail] : [];
    });
  }

  /** A sign over a tee or a flag, once you are close enough to wonder which one it is. */
  private sign(key: string, over: THREE.Object3D, height: number, html: string, far: number) {
    let s = this.signs.get(key);
    if (!s) {
      const el = document.createElement('div');
      el.className = `golf-sign ${key.startsWith('tee') ? 'start' : 'finish'}`;
      this.signs.set(key, (s = new CSS2DObject(el)));
      s.position.y = height;
      over.add(s);
    }
    s.visible = far < SIGN_SEEN;
    if (s.visible && s.element.innerHTML !== html) s.element.innerHTML = html;
  }

  /** The tees and flags. (Ghosts do not play, but they do see them.) */
  drawCourses(sim: Sim, me: Player, near: (p: Vec2) => Vec2, camera: THREE.Camera, time: number) {
    const y = (p: Vec2) => sim.world.groundAt(p);
    const playing = sim.golfBallOf(me)?.course;
    this.drawFlags(sim.golfCourses.map((c) => ({ id: c.id, at: near(c.flag), y: y(c.flag), bright: playing === c.id })), camera, time);
    for (const c of sim.golfCourses) {
      let t = this.tees.get(c.id);
      if (!t) {
        this.tees.set(c.id, (t = buildTee()));
        this.scene.add(t.root);
      }
      const at = near(c.tee);
      t.root.position.set(at.x, y(c.tee), at.z);
      const d = Math.hypot(camera.position.x - at.x, camera.position.z - at.z);
      // The light at the tee shows where the next hole starts: only while you can still join. Then the flag's takes over.
      t.light.visible = !me.ghost && c.endsAt === null && playing !== c.id;
      t.light.scale.set(1 + d / 14, 1, 1 + d / 14);
      t.sign.rotation.y = Math.atan2(camera.position.x - at.x, camera.position.z - at.z);
      const signs = golfSigns(sim, me, c);
      this.sign(`tee${c.id}`, t.root, 2.9 * TEE_SIZE, signs.tee, dist(me.pos, c.tee));
      this.sign(`flag${c.id}`, this.flags.get(c.id)!.root, 3.2, signs.flag, dist(me.pos, c.flag));
      t.ball.position.y = 1.95 + Math.sin(time * 2) * 0.06;
    }
    for (const [id, t] of this.tees) {
      if (sim.golfCourses.some((c) => c.id === id)) continue;
      for (const key of [`tee${id}`, `flag${id}`]) {
        this.signs.get(key)?.element.remove();
        this.signs.delete(key);
      }
      this.scene.remove(t.root);
      this.tees.delete(id);
    }
  }

  /** The flags, one for each spot given. Their light is faint for who does not play there: it is not where you join. */
  private drawFlags(spots: { id: number; at: Vec2; y: number; bright: boolean }[], camera: THREE.Camera, time: number) {
    for (const s of spots) {
      let f = this.flags.get(s.id);
      if (!f) {
        this.flags.set(s.id, (f = buildFlag()));
        this.scene.add(f.root);
      }
      f.root.position.set(s.at.x, s.y, s.at.z);
      wave(f.cloth, time);
      (f.light.material as THREE.MeshBasicMaterial).opacity = (0.32 + 0.12 * Math.sin(time * 2)) * (s.bright ? 1 : 0.4);
      // Seen from further away the light is wider: it always shows.
      const d = Math.hypot(camera.position.x - s.at.x, camera.position.z - s.at.z);
      f.light.scale.set(1 + d / 14, 1, 1 + d / 14);
    }
    for (const [id, f] of this.flags) {
      if (spots.some((s) => s.id === id)) continue;
      this.scene.remove(f.root);
      this.flags.delete(id);
    }
  }
}
