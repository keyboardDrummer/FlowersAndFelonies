import { describe, expect, it } from 'vitest';
import {
  AIDirector,
  ARM_WISH,
  ARM_WISH_UNARMED,
  BOT_TYPES,
  BotType,
  botType,
  BUILD_RESERVE,
  CAUTION,
  DUEL_ANSWER,
  GANG_WISH,
  isTeamPlayer,
  lean,
  MUSHROOM_WISH,
  PREFERENCE,
  REVENGE_WISH,
  STUN_WISH,
  SURVIVAL_JOIN,
  weaponsLiked,
} from '../src/sim/ai';
import { AI_PLAYERS, botProfiles, fallbackPersonality } from '../src/sim/roster';
import { emptyInput, Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';

const wolf = BOT_TYPES['lone wolf'];
const pack = BOT_TYPES['pack hunter'];
const hermit = BOT_TYPES.hermit;
const socialite = BOT_TYPES.socialite;

describe('personalities', () => {
  it('a behaviour runs evenly from one end of an axis to the other', () => {
    const at = (aggression: number, teamwork: number, creativity = 0) => ({ aggression, teamwork, creativity });
    expect(lean(3, at(0.2, 0.9))).toBe(3);
    expect(lean({ solo: 1, team: 3 }, at(1, 0.25))).toBeCloseTo(1.5);
    expect(lean({ peaceful: 1, aggressive: 3 }, at(0.25, 1))).toBeCloseTo(1.5);
    const both = { peaceful: { solo: 0, team: 1 }, aggressive: { solo: 2, team: 5 } };
    expect([hermit, socialite, wolf, pack].map((p) => lean(both, p))).toEqual([0, 1, 2, 5]);
    expect(lean(both, at(0.5, 0.5))).toBeCloseTo(2);
    expect(lean({ plain: 0, creative: 40 }, at(1, 1, 0.25))).toBeCloseTo(10);
  });

  it('team players are the pack hunters and the socialites', () => {
    for (const b of botProfiles(100)) {
      const type = botType(b.personality);
      expect(isTeamPlayer(b.personality)).toBe(type === 'pack hunter' || type === 'socialite');
    }
  });

  it('the named bots have their types, and generated ones take turns', () => {
    expect(Object.fromEntries(AI_PLAYERS.map((b) => [b.name, botType(b.personality)]))).toEqual({
      Bram: 'pack hunter',
      Ilse: 'lone wolf',
      Joost: 'socialite',
      Noor: 'hermit',
      Fenna: 'socialite',
      Tijs: 'lone wolf',
    });
    const count = (n: number, from = 0) => {
      const c: Partial<Record<BotType, number>> = {};
      for (const b of botProfiles(n).slice(from)) c[botType(b.personality)] = (c[botType(b.personality)] ?? 0) + 1;
      return c;
    };
    expect(count(8)).toEqual({ 'lone wolf': 2, 'pack hunter': 2, hermit: 1, artist: 1, socialite: 2 });
    expect(count(86, 6)).toEqual({ 'lone wolf': 20, 'pack hunter': 20, hermit: 10, artist: 10, socialite: 20 });
    for (const b of botProfiles(100)) expect(b.blurb).toMatch(new RegExp(`^an? ${botType(b.personality)}`));
  });

  it('every bot sits near its corner, a little different from the others, and the same every time', () => {
    const all = botProfiles(100).map((b) => b.personality);
    for (const p of [...all, ...Array.from({ length: 40 }, (_, i) => fallbackPersonality(i))]) {
      const corner = BOT_TYPES[botType(p)];
      for (const axis of ['aggression', 'teamwork', 'creativity'] as const) {
        expect(Math.abs(p[axis] - corner[axis])).toBeLessThanOrEqual(0.15);
        expect(p[axis]).toBeGreaterThanOrEqual(0);
        expect(p[axis]).toBeLessThanOrEqual(1);
      }
    }
    expect(new Set(all.map((p) => `${p.aggression}/${p.teamwork}`)).size).toBeGreaterThan(50);
    expect(botProfiles(100).map((b) => b.personality)).toEqual(all);
    expect(fallbackPersonality(7)).toEqual(fallbackPersonality(7));
  });

  it('the aggressive fight and take, the peaceful hide', () => {
    for (const l of [DUEL_ANSWER, GANG_WISH, REVENGE_WISH, ARM_WISH, ARM_WISH_UNARMED, STUN_WISH, PREFERENCE.devil]) {
      expect(lean(l, wolf)).toBeGreaterThan(lean(l, hermit));
      expect(lean(l, pack)).toBeGreaterThan(lean(l, socialite));
      expect(lean(l, wolf)).toBeGreaterThan(lean(l, socialite));
    }
    expect(lean(CAUTION, hermit)).toBeGreaterThan(lean(CAUTION, wolf));
    expect(lean(CAUTION, socialite)).toBeGreaterThan(lean(CAUTION, pack));
  });

  it('team players join in, guard and build; soloists go their own way', () => {
    for (const l of [SURVIVAL_JOIN, GANG_WISH, PREFERENCE.ball, PREFERENCE.survival, PREFERENCE.angel]) {
      expect(lean(l, pack)).toBeGreaterThan(lean(l, wolf));
      expect(lean(l, socialite)).toBeGreaterThan(lean(l, hermit));
    }
    for (const l of [MUSHROOM_WISH, BUILD_RESERVE]) {
      expect(lean(l, wolf)).toBeGreaterThan(lean(l, pack));
      expect(lean(l, hermit)).toBeGreaterThan(lean(l, socialite));
    }
  });

  it('each type buys its own weapons, wherever near its corner it sits', () => {
    const liked: Record<BotType, string[]> = {
      'lone wolf': ['axe', 'crossbow', 'spear', 'swordShield'],
      'pack hunter': ['longbow', 'shield', 'swordShield'],
      hermit: ['longbow', 'shield'],
      artist: ['longbow', 'shield'],
      socialite: ['longbow', 'shield'],
    };
    for (const b of botProfiles(100)) expect(weaponsLiked(b.personality).map((x) => x.weapon).sort()).toEqual(liked[botType(b.personality)]);
  });

  it('in the same games, lone wolves turn devil more, and socialites prefer keep-up and play survivals more', () => {
    const DT = 1 / 20;
    const n = { wolf: { duels: 0, devil: 0, ball: 0, hunt: 0, survival: 0 }, socialite: { duels: 0, devil: 0, ball: 0, hunt: 0, survival: 0 } };
    // Many games, since survivals and devil quests are rare: fewer than one of each a game.
    for (let seed = 17; seed <= 32; seed++) {
      const sim = new Sim(new World(seed), seed + 1);
      const ai = new AIDirector(sim, seed + 2);
      const skills = { sight: 4, sixthSense: 4, running: 4 };
      for (let i = 0; i < 16; i++) ai.add(sim.addPlayer({ name: `B${i}`, color: 0, skills, pos: sim.findTotemSpot() }), i % 2 ? socialite : wolf);
      const had = new Map<number, { duel: boolean; quest?: string }>();
      for (let t = 0; t < 400; t += DT) {
        ai.update(DT);
        sim.step(DT);
        for (const { player: p, mode, personality } of ai.brains) {
          const c = personality === wolf ? n.wolf : n.socialite;
          const was = had.get(p.id);
          if (p.duel && !was?.duel) c.duels++;
          if (p.quest?.kind === 'devil' && was?.quest !== 'devil') c.devil++;
          if (p.quest?.kind === 'survival' && was?.quest !== 'survival') c.survival++;
          if (mode === 'ball') c.ball += DT;
          if (mode === 'hunt') c.hunt += DT;
          had.set(p.id, { duel: !!p.duel, quest: p.quest?.kind });
        }
      }
    }
    // Nobody asked for a duel: bots do not, since on average it pays nothing.
    expect(n.wolf.duels + n.socialite.duels).toBe(0);
    expect(n.wolf.devil).toBeGreaterThan(n.socialite.devil);
    // Against flowers, since socialites are away herding deer for a good part of the time.
    // (How much more varies a lot: a game of keep-up draws whoever is around.)
    expect(n.socialite.ball / n.socialite.hunt).toBeGreaterThan(n.wolf.ball / n.wolf.hunt);
    // (Joining one is rare, so this swings a lot: in the first 16 games lone wolves joined as many as socialites, or more.)
    expect(n.socialite.survival).toBeGreaterThan(n.wolf.survival);
  }, 240_000);
});

describe('picking up weapons', () => {
  it('a bot that picked one up with E can pick up another right after', () => {
    const sim = new Sim(new World(7), 5, { totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } });
    const ai = new AIDirector(sim, 11);
    const p = sim.addPlayer({ name: 'B', color: 0, skills: { sight: 4, sixthSense: 4, running: 4 } });
    ai.add(p, { ...BOT_TYPES['lone wolf'] });
    p.item = p.carried = 'shield';
    p.quest = { kind: 'devil', until: 100, count: 0 };
    // E is still down from picking up the shield.
    p.input = { ...emptyInput(), interact: true };
    (sim as unknown as { grabbing: Set<number> }).grabbing.add(p.id);
    sim.dropped.push({ id: 99, weapon: 'axe', pos: { ...p.pos }, until: 60, wearsOut: 0 });
    for (let t = 0; t < 1 && p.carried === 'shield'; t += 1 / 30) {
      ai.update(1 / 30);
      sim.step(1 / 30);
    }
    expect(p.carried).toBe('axe');
  });
});
