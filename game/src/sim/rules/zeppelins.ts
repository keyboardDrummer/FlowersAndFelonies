/** Flying zeppelins (the numbers are in ../zeppelin.ts). */
import { Ride, Seat } from '../bike';
import { PLAYER_RADIUS } from '../constants';
import {
  add,
  angleDiff,
  dist,
  fromHeading,
  heading,
  isPos,
  len,
  scale,
  sub,
  v,
  Vec2,
  wrap,
} from '../math';
import { extraRoom, SHACK_RADIUS } from '../shacks';
import { WALL_HALF } from '../walls';
import type { Sim } from '../sim';
import { Weapon } from '../weapons';
import {
  HULL_UP,
  insideZeppelin,
  onDeck,
  PLACES,
  Zeppelin,
  ZEPPELIN_ACCEL,
  ZEPPELIN_BOARD_SPEED,
  ZEPPELIN_BRAKE,
  ZEPPELIN_CLIMB_SPEED,
  ZEPPELIN_HEIGHT,
  ZEPPELIN_HP,
  ZEPPELIN_REACH,
  ZEPPELIN_SEATS,
  ZEPPELIN_SECONDS,
  ZEPPELIN_TOP,
  ZEPPELIN_TURN,
} from '../zeppelin';
import { Arrow } from './combat';
import { OnSim } from './onSim';
import type { Player } from './types';

export class ZeppelinRules extends OnSim {
  static readonly lists = {
    zeppelins: 'glided',
  } as const;

  static readonly mends = {
    zeppelins: (x: Partial<Zeppelin>, sim: Sim): Zeppelin | undefined =>
      isPos(x.pos)
        ? { owner: -1, ownerName: 'Someone', color: 0xffffff, y: sim.world.groundAt(x.pos) + ZEPPELIN_HEIGHT, heading: 0, speed: 0, hp: ZEPPELIN_HP, until: sim.time + ZEPPELIN_SECONDS, ...(x as Pick<Zeppelin, 'id' | 'pos'>) }
        : undefined,
  };

  /** The zeppelins in the air. Who is aboard is kept with the players (Player.ride). */
  readonly zeppelins: Zeppelin[] = [];

  zeppelin(this: Sim, id: number): Zeppelin | undefined {
    return this.zeppelins.find((z) => z.id === id);
  }

  /**
   * What a player is high up on, also while they climb down: a zeppelin, or a watchtower. (Climbing up, they still count as on
   * the ground.) Where that is, and the height of its deck.
   */
  aloft(this: Sim, p: Player): { pos: Vec2; y: number } | undefined {
    if (p.ride && p.ride.vehicle < 0 && p.ride.phase !== 'on') {
      const s = this.towerOf(p);
      return s && { pos: s.pos, y: this.towerDeck(s) };
    }
    return p.ride && p.ride.phase !== 'on' && this.zeppelins.length ? this.zeppelin(p.ride.vehicle) : undefined;
  }

  /** Height of what a player stands on: the ground, or the deck of a zeppelin or a watchtower. */
  footing(this: Sim, p: Player): number {
    return this.aloft(p)?.y ?? this.world.groundAt(p.pos);
  }

  /** Everyone with a place aboard, the pilot too, also while they are still climbing up. */
  crew(this: Sim, z: Zeppelin): Player[] {
    return this.players.filter((p) => p.ride?.vehicle === z.id);
  }

  /** The nearest zeppelin whose ladder a player can climb now, and the place they would get: the pilot's if there is none. */
  boardableZeppelin(this: Sim, p: Player): { zeppelin: Zeppelin; seat: Seat; place: number } | undefined {
    // A noble would be out of reach of nearly everyone up there, and be paid for it.
    if (p.ghost || p.ride || p.jumpY > 0 || p.quest?.kind === 'survival') return undefined;
    let best: { zeppelin: Zeppelin; seat: Seat; place: number } | undefined;
    let bestD = ZEPPELIN_REACH;
    for (const zeppelin of this.zeppelins) {
      const d = dist(p.pos, zeppelin.pos);
      if (d > bestD || zeppelin.speed > ZEPPELIN_BOARD_SPEED) continue;
      const crew = this.crew(zeppelin);
      if (crew.length >= ZEPPELIN_SEATS) continue;
      const pilot = crew.some((q) => q.ride!.seat === 'driver');
      const place = pilot ? [1, 2, 3].find((i) => !crew.some((q) => q.ride!.place === i))! : 0;
      best = { zeppelin, seat: pilot ? 'passenger' : 'driver', place };
      bestD = d;
    }
    return best;
  }

  /** Whether there is ground below to climb down to, not water. */
  canLeave(this: Sim, z: Zeppelin): boolean {
    return !this.world.blocked(z.pos);
  }

  addZeppelin(this: Sim, pos: Vec2, facing: number, owner: Player): Zeppelin {
    const z: Zeppelin = {
      id: this.nextVehicleId++, owner: owner.id, ownerName: owner.name, color: owner.color, pos: { ...pos }, y: this.world.groundAt(pos) + ZEPPELIN_HEIGHT,
      heading: facing, speed: 0, hp: ZEPPELIN_HP, until: this.time + ZEPPELIN_SECONDS,
    };
    this.zeppelins.push(z);
    return z;
  }

  /** The open ground closest to a spot (which may be water, or in a tree), to come down on. */
  landing(this: Sim, pos: Vec2): Vec2 {
    for (let r = 0; r < 40; r += 0.7)
      for (let i = 0; i < (r ? 12 : 1); i++) {
        const c = wrap(add(pos, scale(fromHeading((i / 12) * Math.PI * 2), r)));
        if (!this.world.blocked(c) && !this.world.obstaclesNear(c, PLAYER_RADIUS).length && !this.wallNear(c, PLAYER_RADIUS + WALL_HALF) && (r > 4 || !this.wallBetween(pos, c)) && !this.shacks.some((s) => dist(s.pos, c) < SHACK_RADIUS + extraRoom(s) + PLAYER_RADIUS)) return c;
      }
    return { ...pos };
  }

  /** Someone aboard, or on the ladder. Where they are is up to stepZeppelins once they are up. */
  stepAboard(this: Sim, p: Player, r: Ride, z: Zeppelin, move: Vec2, dt: number) {
    if (r.phase === 'on') {
      p.vel = v(0, 0);
      // It flew off, or they were pushed away.
      if (z.speed > ZEPPELIN_BOARD_SPEED || dist(p.pos, z.pos) > ZEPPELIN_REACH + 1) p.ride = null;
      else if (this.time < r.end) p.pos = wrap(add(p.pos, scale(sub(z.pos, p.pos), Math.min(1, dt * 4))));
      else {
        p.ride = { ...r, phase: 'riding' };
        const whose = z.owner === p.id ? 'their zeppelin' : `${z.ownerName}'s zeppelin`;
        this.log('zeppelin', r.seat === 'driver' ? `${p.name} took the wheel of ${whose}` : `${p.name} came aboard ${whose}`, 'info', [p.id], p.pos);
      }
      return;
    }
    if (r.seat === 'driver' && r.phase === 'riding') this.steerZeppelin(p, z, move, dt);
    if (r.phase === 'off' && this.time >= r.end) this.comeDown(p, z);
  }

  /** Puts someone aboard back on the ground below. */
  comeDown(this: Sim, p: Player, z: { pos: Vec2 }) {
    p.ride = null;
    p.action = null;
    p.vel = v(0, 0);
    p.pos = this.landing(z.pos);
    this.near.players.moved();
  }

  /** Turns and speeds up toward where the pilot wants to go, slowly. (stepZeppelins slows it down when nobody does this.) */
  steerZeppelin(this: Sim, p: Player, z: Zeppelin, move: Vec2, dt: number) {
    p.facing = z.heading;
    if (len(move) <= 0.05) return;
    const off = angleDiff(heading(move), z.heading);
    z.heading = angleDiff(z.heading + Math.max(-ZEPPELIN_TURN * dt, Math.min(ZEPPELIN_TURN * dt, off)), 0);
    p.facing = z.heading;
    // To somewhere behind it, it first turns around.
    const target = ZEPPELIN_TOP * len(move) * Math.max(0, Math.cos(off));
    if (z.speed < target) z.speed = Math.min(target, z.speed + (ZEPPELIN_ACCEL + ZEPPELIN_BRAKE) * dt);
  }

  /** After everyone moved: zeppelins drift on over the hills with everyone aboard, and old ones come down. */
  stepZeppelins(this: Sim, dt: number) {
    for (const z of [...this.zeppelins]) {
      if (this.time >= z.until) {
        this.downZeppelin(z, undefined);
        continue;
      }
      const crew = this.crew(z);
      // The pilot left or died: whoever has been aboard longest takes the wheel.
      if (!crew.some((p) => p.ride!.seat === 'driver')) {
        const next = crew.filter((p) => p.ride!.phase === 'riding').sort((a, b) => a.ride!.start - b.ride!.start)[0];
        if (next) {
          next.ride = { ...next.ride!, seat: 'driver', place: 0 };
          next.action = null;
          this.log('zeppelin', `${next.name} took the wheel of ${z.ownerName}'s zeppelin`, 'info', [next.id], z.pos);
        }
      }
      // It loses speed all the time, which the pilot makes up for.
      z.speed = Math.max(0, z.speed - ZEPPELIN_BRAKE * dt);
      const vel = scale(fromHeading(z.heading), z.speed);
      z.pos = wrap(add(z.pos, scale(vel, dt)));
      // It starts to rise before it gets to a hill.
      const ground = Math.max(this.world.groundAt(z.pos), this.world.groundAt(add(z.pos, scale(vel, 2))));
      const climb = ZEPPELIN_CLIMB_SPEED * dt;
      z.y += Math.max(-climb, Math.min(climb, ground + ZEPPELIN_HEIGHT - z.y));
      for (const p of crew) {
        if (p.ride!.phase === 'on') continue;
        p.pos = wrap(onDeck(z, PLACES[p.ride!.place ?? 0]));
        p.vel = { ...vel };
      }
    }
  }

  /** An arrow that hits a zeppelin harms it; a stone just bounces off. What is shot from aboard flies clear of it. */
  shotHitsZeppelin(this: Sim, a: Arrow): boolean {
    if (!this.zeppelins.length) return false;
    const by = this.player(a.owner);
    const z = this.zeppelins.find((x) => insideZeppelin(x, a.pos, a.y) && by?.ride?.vehicle !== x.id);
    if (!z) return false;
    if (!a.stone) this.hitZeppelin(z, 1, by, a.y, a.weapon ?? 'bow');
    return true;
  }

  /** Harms a zeppelin; with no one and no weapon it is lightning. At the last hit it comes down. */
  hitZeppelin(this: Sim, z: Zeppelin, hits: number, by: Player | undefined, y: number, weapon?: Weapon) {
    z.hp -= hits;
    const who = by?.name ?? (weapon ? 'Someone' : 'Lightning');
    const aboard = this.crew(z).map((p) => p.id);
    if (z.hp <= 0) this.downZeppelin(z, who, by);
    else this.log('zeppelinHit', `${who} hit ${z.ownerName}'s zeppelin`, 'bad', [by?.id ?? -1, z.owner, ...aboard], z.pos, y, weapon);
  }

  /** A zeppelin comes down: shot down by someone, or just old. Everyone aboard drops to the ground below, unharmed. */
  downZeppelin(this: Sim, z: Zeppelin, who: string | undefined, by?: Player) {
    const crew = this.crew(z);
    this.zeppelins.splice(this.zeppelins.indexOf(z), 1);
    for (const p of crew) {
      const up = p.ride!.phase !== 'on';
      this.comeDown(p, z);
      if (up) p.jumpY = Math.max(0.01, z.y - this.world.groundAt(p.pos));
    }
    this.log('zeppelinDown', who ? `${who} brought down ${z.ownerName}'s zeppelin` : `${z.ownerName}'s zeppelin came down`, 'bad', [by?.id ?? -1, z.owner, ...crew.map((p) => p.id)], z.pos, z.y + HULL_UP);
  }
}
