/**
 * Playtests: small, made-up situations to try one thing out, started from a tucked-away part of
 * the start menu. They run as a private game on this browser only.
 */
import { Rng, Vec2, add, dist, fromHeading, len, norm, scale, sub } from './sim/math';
import { Player, Sim, emptyInput } from './sim/sim';
import { botProfiles } from './sim/roster';
import { Skills } from './sim/skills';
import { AIDirector } from './sim/ai';

export interface Playtest {
  id: string;
  label: string;
  help: string;
}

export const PLAYTESTS: Playtest[] = [
  {
    id: 'crouch',
    label: 'Crouching',
    help: 'A small patch with bushes and trees, where the bots sneak: creeping about, lying still, hiding in bushes. Now and then one stands up for a few seconds.',
  },
  {
    id: 'heist',
    label: 'Heist',
    help: 'You stand at a treasure chest with seven AI players around who only play heists: grab loot, hide it, and rob each other.',
  },
];

export interface PlaytestOptions {
  humanName: string;
  humanSkills: Skills;
  humanTag: string | null;
}

/** A running playtest: the human player, and what drives the bots each step. */
export interface PlaytestRun {
  me: Player;
  step(dt: number): void;
}

export function startPlaytest(id: string, sim: Sim, opts: PlaytestOptions): PlaytestRun {
  switch (id) {
    case 'heist':
      return heistTest(sim, opts);
    case 'crouch':
    default:
      return crouchTest(sim, opts);
  }
}

// ---- heist ----------------------------------------------------------------------

const HEIST_BOTS = 7;

function heistTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng((Math.random() * 1e9) | 0);
  const ai = new AIDirector(sim, (Math.random() * 1e9) | 0);
  // (A map without room for a heist: then around the start.)
  const { center, radius } = sim.heists[0]?.arena ?? { center: w.spawnPoint, radius: 26 };
  const me = sim.addPlayer({
    name: opts.humanName,
    color: 0xffc83d,
    skills: opts.humanSkills,
    isHuman: true,
    pos: w.findLand(rng, center, 2, 4),
    tag: opts.humanTag ?? undefined,
  });
  for (const b of botProfiles(HEIST_BOTS)) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, center, radius * 0.6, radius) });
    ai.add(p, b.personality).only = 'heist';
  }
  return { me, step: (dt) => ai.update(dt) };
}

// ---- crouching ------------------------------------------------------------------

/** How big the patch is, and how many bots sneak around in it. */
const CROUCH_RADIUS = 18;
const CROUCH_BOTS = 12;
/** Each bot sneaks for a while, then walks upright (in plain sight) for a bit, and so on. */
const SNEAK_MIN = 6;
const SNEAK_MAX = 14;
const UPRIGHT_MIN = 3;
const UPRIGHT_MAX = 6;

interface Sneaker {
  p: Player;
  /** Where it creeps to, or null while it keeps still. */
  target: Vec2 | null;
  /** Until when it keeps still, or gives up on reaching the target. */
  until: number;
  /** Where it was a moment ago, to notice being stuck. */
  checkPos: Vec2;
  checkAt: number;
  /** Now and then a bot stands up and walks normally for a bit, in plain sight, until this time. */
  upright: boolean;
  switchAt: number;
}

function crouchTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng((Math.random() * 1e9) | 0);
  const center = coverPatch(sim);
  const me = sim.addPlayer({
    name: opts.humanName,
    color: 0xffc83d,
    skills: opts.humanSkills,
    isHuman: true,
    pos: w.findLand(rng, center, 0, 2),
    tag: opts.humanTag ?? undefined,
  });
  const bushes = w.bushesNear(center, CROUCH_RADIUS).filter((b) => dist(b.pos, center) < CROUCH_RADIUS && !w.blocked(b.pos));
  const spot = (): Vec2 =>
    bushes.length && rng.next() < 0.4 ? { ...bushes[Math.floor(rng.next() * bushes.length)].pos } : w.findLand(rng, center, 0, CROUCH_RADIUS);
  const sneakers: Sneaker[] = botProfiles(CROUCH_BOTS).map((b) => {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, center, 5, CROUCH_RADIUS) });
    p.facing = rng.range(0, Math.PI * 2);
    const upright = rng.next() < 0.3;
    return {
      p,
      target: null,
      until: sim.time + rng.range(0, 4),
      checkPos: { ...p.pos },
      checkAt: sim.time,
      upright,
      switchAt: sim.time + (upright ? rng.range(UPRIGHT_MIN, UPRIGHT_MAX) : rng.range(0, SNEAK_MAX)),
    };
  });

  return {
    me,
    step() {
      const t = sim.time;
      for (const s of sneakers) {
        const p = s.p;
        if (t >= s.switchAt) {
          s.upright = !s.upright;
          s.switchAt = t + (s.upright ? rng.range(UPRIGHT_MIN, UPRIGHT_MAX) : rng.range(SNEAK_MIN, SNEAK_MAX));
        }
        // Standing up, it is seen by everyone; whoever is looking at it when it crouches again keeps it in sight.
        const input = { ...emptyInput(), sneak: !s.upright };
        p.input = input;
        if (p.ghost) continue;
        if (!s.target) {
          // Keeping still (lying flat after a moment), looking one way.
          if (t < s.until) continue;
          s.target = spot();
          s.until = t + 20;
          s.checkPos = { ...p.pos };
          s.checkAt = t;
        }
        const to = sub(s.target, p.pos);
        // Stuck against a tree or the water for a while: pick somewhere else.
        if (t - s.checkAt > 2) {
          const stuck = dist(p.pos, s.checkPos) < 0.4;
          s.checkPos = { ...p.pos };
          s.checkAt = t;
          if (stuck) s.target = spot();
        }
        // Too far out (the map is open all around): head back in.
        if (dist(p.pos, center) > CROUCH_RADIUS + 3) s.target = w.findLand(rng, center, 0, CROUCH_RADIUS * 0.5);
        if (len(to) < 0.4 || t > s.until) {
          s.target = null;
          s.until = t + rng.range(2, 8);
          p.facing = rng.range(0, Math.PI * 2);
          continue;
        }
        input.move = norm(to);
      }
    },
  };
}

/** The middle of a patch of land with plenty of bushes and trees to hide by. */
function coverPatch(sim: Sim): Vec2 {
  const w = sim.world;
  let best = w.spawnPoint;
  let bestScore = -1;
  for (const b of w.bushes) {
    if (w.blocked(b.pos)) continue;
    const score = w.bushesNear(b.pos, CROUCH_RADIUS).length * 2 + w.treesNear(b.pos, CROUCH_RADIUS).length;
    if (score > bestScore) {
      bestScore = score;
      best = b.pos;
    }
  }
  // Stand a little off the bush itself.
  return add(best, scale(fromHeading(0), 3));
}
