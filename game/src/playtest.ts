import { BULL_SIZES, BULLS } from './sim/bull';
import { MONUMENT_MAX, monumentCost } from './sim/monuments';
/**
 * Playtests: small, made-up situations to try one thing out, started from a tucked-away part of
 * the start menu. They run as a private game on this browser only.
 */
import { CROWN_ROOM } from './sim/crown';
import { CRATES_WAIT } from './sim/crates';
import {
  add,
  along,
  dist,
  fromHeading,
  heading,
  len,
  norm,
  onMap,
  Rng,
  scale,
  sub,
  v,
  Vec2,
} from './sim/math';
import { SQUARE } from './sim/keepers';
import {
  BLOOM_RADIUS,
  bloomPos,
  emptyInput,
  PACK_SECONDS,
  Player,
  REVENGE_REWARD,
  Sim,
} from './sim/sim';
import { botProfiles } from './sim/roster';
import {
  BOT_MAP_FEE,
  HOVEL_GAP,
  isShop,
  SHACK_COST,
  SHACKS,
  SHOP_UPKEEP,
  SHOP_UPKEEP_EVERY,
  TELEPORTER_COST,
  TOWER_PLACES,
} from './sim/shacks';
import { Skills } from './sim/skills';
import { ringGaps, WALL_RING, wallMiddle } from './sim/walls';
import { HULL_UP, ZEPPELIN_PRICE } from './sim/zeppelin';
import { towerRide } from './sim/rules/lookouts';
import { AIDirector, BOT_TYPES, botType } from './sim/ai';
import { DECOR_COLORS, DECORATIONS } from './sim/decorations';
import { Weapon } from './sim/weapons';

export interface Playtest {
  id: string;
  label: string;
  help: string;
  /** The zone it is in (its id), if not the plain one. */
  zone?: string;
}

export const PLAYTESTS: Playtest[] = [
  {
    id: 'fight',
    label: 'Fighting',
    help: 'You have a crossbow, and devils come for you: one with a sword, one with a spear, one with a sword and shield. Watch your back: the first two sneak up on you. A smithy close by sells you a sword and shield of your own: left click swings, holding the right button raises the shield.',
  },
  {
    id: 'crouch',
    label: 'Crouching',
    help: 'A small patch with bushes and trees, where the bots sneak: creeping about, lying still, hiding in bushes. Now and then one stands up for a few seconds.',
  },
  {
    id: 'crown',
    label: 'Coin Magnet',
    help: 'A coin magnet lies some way ahead of you, and seven AI players with full pockets come for it from all around. You are the closest. Put it on (E) and sneak (C) around them to steal their coins, or catch whoever has it.',
  },
  {
    id: 'golf',
    label: 'Golf',
    help: 'You stand at a tee, and five AI players are on their way. Press E for a ball: 15 seconds later everyone tees off towards the red flag. At your ball, hold the attack button to swing back and let go to hit. Look up for a higher ball, down at the ball to putt. Play on to the next hole, which starts at the flag.',
  },
  {
    id: 'herding',
    label: 'Herding deer',
    help: 'A herd of deer close by, and four cooperative AI players who come to surround it. Take a side of the circle, close in with them, and shoot a cornered deer from close by. Or sneak up on one while the herd has its backs to you, and keep still when one looks your way. You and two of them have a bow: mind who stands behind the deer.',
  },
  {
    id: 'challenge',
    label: 'Challenge the gods',
    help: 'You stand at a challenge totem that you built, and five cooperative AI players play keep-up at the post close by. You have the coins for another (Z, then C). Press E: for five minutes a pillar of light stands over the totem, and keep-up, deer and cattle within 80 m are harder and pay double. Now the last two who touched a ball cannot touch it, so it takes three. Then try the herd of deer that is about: it takes four to corner one, and it sees you coming from behind.',
    zone: 'start',
  },
  {
    id: 'cattle',
    label: 'Cattle drive',
    help: 'You are the lookout on the watchtower of your guild\'s town, and the fourteen AI players about are in your guild. A herd of cattle comes past: look for its dust, take up the binoculars (E) and blow the horn at it (F or click). That calls the guild together. Climb down (X) and drive the herd to the stable outside the town with them: walk behind the cows, do not run. I puts up a piece of fence, which only cows mind. Every cow that comes home pays, shared by all who drove them. Then another herd comes.',
    zone: 'start',
  },
  {
    id: 'bulls',
    label: 'Bull chase',
    help: 'You are on a bike, with an AI player with a bow on the back, and four more pairs are ready. Bulls come past, one after the other: a small one, then a big one, then a giant. Ride beside the bull, a few meters off, and your archer shoots. Or get off (X) and take the back seat: you have a bow too, and then they ride. When enough arrows are in it at once it falls: get off and hold E at a piece of meat.',
    zone: 'start',
  },
  {
    id: 'crowded',
    label: 'Crowded bloom',
    help: 'You stand just outside a bloom where six aggressive AI players pick flowers: it is full. Walk in, and they tell you that it is too crowded. Stay, and the lone wolves shoot their slingshot at you. One of them carries an axe: it comes to kill you.',
  },
  {
    id: 'bike',
    label: 'Bike',
    help: 'A bike next to you (X gets on and off), and an archer who hops on the back when you stop near them and shoots at the others. A new bike comes when the old one falls apart.',
  },
  {
    id: 'monument',
    label: 'Monuments',
    help: 'Coins enough for the biggest monument (Z, then 8), and one of each material built by others, to read, donate to (E) or hack at with your axe.',
  },
  {
    id: 'guild',
    label: 'Guilds',
    help: 'You stand at the square of a town that a guild of AI players owns. Press E (or U, near someone in it) to see the guild and join it, or found your own. Then Enter talks to everyone in your guild. AI players do not answer; invite a friend for that.',
  },
  {
    id: 'reviver',
    label: 'Revival totems',
    help: 'You are a ghost between three revival totems that players built: your own (free for you), one for everyone, and one only for its owner. Press E at one to come back to life. Then press E at your own to choose who may use it and what it costs. Build more with Z, then R.',
  },
  {
    id: 'watchtower',
    label: 'Watchtower',
    help: 'Your village and the one across the field are at war, and you have a watchtower and a map table. Climb the tower (X), take up the binoculars (E) and look around with the mouse. Blow the horn (F or click) when you see devils coming: a flare rises where you look, and armed bots of your village may go there. Build another one with Z, then =.',
  },
  {
    id: 'crystal',
    label: 'Map table',
    help: 'Your own map table on one side and someone else\'s on the other. Press E at one: pay for a look at the map, or set the price of your own. Build more with Z, then -. Its owner gets the whole price. In debug mode (K), holding Tab shows a map of everything.',
  },
  {
    id: 'decor',
    label: 'Decorations',
    help: 'One of every decoration in front of you, coins for plenty of your own (Z, then 0), and three artists with full purses who decorate the land around you, each in their own style. Break what you like: one stone will do.',
  },
  {
    id: 'zeppelin',
    label: 'Zeppelin',
    help: 'Your own zeppelin overhead (X climbs the ladder), and a vehicle shop with the coins for another. Three friends with bows climb aboard after you and shoot at the crowd below, where two archers shoot back at the zeppelin.',
  },
  {
    id: 'shacks',
    label: 'Building and wrecking shacks',
    help: 'Plenty of coins to build shacks with (Z), one of each kind built by someone else to shop at or wreck, and a devil totem close by.',
  },
  {
    id: 'village',
    label: 'Villages and prices',
    help: 'You run a village of three shops; a rival has the same three across the field, a little cheaper. Twenty bots play around you and shop where price and walk suit them best. Open your shops (E) to change your prices, found a town in the middle (Z, 9), build what is missing (Z), and watch both villages on the whole map: build a map table (Z, -) and look at it.',
  },
  {
    id: 'trade',
    label: 'Trading crates',
    help: 'Two towns with crates of goods on their squares, a road between them, and bots around who trade and rob. Take a crate (E) from the square next to you and bring it to the other town: the line at the top says what it pays. Or get on the wagon there (X), load several (E) and drive. A bandit with an axe waits along the way. Your slingshot makes anyone with a crate drop it.',
  },
  {
    id: 'wolves',
    label: 'Wolf attack',
    help: 'Your town has a stable, and the wolves have heard. You have a sword, a slingshot (1) and coins for walls, and six AI players live here: some with a weapon. The first pack comes after half a minute, and then again and again. Stay together: one blow kills a wolf, but a wolf that gets hold of you kills you in a few seconds, unless a friend hits it. A sling stone is enough to make it let go. Or hold K to put a wall around the town: wolves cannot get through, nor through a gate.',
    // (Where AI players do not go for each other.)
    zone: 'start',
  },
  {
    id: 'walls',
    label: 'Town walls',
    help: 'Your town has walls and a gate, but for a gap in front of you. To close it, press Z, then O, point at the gap and hold F or the mouse button while you walk along it. Bots come in through the gate to shop. After a minute a devil with a sword comes for your shops: press E at your gate to close it to strangers, and it has to break the gate first.',
  },
  {
    id: 'hovels',
    label: 'Hovels and a raid',
    help: 'Your town has four shops around the market square and fifteen hovels, and room for more: press Z, then I, and build them within 19 m of the square. After half a minute four devils raid the town, and again a minute after each raid. Fight them with your neighbours, and see what is left. Open a shop (E) to see what the hovels do for it.',
  },
  {
    id: 'war',
    label: 'Packs of devils',
    help: 'You and ten bots belong to your village, ten others to the one across the field. A devil totem stands close to each. Wait at yours for others: when anyone presses E, all in the ring are a pack at once. Then raid the other village together. Killing without a pack pays nothing, and your victim may take revenge.',
  },
  {
    id: 'bones',
    zone: 'warzone',
    label: 'The bone curse',
    help: 'Frozen Hell, with twenty bots, some of them armed, and skeleton zero already on its way. Its touch costs you coins and makes you a skeleton too: then catch others to win that back. Your sword puts a skeleton down for a while. When the curse thaws you see who caught whom, and a new one starts soon after.',
  },
  {
    id: 'roads',
    label: 'Roads and teleporters',
    help: 'A bridge over the river, a road that starts near it, two linked teleporters, and plenty of coins. Build waypoints (Z, 6): the digits turn the road to each waypoint around on and off, turning one shapes the curve. Try to get a road over the bridge. Press E on a waypoint to pay for its upkeep; the ones there have some of their owner in them, but one runs out soon. Hold E on a teleporter to go to the other one, or build two of your own (Z, 7).',
  },
  {
    id: 'contracts',
    label: 'Contracts',
    help: 'A shop of your own, one of a bot that asks for protection, armed bots who take contracts that pay well, and a devil who comes back every minute. J makes and takes contracts: have your shop protected, protect the other one, or put a reward on someone.',
  },
  {
    id: 'law',
    label: 'The law',
    help: 'Two of the players around you broke the law: one twice, one once. Take the quest of the law totem next to you (E), see who is wanted on their name tag, and kill them for the fine. Who broke the law twice has to be killed twice. Steal from someone without a thief\'s quest (C, then hold E), and it is you who is wanted.',
  },
  {
    id: 'pickpocket',
    label: 'Pickpocketing',
    help: 'Bots with full pockets stroll about and stop now and then. Take the quest of the thief totem next to you (E), then sneak up behind one (C) and hold E. A cobbler close by sells quiet boots, to keep up with the ones that walk.',
  },
  {
    id: 'storm',
    label: 'Storm kites',
    help: 'A big storm comes for your village behind you, and a light one from the side. Close to a storm, press Y to fly your kite. The light one follows you alone. The big one takes four kites on one side: bots who like to help come and fly theirs with you. Walk on ahead of the storm, around the village. Watch for the glowing circles where lightning lands.',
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
  /** Which way to look at first (radians), if not at the nearest game. */
  look?: number;
  step(dt: number): void;
}

/** A seed for a playtest's own luck. It comes from the game's: the same game gives the same playtest. */
const seedFrom = (sim: Sim) => sim.rng.int(0, 1e9);

export function startPlaytest(id: string, sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const run = setUp(id, sim, opts);
  // Whoever has a shop here can pay its upkeep for an hour.
  for (const s of sim.shacks) {
    const owner = isShop(s.kind) ? sim.player(s.owner) : undefined;
    if (owner) owner.coins = Math.max(owner.coins, (SHOP_UPKEEP * 3600) / SHOP_UPKEEP_EVERY);
  }
  return run;
}

function setUp(id: string, sim: Sim, opts: PlaytestOptions): PlaytestRun {
  switch (id) {
    case 'fight':
      return fightTest(sim, opts);
    case 'crown':
      return crownTest(sim, opts);
    case 'golf':
      return golfTest(sim, opts);
    case 'herding':
      return herdingTest(sim, opts);
    case 'challenge':
      return challengeTest(sim, opts);
    case 'cattle':
      return cattleTest(sim, opts);
    case 'bulls':
      return bullTest(sim, opts);
    case 'crowded':
      return crowdedTest(sim, opts);
    case 'zeppelin':
      return zeppelinTest(sim, opts);
    case 'bike':
      return bikeTest(sim, opts);
    case 'monument':
      return monumentTest(sim, opts);
    case 'guild':
      return guildTest(sim, opts);
    case 'reviver':
      return reviverTest(sim, opts);
    case 'watchtower':
      return watchtowerTest(sim, opts);
    case 'crystal':
      return mapTableTest(sim, opts);
    case 'decor':
      return decorTest(sim, opts);
    case 'village':
      return villageTest(sim, opts);
    case 'trade':
      return tradeTest(sim, opts);
    case 'bones':
      return boneTest(sim, opts);
    case 'hovels':
      return hovelTest(sim, opts);
    case 'war':
      return warTest(sim, opts);
    case 'shacks':
      return shackTest(sim, opts);
    case 'roads':
      return roadTest(sim, opts);
    case 'wolves':
      return wolfTest(sim, opts);
    case 'walls':
      return wallTest(sim, opts);
    case 'contracts':
      return offersTest(sim, opts);
    case 'law':
      return lawTest(sim, opts);
    case 'pickpocket':
      return pickpocketTest(sim, opts);
    case 'storm':
      return stormTest(sim, opts);
    case 'crouch':
    default:
      return crouchTest(sim, opts);
  }
}

// ---- fighting --------------------------------------------------------------------

/** Someone killed in the fighting playtest is back after this long (seconds). */
const FIGHT_BACK = 5;

/** You with a crossbow, and three devils with blades who are after you alone. Everyone comes back to life by themselves. */
function fightTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.carried = me.item = 'crossbow';
  const arms: Weapon[] = ['sword', 'spear', 'swordShield'];
  const bots = botProfiles(arms.length).map((b, i) => {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 40, 55) });
    ai.add(p, { ...b.personality, ...BOT_TYPES['lone wolf'] });
    return { p, arm: arms[i] };
  });
  const spot = w.findLand(rng, at, 7, 12);
  sim.placeShack('melee', spot, heading(sub(at, spot)), me);
  const diedAt = new Map<number, number>();
  const back = (p: Player): boolean => {
    if (!p.ghost) return false;
    if (!diedAt.has(p.id)) diedAt.set(p.id, sim.time);
    if (sim.time - diedAt.get(p.id)! < FIGHT_BACK) return false;
    diedAt.delete(p.id);
    p.ghost = false;
    p.revengeOn = null;
    p.safeUntil = sim.time + 2;
    return true;
  };
  return {
    me,
    look: heading(sub(spot, at)),
    step(dt) {
      me.coins = Math.max(me.coins, 300);
      if (back(me)) me.carried = me.item = 'crossbow';
      for (const { p, arm } of bots) {
        if (back(p)) p.pos = w.findLand(rng, me.pos, 40, 55);
        if (p.ghost) continue;
        if (p.carried !== arm) p.carried = p.item = arm;
        // Always a devil, and always on your trail.
        if (p.quest?.kind !== 'devil') p.quest = { kind: 'devil', until: sim.time + 1e6, count: 0 };
        const brain = ai.brainFor(p.id)!;
        if (!me.ghost && !brain.sightings.has(me.id)) brain.sightings.set(me.id, { pos: { ...me.pos }, vel: { x: 0, z: 0 }, t: sim.time });
      }
      ai.update(dt);
    },
  };
}

// ---- Coin Magnet --------------------------------------------------------------

function crownTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  // Only this one: otherwise some of the others go and play with another crown.
  sim.crowns.splice(1);
  // (A map without room for a crown: then around the start.)
  const { center, radius } = { center: sim.crowns[0]?.known.pos ?? w.spawnPoint, radius: CROWN_ROOM };
  // Nobody starts near it: you a short walk away, the others further off, each from their own side.
  const start = rng.range(0, Math.PI * 2);
  const around = (k: number, d: number) => w.findLand(rng, add(center, scale(fromHeading(start + (k / 8) * Math.PI * 2), d)), 0, 5);
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: around(0, radius + 4), tag: opts.humanTag ?? undefined });
  for (const [k, b] of botProfiles(7).entries()) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: around(k + 1, radius + 34) });
    p.coins = 500; // (something to steal)
    ai.add(p, b.personality).only = 'crown';
  }
  return { me, look: heading(sub(center, me.pos)), step: (dt) => ai.update(dt) };
}

// ---- golf -------------------------------------------------------------------------

function golfTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  // (The world of a playtest has no golf of its own.)
  if (!sim.golfCourses.length) sim.setUpGolf(seedFrom(sim), { golf: 1 });
  const course = sim.golfCourses[0];
  const tee = course?.tee ?? w.spawnPoint;
  const flag = course?.flag ?? add(tee, { x: 0, z: 100 });
  // You stand at the tee, on the side away from the flag; the others come from a little further back.
  const back = heading(sub(tee, flag));
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: w.findLand(rng, add(tee, scale(fromHeading(back), 4)), 0, 2), tag: opts.humanTag ?? undefined });
  for (const b of botProfiles(5)) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, add(tee, scale(fromHeading(back), 24)), 0, 12) });
    ai.add(p, b.personality).only = 'golf';
  }
  return { me, look: heading(sub(flag, me.pos)), step: (dt) => ai.update(dt) };
}

// ---- cattle ---------------------------------------------------------------------

/** The next herd in the playtest comes this long after the last is gone (seconds). */
const HERD_AGAIN = 20;

/** Your guild's town with a watchtower and a stable, you up there, the guild all around, and herds that come past it one after the other. */
function cattleTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  // (Nothing else to play here.)
  for (const list of [sim.ranges, sim.pigeons, sim.fields, sim.golfCourses, sim.crowns]) list.length = 0;
  // (Around the middle of the land, so that there is room for herds on all sides.)
  let at = w.findLand(rng, w.middleOf(0), 0, 50);
  for (let k = 0; k < 200 && sim.spotProblem(at, 'town'); k++) at = w.findLand(rng, w.middleOf(0), 0, 50);
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = 1000;
  sim.placeShack('town', at, 0, me);
  sim.foundGuild(me, 'The Muddy Boots');
  let spot = at;
  for (let k = 0; k < 300 && (k === 0 || sim.spotProblem(spot, 'watchtower')); k++) spot = w.findLand(rng, at, 14, 20);
  const tower = sim.placeShack('watchtower', spot, heading(sub(at, spot)), me);
  for (let k = 0; k < 300 && (k === 0 || sim.spotProblem(spot, 'stable')); k++) spot = w.findLand(rng, at, 28, 38);
  sim.placeShack('stable', spot, heading(sub(at, spot)), me);
  for (const b of botProfiles(14)) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 10, 60) });
    ai.add(p, { ...b.personality, aggression: b.personality.aggression * 0.3, teamwork: 0.5 + b.personality.teamwork * 0.5 });
    p.guild = me.guild;
  }
  // It passes at some distance.
  const past = (): Vec2[] => {
    let spots: Vec2[] = [];
    for (let k = 0; k < 50 && (!k || spots.some((p) => w.inlandAt(p) < 10)); k++) {
      const way = fromHeading(rng.range(0, Math.PI * 2));
      const side = scale({ x: way.z, z: -way.x }, 55);
      spots = [-110, -40, 40, 110].map((d) => onMap(add(add(at, side), scale(way, d))));
    }
    return spots.map((p) => w.findLand(rng, p, 0, 10));
  };
  sim.droveAt.clear();
  let next = 0;
  let first = past();
  me.pos = onMap(add(tower.pos, TOWER_PLACES[0]));
  me.ride = { vehicle: towerRide(tower), seat: 'passenger', place: 0, phase: 'riding', start: 0, end: 0 };
  return {
    me,
    look: heading(sub(first[0], at)),
    step: (dt) => {
      sim.droveAt.clear();
      if (sim.droves.length) next = sim.time + HERD_AGAIN;
      else if (sim.time >= next) {
        sim.startDrove(0, first);
        first = past();
      }
      ai.update(dt);
    },
  };
}

// ---- wolves ---------------------------------------------------------------------

/** The first pack comes after this long, and the next this long after the last has gone (seconds). */
const PACK_FIRST = 30;
const PACK_AGAIN = 40;

/** Your town with a stable inside the ring of its walls to be, some who live there, and wolves that come for it again and again. */
function wolfTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  // (Nothing else to play here: no deer either, or the ones with a weapon go after those.)
  for (const list of [sim.ranges, sim.pigeons, sim.fields, sim.golfCourses, sim.crowns, sim.deer]) list.length = 0;
  sim.herdCount = 0;
  // Where the walls have the most room.
  let at = w.findLand(rng, w.middleOf(0), 0, 80);
  let most = -1;
  for (let k = 0; k < 150 && most < 1; k++) {
    const c = w.findLand(rng, w.middleOf(0), 0, 100);
    if (sim.spotProblem(c, 'town')) continue;
    const ring = ringGaps(c, [], []);
    const room = ring.filter((o) => !sim.wallSpotProblem(o)).length / ring.length;
    if (room > most) [at, most] = [c, room];
  }
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: onMap(add(at, v(0, 6))), tag: opts.humanTag ?? undefined });
  me.coins = 3000;
  me.item = me.carried = 'sword';
  sim.placeShack('town', at, 0, me);
  const put = (kind: 'stable' | 'melee' | 'ranged', near: number, far: number) => {
    let spot = at;
    for (let k = 0; k < 400 && (k === 0 || sim.spotProblem(spot, kind)); k++) spot = w.findLand(rng, at, near, far);
    return sim.placeShack(kind, spot, heading(sub(at, spot)), me);
  };
  const first = put('stable', 11, 17);
  put('melee', SQUARE - 1, SQUARE + 2);
  put('ranged', SQUARE - 1, SQUARE + 2);
  for (const [i, b] of botProfiles(6).entries()) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 4, 14) });
    p.coins = 300;
    if (i % 2) p.item = p.carried = i % 4 === 1 ? 'sword' : 'bow';
    ai.add(p, { ...b.personality, ...BOT_TYPES.socialite, teamwork: 1 });
  }
  let next = sim.time + PACK_FIRST;
  let builds = 0;
  return {
    me,
    look: heading(sub(first.pos, me.pos)),
    step: (dt) => {
      const stable = sim.shacks.find((s) => s.kind === 'stable');
      // A new one comes for a stable that they brought down.
      if (!stable) {
        builds ||= sim.time + 15;
        if (sim.time >= builds) {
          put('stable', 11, 17);
          builds = 0;
        }
      }
      if (sim.wolfPacks.length) next = sim.time + PACK_AGAIN;
      else if (stable && sim.time >= next) sim.startWolves(stable, undefined, 8);
      ai.update(dt);
    },
  };
}

// ---- bulls ------------------------------------------------------------------------

/** The next bull in the playtest comes this long after the last is gone, and the first after this (seconds). */
const BULL_AGAIN = 12;
const BULL_SOON = 5;

/** You on a bike with an archer on the back, four pairs of bots, and bulls that come past: each time a bigger one. */
function bullTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  // (Nothing else to play here.)
  for (const list of [sim.ranges, sim.pigeons, sim.fields, sim.golfCourses, sim.crowns]) list.length = 0;
  const at = w.findLand(rng, w.middleOf(0), 0, 50);
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = 200;
  const bots = botProfiles(BULLS.giant.pairs * 2 - 1).map((b) => {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 4, 18) });
    ai.add(p, { ...b.personality, aggression: b.personality.aggression * 0.3, teamwork: 0.5 + b.personality.teamwork * 0.5 });
    return p;
  });
  const arm = (p: Player) => {
    p.item = p.carried = 'bow';
    p.carriedUntil = sim.time + 300;
  };
  const pairs = [[me, bots[0]], ...Array.from({ length: BULLS.giant.pairs - 1 }, (_, i) => [bots[2 * i + 1], bots[2 * i + 2]])];
  /** Puts a pair on a new bike, if they have none. */
  const mount = ([driver, archer]: Player[]) => {
    for (const p of [driver, archer]) arm(p);
    const bike = sim.addBike(driver.pos, driver.facing, driver.id);
    archer.pos = { ...driver.pos };
    driver.ride = { vehicle: bike.id, seat: 'driver', phase: 'riding', start: 0, end: 0 };
    archer.ride = { vehicle: bike.id, seat: 'passenger', phase: 'riding', start: 0, end: 0 };
    ai.hunters.pairUp(0, driver, archer, bike, true);
  };
  pairs.forEach(mount);
  /** It starts out of sight, and passes close by. */
  const past = (): Vec2[] => {
    const way = fromHeading(rng.range(0, Math.PI * 2));
    const side = { x: way.z, z: -way.x };
    const round = [[-75, 15], [-15, 12], [70, 30], [90, 110], [0, 150], [-100, 110], [-110, 0], [-20, -30], [100, -60]];
    return round.map(([on, off]) => w.findLand(rng, onMap(add(add(me.pos, scale(way, on)), scale(side, off))), 0, 12));
  };
  let next = sim.time + BULL_SOON;
  let n = 0;
  let first: Vec2[] | null = past();
  return {
    me,
    look: heading(sub(first[0], me.pos)),
    step: (dt) => {
      sim.bullAt.clear();
      for (const p of [me, ...bots]) if (p.carried === null || p.carriedUntil - sim.time < 60) arm(p);
      // (A bike lasts ten minutes.)
      for (const b of sim.bikes) b.until = Math.max(b.until, sim.time + 300);
      if (sim.bulls.length) next = sim.time + BULL_AGAIN;
      else if (sim.time >= next) {
        sim.startBull(0, BULL_SIZES[Math.min(n++, BULL_SIZES.length - 1)], first ?? past());
        first = null;
      }
      ai.update(dt);
    },
  };
}

// ---- herding --------------------------------------------------------------------

/** A herd some way off, and a team of cooperative bots around you. */
function herdingTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.item = me.carried = 'bow';
  for (const [i, b] of botProfiles(4).entries()) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 4, 10) });
    if (i < 2) p.item = p.carried = 'bow';
    ai.add(p, { ...b.personality, ...BOT_TYPES.socialite });
  }
  sim.addHerd(1, w.findLand(rng, at, 25, 32));
  return { me, step: (dt) => ai.update(dt) };
}

// ---- a challenge -----------------------------------------------------------------

/** A challenge totem of yours in front of you, a keep-up field with cooperative bots next to it, and a herd on the other side. */
function challengeTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  const post = sim.fields[0].arena.center;
  let spot = w.findLand(rng, post, 20, 35);
  for (let k = 0; k < 200 && sim.spotProblem(spot, 'challenge'); k++) spot = w.findLand(rng, post, 20, 35);
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: w.findLand(rng, spot, 2.2, 2.8), tag: opts.humanTag ?? undefined });
  me.item = me.carried = 'bow';
  me.coins = 1000;
  const totem = sim.placeShack('challenge', spot, heading(sub(me.pos, spot)), me);
  for (const [i, b] of botProfiles(5).entries()) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, post, 3, 10) });
    if (i < 2) p.item = p.carried = 'bow';
    ai.add(p, { ...b.personality, ...BOT_TYPES.socialite });
  }
  sim.step(1 / 60); // (the herds are there)
  for (const d of sim.deer.filter((x) => x.herd === 1)) sim.deer.splice(sim.deer.indexOf(d), 1);
  sim.addHerd(1, w.findLand(rng, add(totem.pos, scale(sub(totem.pos, post), 0.5)), 15, 30));
  return { me, look: heading(sub(totem.pos, me.pos)), step: (dt) => ai.update(dt) };
}

// ---- a crowded bloom --------------------------------------------------------------

/** A bloom full of pack hunters and lone wolves, and you at its edge. */
function crowdedTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  const at = sim.blooms[0] ? bloomPos(sim.blooms[0], sim.time) : w.spawnPoint;
  const pos = w.findLand(rng, at, BLOOM_RADIUS + 4, BLOOM_RADIUS + 10);
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos, tag: opts.humanTag ?? undefined });
  const look = heading(sub(at, pos));
  botProfiles(6).forEach((b, i) => {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 2, BLOOM_RADIUS * 0.6) });
    if (i === 5) p.item = p.carried = 'axe';
    ai.add(p, { ...b.personality, ...BOT_TYPES[i % 2 ? 'lone wolf' : 'pack hunter'] }).only = 'hunt';
  });
  return { me, look, step: (dt) => ai.update(dt) };
}

// ---- shacks -----------------------------------------------------------------------

/** Someone else's shacks in front of you, means to build your own, and a devil totem that never runs out. */
function shackTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = SHACK_COST * 10;
  me.carried = me.item = 'axe';
  const b = botProfiles(1)[0];
  const other = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 20, 30) });
  SHACKS.filter(({ id }) => isShop(id)).forEach(({ id }, i) => {
    let spot = add(at, scale(fromHeading(i * 2.1), 12));
    for (let k = 0; k < 60 && (w.blocked(spot) || w.obstaclesNear(spot, 1.5).length || sim.shackNear(spot, 8)); k++) spot = w.findLand(rng, at, 9, 22);
    sim.placeShack(id, spot, heading(sub(at, spot)), other);
  });
  const devil = sim.totems.find((t) => t.kind === 'devil');
  const home = w.findLand(rng, at, 4, 7);
  return {
    me,
    step() {
      // The devil totem stays close.
      if (devil && (devil.readyAt > sim.time || dist(devil.pos, home) > 1)) {
        devil.pos = { ...home };
        devil.readyAt = 0;
      }
    },
  };
}

// ---- villages ---------------------------------------------------------------------

/** A village of yours and one of a rival, with bots around who shop. */
function villageTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  // (Nobody else's shops yet, and the neutral ones go as soon as a player has one.)
  const kinds = ['boots', 'melee', 'fun'] as const;
  const room = (c: Vec2) => kinds.every((_, i) => !sim.spotProblem(slot(c, i), 'melee'));
  const slot = (c: Vec2, i: number) => onMap(add(c, scale(fromHeading(i * 1.4), SQUARE)));
  let at = sim.findTotemSpot();
  let there = at;
  for (let k = 0; k < 400 && !(room(at) && room(there) && dist(at, there) > 45); k++) {
    if (!room(at)) at = sim.findTotemSpot();
    there = w.findLand(rng, at, 50, 70);
  }
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = SHACK_COST * 4;
  const bots = botProfiles(20).map((b) => {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, along(at, there, 0.5), 5, 45) });
    p.coins = Math.floor(rng.range(100, 500));
    ai.add(p, b.personality);
    return p;
  });
  for (const [c, owner, price] of [[at, me, 1], [there, bots[0], 0.95]] as const)
    kinds.forEach((kind, i) => {
      sim.placeShack(kind, slot(c, i), heading(sub(c, slot(c, i))), owner).price = price;
    });
  // The rival's is a town already; you can found your own.
  sim.placeShack('town', there, 0, bots[0]);
  return { me, look: 0, step: (dt) => ai.update(dt) };
}

// ---- trade ------------------------------------------------------------------------

/** The same two villages, both a town with crates ready, joined by a road if the land allows, and a bandit halfway. */
function tradeTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const run = villageTest(sim, opts);
  const { me } = run;
  const there = sim.shacks.find((s) => s.kind === 'town')!;
  // (Turned so that a road fits, if there is a way.)
  const turns = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
  const turn = turns.find((t) => sim.roadOptions(me.pos, t).some((r) => r.to === there && !r.problem));
  const here = sim.placeShack('town', me.pos, turn ?? 0, me, turn === undefined ? [] : [there.id]);
  for (const [from, to] of [[here, there], [there, here]]) for (let i = 0; i < CRATES_WAIT; i++) sim.makeCrate(from, to);
  const wolf = botProfiles(20).findIndex((b) => botType(b.personality) === 'lone wolf');
  const bandit = sim.players[Math.max(1, wolf) + 1];
  bandit.pos = sim.world.findLand(new Rng(3), along(here.pos, there.pos, 0.6), 3, 10);
  bandit.carried = bandit.item = 'axe';
  me.pos = add(here.pos, v(0, 4));
  const look = heading(sub(there.pos, me.pos));
  sim.addWagon(sim.freeSpotBy(me.pos, 2.2, look), look, me.id);
  return { ...run, look };
}

// ---- town walls -------------------------------------------------------------------

/** The devil comes after this long, and as long after he died or his quest was over (seconds). A shop he brought down is back after a while too. */
const RAIDER_BACK = 60;
const SHOP_BACK = 40;

/** A town of yours with walls that have a gap, bots who shop there, and a devil after the shops. */
function wallTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  const kinds = ['boots', 'melee', 'fun'] as const;
  // Where the ring has the most room.
  let at = sim.findTotemSpot();
  let most = -1;
  for (let k = 0; k < 150 && most < 1; k++) {
    const c = sim.findTotemSpot();
    if (sim.spotProblem(c, 'town') || kinds.some((_, i) => sim.spotProblem(onMap(add(c, scale(fromHeading(i * 1.4), SQUARE))), 'melee'))) continue;
    const trial = sim.placeShack('town', c, 0);
    const pieces = sim.ringGaps(trial);
    const room = pieces.filter((o) => !sim.wallSpotProblem(o)).length / ringGaps(c, [], []).length;
    sim.shacks.splice(sim.shacks.indexOf(trial), 1);
    if (room > most) [at, most] = [c, room];
  }
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: add(at, v(0, 14)), tag: opts.humanTag ?? undefined });
  me.coins = 3000;
  me.carried = me.item = 'sword';
  const town = sim.placeShack('town', at, 0, me);
  const lost = new Map<string, number>();
  const openShop = (i: number) => {
    const spot = onMap(add(at, scale(fromHeading(Math.PI + (i - 1) * 1.4), SQUARE)));
    sim.placeShack(kinds[i], spot, heading(sub(at, spot)), me);
  };
  kinds.forEach((_, i) => openShop(i));
  // (South, in front of you, is the gap; the gate is to the east.)
  let gate = false;
  for (const o of sim.ringGaps(town).sort((a, b) => dist(wallMiddle(a), add(at, v(WALL_RING, 0))) - dist(wallMiddle(b), add(at, v(WALL_RING, 0))))) {
    const plain = { a: o.a, b: o.b };
    if (dist(wallMiddle(o), add(at, v(0, WALL_RING))) < 9) continue;
    const first: boolean = !gate && !sim.wallSpotProblem({ ...plain, gate: true });
    if (!first && sim.wallSpotProblem(plain)) continue;
    sim.placeWall(first ? { ...plain, gate: true } : plain, at, me);
    gate ||= first;
  }
  const [raider, ...rest] = botProfiles(9);
  for (const b of rest) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 28, 50) });
    p.coins = Math.floor(rng.range(200, 600));
    ai.add(p, { ...b.personality, ...BOT_TYPES.socialite });
  }
  const devil = sim.addPlayer({ name: raider.name, color: raider.color, skills: raider.skills, pos: w.findLand(rng, at, 45, 60) });
  ai.add(devil, { ...raider.personality, ...BOT_TYPES['lone wolf'] });
  let backAt = 0;
  return {
    me,
    look: 0,
    step(dt) {
      kinds.forEach((kind, i) => {
        if (sim.shacks.some((s) => s.kind === kind && s.owner === me.id)) return void lost.delete(kind);
        if (!lost.has(kind)) lost.set(kind, sim.time);
        if (sim.time - lost.get(kind)! > SHOP_BACK) openShop(i);
      });
      if ((devil.ghost || !devil.quest) && !backAt) backAt = sim.time + RAIDER_BACK;
      if (backAt && sim.time >= backAt) {
        backAt = 0;
        if (devil.ghost) devil.pos = w.findLand(rng, at, 45, 60);
        devil.ghost = false;
        devil.revengeOn = null;
        devil.quest = { kind: 'devil', until: sim.time + 300, count: 0 };
        devil.carried = devil.item = 'sword';
      }
      ai.update(dt);
    },
  };
}

// ---- hovels and a raid --------------------------------------------------------------

/** The first raid comes after this long, and the next so long after the last one was over (seconds). */
const RAID_FIRST = 30;
const RAID_AGAIN = 60;
const RAIDERS = 4;

/** A town of yours with shops and hovels, neighbours with weapons, and a pack of devils that raids it now and then. */
function hovelTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  // (A zone of its own: the plain one is shared by all playtests.)
  const zone = { ...w.zone, war: true };
  Object.assign(w, { zone, strips: [zone] });
  const kinds = ['boots', 'melee', 'ranged', 'fun'] as const;
  const slot = (c: Vec2, i: number) => onMap(add(c, scale(fromHeading(i * 1.4 + 0.5), SQUARE)));
  // Rings of them, around the shops.
  const houses = (c: Vec2) => {
    const spots: Vec2[] = [];
    for (const far of [12.5, 17.5])
      for (let k = 0; k < 60; k++) {
        const spot = onMap(add(c, scale(fromHeading((k / 60) * 2 * Math.PI), far)));
        if (spots.every((s) => dist(s, spot) >= HOVEL_GAP + 0.3) && !sim.spotProblem(spot, 'hovel')) spots.push(spot);
      }
    return spots;
  };
  let at = sim.findTotemSpot();
  let most = -1;
  for (let k = 0; k < 150 && most < 20; k++) {
    const c = sim.findTotemSpot();
    if (sim.spotProblem(c, 'town') || kinds.some((_, i) => sim.spotProblem(slot(c, i), 'melee'))) continue;
    const trial = sim.placeShack('town', c, 0);
    const room = houses(c).length;
    sim.shacks.splice(sim.shacks.indexOf(trial), 1);
    if (room > most) [at, most] = [c, room];
  }
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: add(at, v(1.5, 4)), tag: opts.humanTag ?? undefined });
  me.coins = 3000;
  me.carried = me.item = 'sword';
  const { town } = sim.placeShack('town', at, 0, me);
  const lost = new Map<string, number>();
  const openShop = (i: number) => sim.placeShack(kinds[i], slot(at, i), heading(sub(at, slot(at, i))), me);
  kinds.forEach((_, i) => openShop(i));
  const profiles = botProfiles(12 + RAIDERS);
  const join = (b: (typeof profiles)[number], pos: Vec2, type: keyof typeof BOT_TYPES) => {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos });
    ai.add(p, { ...b.personality, ...BOT_TYPES[type] });
    return p;
  };
  const people = profiles.slice(RAIDERS).map((b, i) => {
    const p = join(b, w.findLand(rng, at, 8, 35), i % 3 ? 'socialite' : 'pack hunter');
    p.coins = Math.floor(rng.range(200, 600));
    if (i % 2) p.carried = p.item = (['sword', 'bow', 'spear'] as const)[(i >> 1) % 3];
    p.village = town;
    return p;
  });
  houses(at).slice(0, 15).forEach((spot, i) => sim.placeShack('hovel', spot, heading(sub(at, spot)), people[i % people.length]));
  const raiders = profiles.slice(0, RAIDERS).map((b) => join(b, w.findLand(rng, at, 75, 90), 'pack hunter'));
  let raidAt = RAID_FIRST + sim.time;
  return {
    me,
    look: Math.PI,
    step(dt) {
      kinds.forEach((kind, i) => {
        if (sim.shacks.some((s) => s.kind === kind && s.owner === me.id)) return void lost.delete(kind);
        if (!lost.has(kind)) lost.set(kind, sim.time);
        if (sim.time - lost.get(kind)! > SHOP_BACK && !sim.spotProblem(slot(at, i), kind)) openShop(i);
      });
      if (raiders.some((p) => !p.ghost && p.quest?.kind === 'devil')) raidAt = sim.time + RAID_AGAIN;
      else if (sim.time >= raidAt) {
        const from = w.findLand(rng, at, 70, 85);
        raiders.forEach((p, i) => {
          Object.assign(p, { pos: w.findLand(rng, from, 0, 5), ghost: false, revengeOn: null, village: undefined });
          p.carried = p.item = (['sword', 'axe', 'bow', 'spear'] as const)[i % 4];
          p.quest = { kind: 'devil', until: sim.time + PACK_SECONDS, count: 0, group: `raid ${raidAt}` };
        });
      }
      ai.update(dt);
    },
  };
}

// ---- villages at war --------------------------------------------------------------

/** The same two villages, in a zone at war: half of the bots belong to yours, half to the other, all with a weapon, and each has a devil totem close by. */
function warTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  // (A zone of its own: the plain one is shared by all playtests.)
  const zone = { ...sim.world.zone, war: true };
  Object.assign(sim.world, { zone, strips: [zone] });
  const run = villageTest(sim, opts);
  // Sides go by the names of towns.
  sim.placeShack('town', run.me.pos, 0, run.me);
  const [ours, theirs] = [run.me, sim.players[1]].map((p) => sim.shacks.find((s) => s.owner === p.id)!.village);
  sim.players.forEach((p, i) => {
    p.village = i % 2 ? theirs : ours;
    p.carried = p.item = (['sword', 'bow', 'axe', 'spear'] as const)[Math.floor(i / 2) % 4];
    if (!p.isHuman) p.pos = sim.world.findLand(new Rng(i + 1), sim.shacks.find((s) => s.village === p.village)!.pos, 6, 18);
  });
  // Each village keeps its devil totem: a while after a pack set out the totem is back.
  const homes = [ours, theirs].map((name) => sim.world.findLand(new Rng(7), sim.shacks.find((s) => s.village === name)!.pos, 16, 24));
  const totems = sim.totems.filter((t) => t.kind === 'devil').slice(0, 2);
  sim.totems.splice(0, sim.totems.length, ...sim.totems.filter((t) => t.kind !== 'devil' || totems.includes(t)));
  return {
    ...run,
    step: (dt) => {
      totems.forEach((t, i) => (t.pos = { ...homes[i] }));
      run.step(dt);
    },
  };
}

// ---- guilds -----------------------------------------------------------------------

/** The villages at war, each with a guild that owns it, and you at the square of the nearest, still in no guild. */
function guildTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const run = warTest(sim, opts);
  const { me } = run;
  const square = sim.shacks.filter((s) => s.kind === 'town').sort((a, b) => dist(a.pos, me.pos) - dist(b.pos, me.pos))[0];
  // (It is a neighbour's, or it would be yours.)
  for (const s of sim.shacks) if (s.kind === 'town' && s.owner === me.id) s.owner = sim.players.find((p) => p !== me && p.village === s.town)!.id;
  sim.tendGuilds();
  me.pos = add(square.pos, v(-1.5, -1.5));
  return run;
}

// ---- watchtowers ------------------------------------------------------------------

/** The villages at war, with a watchtower and a map table by yours, and you at the foot of the tower. */
function watchtowerTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const run = warTest(sim, opts);
  const { me } = run;
  const rng = new Rng(5);
  const square = me.pos;
  let spot = square;
  for (let k = 0; k < 200 && sim.spotProblem(spot, 'watchtower'); k++) spot = sim.world.findLand(rng, square, 9, 18);
  const tower = sim.placeShack('watchtower', spot, heading(sub(me.pos, spot)), me);
  // (Not by a shop: E would be about that.)
  for (let k = 0; k < 200 && (k === 0 || sim.spotProblem(spot, 'crystal') || sim.shackNear(spot, 6)); k++) spot = sim.world.findLand(rng, square, 7, 22);
  sim.placeShack('crystal', spot, heading(sub(square, spot)), me);
  me.pos = add(tower.pos, scale(fromHeading(tower.turn), 2.3));
  me.coins = Math.max(me.coins, 2000);
  return run;
}

// ---- the bone curse ----------------------------------------------------------------

/** The next curse in the playtest starts this long after a thaw (seconds). */
const CURSE_AGAIN = 25;

/** You with a sword among twenty bots, half of them armed, where the bone curse breaks out at once, over and over. */
function boneTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const seed = seedFrom(sim);
  const rng = new Rng(seed);
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = 500;
  me.carried = me.item = 'sword';
  const ai = new AIDirector(sim, seed);
  botProfiles(20).forEach((b, i) => {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 10, 50) });
    p.coins = 200 + rng.int(0, 400);
    if (i % 2) p.carried = p.item = (['sword', 'bow', 'axe', 'shield'] as const)[(i >> 1) % 4];
    ai.add(p, b.personality);
  });
  const c = sim.curses[0];
  const start = () => sim.raiseZero(c, w.findLand(rng, me.pos, 28, 40));
  start();
  return {
    me,
    step(dt) {
      if (c.riseAt !== null) c.riseAt = Math.min(c.riseAt, sim.time + CURSE_AGAIN);
      ai.update(dt);
    },
  };
}

// ---- monuments --------------------------------------------------------------------

/** Four monuments of others in front of you, in every material and several sizes, and the coins for the biggest of your own. */
function monumentTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = monumentCost(MONUMENT_MAX) * 2;
  me.carried = me.item = 'axe';
  const designs = [
    { size: 3, pose: 'thinker', finish: 'stone', text: 'I think, therefore I am rich.' },
    { size: 4, pose: 'headspin', finish: 'bronze', text: 'Slayer of 3 devils' },
    { size: 5, pose: 'superfly', finish: 'silver', text: '' },
    { size: 7, pose: 'rider', finish: 'gold', text: 'Richest player of the Meadows. Please help me stay that way: the box is on your right!' },
  ] as const;
  botProfiles(designs.length).forEach((b, i) => {
    const owner = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 25, 35) });
    owner.outfit = [{}, { back: 'red-cape' }, { hat: 'top-hat', face: 'mustache' }, { hat: 'crown', back: 'royal-cape' }][i];
    let spot = add(at, scale(fromHeading(-0.75 + i * 0.5), 13));
    for (let k = 0; k < 60 && (w.blocked(spot) || w.obstaclesNear(spot, 2.5).length || sim.shackNear(spot, 7)); k++) spot = w.findLand(rng, at, 9, 20);
    sim.placeShack('monument', spot, heading(sub(at, spot)), owner, [], { ...designs[i] });
  });
  return { me, look: 0, step() {} };
}

// ---- map tables -------------------------------------------------------------------

/** A map table of your own and one of a bot, on either side of you. */
function mapTableTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const rng = new Rng(seedFrom(sim));
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = 1000;
  const [b] = botProfiles(1);
  const bot = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(rng, at, 8, 12) });
  [me, bot].forEach((owner, i) => {
    let spot = add(at, scale(fromHeading(i ? 0.6 : -0.6), 6));
    for (let k = 0; k < 60 && sim.spotProblem(spot, 'crystal'); k++) spot = sim.world.findLand(rng, at, 5, 14);
    const table = sim.placeShack('crystal', spot, heading(sub(at, spot)), owner);
    if (owner === bot) table.fee = BOT_MAP_FEE;
  });
  return { me, look: 0, step() {} };
}

// ---- revival totems ---------------------------------------------------------------

/** You as a ghost, with your own totem, one for everyone and one for its owner alone around you. */
function reviverTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const rng = new Rng(seedFrom(sim));
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = 1000;
  const [b] = botProfiles(1);
  const bot = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(rng, at, 12, 16) });
  [me, bot, bot].forEach((owner, i) => {
    let spot = add(at, scale(fromHeading((i - 1) * 0.8), 7));
    for (let k = 0; k < 60 && sim.spotProblem(spot, 'reviver'); k++) spot = sim.world.findLand(rng, at, 5, 14);
    const s = sim.placeShack('reviver', spot, heading(sub(at, spot)), owner);
    s.whom = i === 2 ? 'me' : 'all';
    s.lives = 5 - i;
  });
  me.ghost = true;
  me.item = me.carried = null;
  return { me, look: 0, step() {} };
}

// ---- decorations ------------------------------------------------------------------

/** One of every decoration in rows in front of you, and three artists at work. */
function decorTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const seed = seedFrom(sim);
  const rng = new Rng(seed);
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = 3000;
  DECORATIONS.forEach(({ id }, i) => {
    const pos = add(at, v((i % 5) * 2.4 - 4.8, 5 + Math.floor(i / 5) * 2.6));
    if (!sim.decorSpotProblem(id, pos)) sim.placeDecor({ kind: id, color: i % DECOR_COLORS.length, pos, turn: Math.PI });
  });
  const ai = new AIDirector(sim, seed);
  for (const b of botProfiles(3)) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 8, 14) });
    p.coins = 1500;
    ai.add(p, { ...b.personality, ...BOT_TYPES.artist });
  }
  return { me, look: 0, step: (dt) => ai.update(dt) };
}

// ---- roads ------------------------------------------------------------------------

/** You at a bridge, a road someone built near it, and two linked teleporters: one close by, one far away. */
function roadTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const bridge = rng.pick(w.bridges);
  const at = add(bridge.center, scale(bridge.dir, -bridge.length / 2 - 6));
  const start = w.blocked(at) ? w.findLand(rng, at, 0, 6) : at;
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: start, tag: opts.humanTag ?? undefined });
  me.coins = TELEPORTER_COST * 4;
  me.carried = me.item = 'axe';
  const b = botProfiles(1)[0];
  const other = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, start, 20, 30) });
  const spot = (near: Vec2, min: number, max: number) => {
    let c = w.findLand(rng, near, min, max);
    for (let k = 0; k < 200 && (w.streamDistAt(c) < 6 || w.obstaclesNear(c, 2.5).length || sim.shackNear(c, 6)); k++) c = w.findLand(rng, near, min, max);
    return c;
  };
  // A road of three pieces, each to a spot a road can reach.
  let last = sim.placeShack('waypoint', spot(start, 8, 16), rng.range(0, 6), other);
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 60; k++) {
      const c = spot(last.pos, 18, 32);
      const turn = heading(sub(c, last.pos)) + rng.range(-0.6, 0.6);
      if (sim.roadOptions(c, turn).some((r) => r.to.id === last.id && !r.problem)) {
        last = sim.placeShack('waypoint', c, turn, other, [last.id]);
        break;
      }
    }
  }
  // Paid for by their owner, but the last one runs out while you watch.
  for (const s of sim.shacks) if (s.upkeepAt !== undefined && s !== last) s.upkeep = [{ id: other.id, name: other.name, coins: 100 }];
  last.upkeepAt = sim.time + 90;
  const gate = sim.placeShack('teleporter', spot(start, 6, 14), 0, other);
  sim.placeShack('teleporter', spot(start, 90, 140), 0, other).gate = gate.id;
  return { me, look: heading(bridge.dir), step() {} };
}

// ---- contracts of players ---------------------------------------------------------------

/** Your shop and a bot's, armed bots around them, and one of them turns into a devil now and then. */
function offersTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  me.coins = 3000;
  me.carried = me.item = 'sword';
  const bots = botProfiles(6).map((b) => {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 8, 25) });
    p.coins = 800;
    ai.add(p, { ...b.personality, ...BOT_TYPES['pack hunter'] });
    return p;
  });
  const shop = (kind: 'melee' | 'ranged', owner: Player) => {
    let spot = w.findLand(rng, at, 6, 14);
    for (let k = 0; k < 60 && (w.obstaclesNear(spot, 1.5).length || sim.shackNear(spot, 9)); k++) spot = w.findLand(rng, at, 6, 18);
    sim.placeShack(kind, spot, heading(sub(at, spot)), owner);
    return spot;
  };
  const look = heading(sub(shop('ranged', bots[0]), at));
  shop('melee', me);
  let next = 45;
  return {
    me,
    look,
    step(dt) {
      for (const p of bots) if (!p.ghost && !p.carried) p.carried = p.item = 'sword';
      if (sim.time > next) {
        next = sim.time + 60;
        const p = bots.find((q) => !q.ghost && !q.quest && q !== bots[0] && !sim.contracts.some((o) => o.takers.includes(q.id)));
        if (p) p.quest = { kind: 'devil', until: sim.time + 50, count: 0 };
      }
      ai.update(dt);
    },
  };
}

// ---- storm ------------------------------------------------------------------------

/** Your village with a big storm coming for it and a light one from the side, and bots about who help you. */
function stormTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const ai = new AIDirector(sim, seedFrom(sim));
  const at = sim.findTotemSpot();
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: at, tag: opts.humanTag ?? undefined });
  for (const b of botProfiles(STORM_BOTS)) {
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, at, 4, 14) });
    ai.add(p, { ...b.personality, teamwork: 1 });
  }
  // The village lies behind you, as seen from the storm.
  const from = rng.range(0, Math.PI * 2);
  const village = add(at, scale(fromHeading(from), -15));
  (['melee', 'ranged', 'boots'] as const).forEach((kind, i) => {
    const spot = add(village, scale(fromHeading((i * 2 * Math.PI) / 3), 6));
    if (!w.blocked(spot)) sim.placeShack(kind, spot, heading(sub(village, spot)), me);
  });
  sim.addStorm('big', add(at, scale(fromHeading(from), 45)), village);
  sim.addStorm('light', add(at, scale(fromHeading(from + Math.PI / 2), 80)), village);
  return { me, look: from, step: (dt) => ai.update(dt) };
}

const STORM_BOTS = 7;

// ---- pickpocketing ----------------------------------------------------------------

/** Bots to steal from, walking upright around a small patch, and a cobbler for quiet boots. */
function pickpocketTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const run = crouchTest(sim, opts, false);
  const { me } = run;
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  me.coins = 200;
  const bots = sim.players.filter((p) => p !== me);
  for (const p of bots) {
    p.coins = Math.floor(rng.range(50, 600));
  }
  let spot = w.findLand(rng, me.pos, 5, 9);
  for (let k = 0; k < 100 && w.obstaclesNear(spot, 1.5).length; k++) spot = w.findLand(rng, me.pos, 5, 12);
  sim.placeShack('boots', spot, heading(sub(me.pos, spot)), bots[0]);
  // The totem that makes you a thief stands right next to you, on the other side than the cobbler.
  const away = heading(sub(me.pos, spot));
  sim.totems.push({ id: sim.nextTotemId++, kind: 'thief', pos: add(me.pos, v(Math.sin(away) * 2.2, Math.cos(away) * 2.2)), readyAt: 0, charges: 1 });
  me.facing = away;
  return run;
}

// ---- the law ---------------------------------------------------------------------

/** Who was killed in the law playtest is back after this long (seconds). */
const LAW_BACK = 5;

/** The bots of the pickpocketing playtest, two of whom are wanted, and a law totem next to you. */
function lawTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const run = crouchTest(sim, opts, false);
  const { me } = run;
  me.coins = 200;
  const bots = sim.players.filter((p) => p !== me).sort((a, b) => dist(a.pos, me.pos) - dist(b.pos, me.pos));
  for (const p of bots) p.coins = 1000;
  for (const p of [bots[0], bots[0], bots[1]]) sim.breakLaw(p, bots[2], REVENGE_REWARD);
  const ahead = heading(sub(bots[0].pos, me.pos));
  sim.totems.push({ id: sim.nextTotemId++, kind: 'law', pos: add(me.pos, v(Math.sin(ahead) * 2.2, Math.cos(ahead) * 2.2)), readyAt: 0, charges: 1 });
  me.facing = ahead;
  const ghosts = new Map<Player, number>();
  return {
    ...run,
    look: ahead,
    step(dt) {
      run.step(dt);
      for (const p of sim.players) {
        if (!p.ghost) ghosts.delete(p);
        else if (!ghosts.has(p)) ghosts.set(p, sim.time + LAW_BACK);
        else if (sim.time >= ghosts.get(p)!) sim.revive(p, p);
      }
    },
  };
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

/** @param hide False: the bots never sneak, but walk about and stop in plain sight. */
function crouchTest(sim: Sim, opts: PlaytestOptions, hide = true): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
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
    const upright = !hide || rng.next() < 0.3;
    return {
      p,
      target: null,
      until: sim.time + rng.range(0, 4),
      checkPos: { ...p.pos },
      checkAt: sim.time,
      upright,
      switchAt: !hide ? Infinity : sim.time + (upright ? rng.range(UPRIGHT_MIN, UPRIGHT_MAX) : rng.range(0, SNEAK_MAX)),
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

// ---- the bike -------------------------------------------------------------------

const BIKE_RADIUS = 30;
const BIKE_TARGETS = 8;

function bikeTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const center = w.spawnPoint;
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: { ...center }, tag: opts.humanTag ?? undefined });
  me.item = me.carried = 'sword';
  const [friend, ...others] = botProfiles(BIKE_TARGETS + 1).map((b, i) =>
    sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, center, i ? 12 : 2, i ? BIKE_RADIUS : 4) }),
  );
  friend.item = friend.carried = 'bow';
  const targets = new Map<number, Vec2>();
  const newBike = () => sim.addBike(w.findLand(rng, me.pos, 1, 2.5), me.facing, me.id);
  newBike();
  return {
    me,
    step() {
      if (!sim.bikes.length) newBike();
      const input = (friend.input = emptyInput());
      if (friend.ghost) return;
      const mine = me.ride?.seat === 'driver' ? sim.bike(me.ride.vehicle) : undefined;
      if (friend.ride) {
        // Off again when you get off; otherwise it shoots at whoever is nearest.
        if (!mine && friend.ride.phase === 'riding') input.mount = true;
        const near = others.filter((q) => !q.ghost && dist(q.pos, friend.pos) < 30).sort((a, b) => dist(a.pos, friend.pos) - dist(b.pos, friend.pos))[0];
        if (near) {
          input.aim = input.face = heading(sub(near.pos, friend.pos));
          input.aimDist = dist(near.pos, friend.pos);
          input.use = true;
        }
      } else if (mine && me.ride!.phase === 'riding' && sim.boardable(friend)?.seat === 'passenger') input.mount = true;
      else {
        const to = sub(me.pos, friend.pos);
        if (len(to) > 1.6) input.move = norm(to);
      }
      // The others stroll around, unarmed.
      for (const q of others) {
        q.input = emptyInput();
        const at = targets.get(q.id);
        if (!at || dist(q.pos, at) < 1 || rng.next() < 0.002) targets.set(q.id, w.findLand(rng, center, 4, BIKE_RADIUS));
        else q.input.move = scale(norm(sub(at, q.pos)), 0.6);
      }
    },
  };
}

// ---- the zeppelin ----------------------------------------------------------------

const ZEPPELIN_CROWD = 10;
/** The archers in the crowd shoot at the zeppelin this often (seconds). */
const FLAK_EVERY = 5;

function zeppelinTest(sim: Sim, opts: PlaytestOptions): PlaytestRun {
  const w = sim.world;
  const rng = new Rng(seedFrom(sim));
  const center = w.spawnPoint;
  const me = sim.addPlayer({ name: opts.humanName, color: 0xffc83d, skills: opts.humanSkills, isHuman: true, pos: { ...center }, tag: opts.humanTag ?? undefined });
  me.item = me.carried = 'bow';
  me.coins = ZEPPELIN_PRICE + 1000;
  const bots = botProfiles(3 + ZEPPELIN_CROWD).map((b, i) =>
    sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: w.findLand(rng, center, i < 3 ? 3 : 15, i < 3 ? 6 : BIKE_RADIUS) }),
  );
  const friends = bots.slice(0, 3);
  const crowd = bots.slice(3);
  for (const q of [...friends, ...crowd.slice(0, 2)]) q.item = q.carried = 'bow';
  let shopAt = w.findLand(rng, center, 5, 9);
  for (let i = 0; i < 60 && w.obstaclesNear(shopAt, 2).length; i++) shopAt = w.findLand(rng, center, 5, 9);
  sim.placeShack('vehicles', shopAt, heading(sub(center, shopAt)), friends[0]);
  sim.addZeppelin(center, 0, me);
  const targets = new Map<number, Vec2>();
  const shoot = (p: Player, at: Vec2, y?: number) => {
    p.input.aim = p.input.face = heading(sub(at, p.pos));
    p.input.aimDist = dist(at, p.pos);
    p.input.aimY = y;
    p.input.use = true;
  };
  return {
    me,
    look: heading(sub(shopAt, center)),
    step() {
      const mine = sim.aloft(me);
      for (const p of friends) {
        p.input = emptyInput();
        if (p.ghost) continue;
        if (p.ride) {
          // Down again when you go down; one who got the wheel waits for you below.
          if (p.ride.phase === 'riding' && (sim.aloft(p) !== mine || p.ride.seat === 'driver')) p.input.mount = true;
          const near = crowd.filter((q) => !q.ghost && dist(q.pos, p.pos) < 35).sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos))[0];
          if (near) shoot(p, near.pos);
          continue;
        }
        if (mine && sim.boardableZeppelin(p)?.zeppelin === mine) p.input.mount = true;
        else if (dist(me.pos, p.pos) > 1.8) p.input.move = norm(sub(me.pos, p.pos));
      }
      for (const [i, q] of crowd.entries()) {
        q.input = emptyInput();
        const at = targets.get(q.id);
        if (!at || dist(q.pos, at) < 1 || rng.next() < 0.002) targets.set(q.id, w.findLand(rng, center, 4, BIKE_RADIUS));
        else q.input.move = scale(norm(sub(at, q.pos)), 0.6);
        // (They keep aiming until the arrow is off.)
        if (i < 2 && mine && (q.action || (dist(mine.pos, q.pos) < 35 && (sim.time + i * 2) % FLAK_EVERY < 0.1))) shoot(q, mine.pos, mine.y + HULL_UP);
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
