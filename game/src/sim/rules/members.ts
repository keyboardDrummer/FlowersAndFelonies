/**
 * Members of a saved world who are not there. Someone who leaves any other game is gone, and what they built falls apart. A member of a
 * saved world is only set aside: the host keeps them as they were, their buildings stay up, the upkeep comes out of their coins, what
 * their shops earn goes to them, and they come back as the same player. (Who is a member is up to the host: see Host.members in net.ts.)
 */
import { PLAYER_RADIUS } from '../constants';
import { Rng, Vec2, within } from '../math';
import { shackBody } from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { WALL_HALF } from '../walls';
import type { Player } from './types';

export interface Absent {
  id: number;
  name: string;
}

/** Nobody can hurt someone who just came back for this long (seconds), as they cannot see where they are yet. */
export const BACK_SAFE_SECONDS = 3;

/** What someone was in the middle of when they left: that is over. All else about them stays. */
const OVER = [
  'action',
  'combo',
  'cover',
  'crown',
  'devilSense',
  'duel',
  'duelSeek',
  'emote',
  'exhausted',
  'friendSense',
  'glide',
  'hideWidth',
  'input',
  'jumpTouched',
  'jumpVy',
  'jumpY',
  'kite',
  'markSense',
  'pickProgress',
  'pickTarget',
  'quest',
  'readyAt',
  'revengeOn',
  'ride',
  'ritual',
  'robbed',
  'seek',
  'sense',
  'sneaking',
  'spotted',
  'sprinting',
  'steal',
  'stillFor',
  'stunnedUntil',
  'unwelcome',
  'vel',
  'watching',
] as const satisfies readonly (keyof Player)[];

export class MemberRules extends OnSim {
  static readonly lists = {
    absent: 'shared',
  } as const;

  /** The members who are not there, as everyone knows them. */
  absent: Absent[] = [];
  /** The same members in full, by id, and when they left. Only the host has this. */
  membersAway = new Map<number, { player: Player; leftAt: number }>();

  /** A member leaves for now. What they were doing with others ends as for anyone who leaves. */
  goAway(this: Sim, id: number, announce = true) {
    const p = this.player(id);
    if (!p) return;
    this.settle(p);
    if (p.bones) this.unbone(p);
    const { input, ...fresh } = this.newPlayer(p.id, { name: p.name, color: p.color, skills: p.skills });
    for (const k of OVER) Object.assign(p, { [k]: k === 'input' ? input : fresh[k] });
    this.players.splice(this.players.indexOf(p), 1);
    this.putAway(p, this.time);
    if (announce) this.log('leave', `${p.name} left`, 'info', []);
  }

  putAway(this: Sim, player: Player, leftAt: number) {
    this.membersAway.set(player.id, { player, leftAt });
    this.absent = [...this.absent.filter((a) => a.id !== player.id), { id: player.id, name: player.name }];
  }

  /** A member is back: who they were, with what they had, where they left. */
  comeBack(this: Sim, id: number): Player | undefined {
    const m = this.membersAway.get(id);
    if (!m) return undefined;
    const { player: p, leftAt } = m;
    this.membersAway.delete(id);
    this.absent = this.absent.filter((a) => a.id !== id);
    // Weapons and boots did not wear out in the meantime.
    const gone = this.time - leftAt;
    if (p.carriedUntil) p.carriedUntil += gone;
    if (p.bootsUntil) p.bootsUntil += gone;
    p.pos = this.openGround(p.pos);
    this.near.players.moved();
    p.safeUntil = this.time + BACK_SAFE_SECONDS;
    this.players.push(p);
    // (Their guild may be no more.)
    this.tendGuilds();
    return p;
  }

  /** Whose pocket something of this player comes out of or goes into, also while they are away. Undefined: they left for good. (Only the host knows.) */
  account(this: Sim, id: number): Player | undefined {
    return this.player(id) ?? this.membersAway.get(id)?.player;
  }

  /** Whether this player is in the game, or will be back. */
  belongs(this: Sim, id: number): boolean {
    return !!this.player(id) || this.absent.some((a) => a.id === id);
  }

  /** The closest spot where someone can stand: this one, if nothing is in the way. */
  openGround(this: Sim, at: Vec2): Vec2 {
    const pos = this.landing(at);
    const built = this.shacks.some((s) => within(shackBody(s).pos, pos, shackBody(s).radius + PLAYER_RADIUS));
    if (!built && !this.wallNear(pos, PLAYER_RADIUS + WALL_HALF) && !this.world.blocked(pos) && !this.world.obstaclesNear(pos, PLAYER_RADIUS).length) return pos;
    return this.world.findLand(new Rng(Math.floor(this.time * 60) + this.players.length), pos, 2, 80);
  }
}
