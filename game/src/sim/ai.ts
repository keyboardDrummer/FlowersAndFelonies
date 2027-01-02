import {
  Call,
  GuildCaptains,
  RALLY_NEAR,
  RALLY_RANGE,
} from './captaincy';
import { CHALLENGE_BALL_TEAM, CHALLENGE_HERD_TEAM } from './challenge';

import {
  add,
  angleDiff,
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
  within,
} from './math';
import {
  ARROW_SPEED,
  Ball,
  BALL_CATCH_HEIGHT,
  BALL_GRAVITY,
  BALL_PASS_DIST,
  BALL_REACH,
  BALL_SERVE_RANGE,
  BALL_TOUCH_RADIUS,
  BallField,
  BLOOM_RADIUS,
  CrowdedPlace,
  DroppedWeapon,
  emptyInput,
  EventType,
  GolfCourse,
  JUMP_GRAVITY,
  JUMP_MIN_HEIGHT,
  JUMP_SPEED,
  PACK_RANGE,
  PICK_RANGE,
  Pigeon,
  pigeonAt,
  Player,
  PLAYER_RADIUS,
  PlayerInput,
  QuestKind,
  ShootGame,
  ShootSpot,
  Sim,
  SLING_COOLDOWN,
  SLING_DRAW,
  SNEAK_SPEED,
  SPOT_SECONDS,
  STEAL_COOLDOWN,
  STEAL_RANGE,
  SURVIVAL_CALL_RANGE,
  SURVIVAL_RANGE,
  SWORD_ARC,
  SWORD_FINISHER_RANGE,
  SWORD_LUNGE,
  SWORD_RANGE,
  SWORD_WINDUP,
  Totem,
  TOTEM_RANGE,
  TotemKind,
  TotemMemory,
  VOLLEY_WINDOW,
} from './sim';
import { BoneBot } from './boneBot';
import { Decorator } from './decorator';
import { decorSpec } from './decorations';
import { settle } from './layout';
import { bestShop, Keeper } from './keepers';
import { DroveOrder, Drovers } from './drover';
import { Hunters, HuntMove } from './hunter';
import { Forager } from './forager';
import { Golfer } from './golfer';
import { Kiter } from './kiter';
import { HovelLead } from './hovels';
import { StableLead } from './stables';
import { Mason, MasonLead } from './mason';
import { WolfGuard } from './wolfGuard';
import { Wolf, WOLF_LENGTH, WOLF_SIGHT } from './wolves';
import { BIKE_REACH, BIKE_TOP } from './bike';
import { Carter } from './carter';
import { Trader } from './trader';
import {
  DEFEND_CHASE,
  DEFEND_SIGHT,
  DEFEND_WISH,
  HOME_RANGE,
  HORN_CLOSE,
  NEIGHBOUR_COST,
  PACK_ENOUGH,
  PACK_JOIN,
  PACK_PURSE,
  PACK_WAIT,
  PackLead,
  type Raid,
  RAID_ABREAST,
  RAID_REACH,
  RAID_SIGHT,
} from './raids';
import { NavGrid } from './nav';
import { Emote, EMOTE_SECONDS } from './emotes';
import { Manners } from './manners';
import {
  seekCost,
  SeekKind,
  SENSE_COST,
  senseMax,
  sprintSpeed,
  WALK_SPEED,
} from './skills';
import { COSMETICS } from './cosmetics';
import {
  ownsTrack,
  STATIONS,
  track,
  TRACKS,
} from './tracks';
import {
  BLOCK_ARC,
  GRAB_RANGE,
  hasShield,
  killsDeer,
  shotStats,
  Weapon,
  weaponClass,
  WEAPONS,
  weaponSpec,
} from './weapons';
import type { Zone } from './zones';
import { closestOn, wallMiddle, WallPiece } from './walls';
import { bootSpec } from './boots';
import {
  hitsLeft,
  HORN_RANGE,
  isShop,
  REVIVER_REACH,
  Shack,
  SHACK_COST,
  SHACK_RANGE,
  shackBody,
  shackFor,
  ShackKind,
  shackRadius,
  shackSpec,
} from './shacks';
import { priceAt, priceMin } from './shops';
import type { RitualKind } from './sim';
import { GONDOLA_RAIL } from './zeppelin';
import {
  CROWN_HUNT,
  CROWN_REACH,
  CROWN_ROOM,
  CROWN_SPOT_SECONDS,
  CROWN_STEAL_RANGE,
  CrownSpot,
} from './crown';
import {
  alive,
  Deer,
  DEER_AWARE,
  DEER_SIGHT,
  herdMiddle,
  widestGap,
} from './herding';
import {
  Contract,
  CONTRACT_RANGE,
  contractCost,
  ContractOrder,
  protectShare,
} from './contracts';
import {
  stormPos,
  STORMS,
  STRIKE_RADIUS,
  STRIKE_WARNING,
} from './storm';

// ---- personality ---------------------------------------------------------------

export interface Personality {
  /** 0 (peaceful) .. 1 (aggressive): how much it likes fighting and taking. */
  aggression: number;
  /** 0 (soloist) .. 1 (team player): how much it likes playing with others, and for them. */
  teamwork: number;
  /** 0 (plain) .. 1 (creative): how much it likes making things pretty (see decorator.ts). It says nothing about how it plays. */
  creativity: number;
  /** Sprints even close to flowers, so it tramples some. */
  careless?: boolean;
  /** 0..1: how quick its reactions are (keep-up jumps). */
  reflex?: number;
  /** 0..1: chance to sneak into hiding when it spots a devil. Left out: its aggression decides (see CAUTION). */
  caution?: number;
}

/** Whether a bot plays with others: a pack hunter or a socialite, not a lone wolf, a hermit or an artist. */
export const isTeamPlayer = (p: Personality): boolean => p.teamwork >= 0.5;
const isAggressive = (p: Personality): boolean => p.aggression >= 0.5;
export const isCreative = (p: Personality): boolean => p.creativity >= 0.5;

/**
 * The types of bots: corners of the three axes. Every bot sits near one of them. Not every corner has a type: the only creative
 * one is the artist, a hermit who decorates.
 */
export type BotType = 'lone wolf' | 'pack hunter' | 'hermit' | 'socialite' | 'artist';
export const BOT_TYPES: Record<BotType, Pick<Personality, 'aggression' | 'teamwork' | 'creativity'>> = {
  'lone wolf': { aggression: 1, teamwork: 0, creativity: 0 },
  'pack hunter': { aggression: 1, teamwork: 1, creativity: 0 },
  hermit: { aggression: 0, teamwork: 0, creativity: 0 },
  socialite: { aggression: 0, teamwork: 1, creativity: 0 },
  artist: { aggression: 0, teamwork: 0, creativity: 1 },
};
/** The type a bot is closest to. */
export const botType = (p: Personality): BotType =>
  isAggressive(p) ? (isTeamPlayer(p) ? 'pack hunter' : 'lone wolf') : isTeamPlayer(p) ? 'socialite' : isCreative(p) ? 'artist' : 'hermit';

/** A number at both ends of the teamwork axis, or the same for both. */
type AlongTeamwork = number | { solo: number; team: number };
/**
 * How a behaviour depends on the personality: its value at the ends of one axis, or at the four corners of aggression and teamwork.
 * Every bot gets a value in between (see lean).
 */
export type Lean = AlongTeamwork | { peaceful: AlongTeamwork; aggressive: AlongTeamwork } | { plain: number; creative: number };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The value of a behaviour for this personality. */
export function lean(l: Lean, p: Personality): number {
  if (typeof l === 'number') return l;
  if ('solo' in l) return mix(l.solo, l.team, p.teamwork);
  if ('plain' in l) return mix(l.plain, l.creative, p.creativity);
  return mix(lean(l.peaceful, p), lean(l.aggressive, p), p.aggression);
}

/** The chance per think (5 a second) that a bot answers a human's open call for a duel. They call for none themselves, nor answer each other: what one wins the other loses, so on average it only costs time. */
export const DUEL_ANSWER: Lean = { peaceful: 0.003, aggressive: { solo: 0.015, team: 0.008 } };
/** The chance a bot that sees nobles being gathered goes to join it (one roll per gathering). */
export const SURVIVAL_JOIN: Lean = { solo: 0.45, team: 0.8 };
/** The chance a free bot joins a gang to hunt a group of nobles (one roll per group). */
export const GANG_WISH: Lean = { peaceful: { solo: 0.1, team: 0.3 }, aggressive: { solo: 0.45, team: 0.7 } };
/** Gangs recruit bots this close to where the nobles were last known to be. */
const GANG_RECRUIT_RANGE = 100;
/** A gang gathers this far from the nobles, out of their sight, until it outnumbers them. */
const GANG_RALLY_DIST = 28;
/** Members this close to the rally point count as there. */
const GANG_RALLY_NEAR = 14;
/** A gang that has waited this long attacks if it at least matches the nobles' numbers. */
const GANG_PATIENCE = 90;
/** What a gang knows about a group goes cold after this long. */
const GANG_INTEL_SECONDS = 40;
/** A noble runs from anyone who comes this close: it gains nothing by fighting. */
const SURVIVOR_FLEE = 12;
/** Followers keep this close to their group's leader. */
const SURVIVOR_FOLLOW = 3.5;
/** With fewer taxpayers than this around, the leader of a group of nobles heads for the nearest village, up to this far from it. */
const NOBLE_CROWD = 4;
const NOBLE_KEEP = 40;

/**
 * Bots band together to hunt a group of nobles: a gang gathers at a rally point near
 * where the nobles were last seen, and attacks once it outnumbers them (or has
 * waited long enough to at least match them). What one member sees, all know.
 */
export interface Gang {
  group: string;
  members: Set<number>;
  /** Where the nobles were last seen, by any member or when they lit up. */
  intel: { pos: Vec2; t: number } | null;
  rally: Vec2 | null;
  /** Where the nobles were when the rally point was chosen. */
  rallyFor: Vec2 | null;
  attacking: boolean;
  since: number;
}
/** A herding team: no fewer than it takes to surround a deer, and no more than this. */
export const TEAM_MIN = 3;
const TEAM_MAX = 5;
/** Socialites with a weapon that kills deer, for every herd (see armHunter). */
const HUNTERS = 2;
/** In a mixed world a devil or an angel goes after someone in another square only when they are this close (meters). */
const BORDER_CHASE = 15;
/** Socialites this close to each other can form a team. */
const TEAM_RANGE = 162;
/** Everyone this close to the meeting point: the team is complete and goes looking. Who is not there after TEAM_WAIT is left behind. */
const TEAM_NEAR = 12;
const TEAM_WAIT = 45;
/** A team that finds no herd, or kills nothing, for this long breaks up. */
const TEAM_PATIENCE = 150;
/** A lone wolf goes after someone who angered it for this long (seconds) at most, and gives up on them this far away (meters). */
const RAGE_SECONDS = 20;
const RAGE_RANGE = 35;
/** After a team, a bot plays other games for this long (seconds). */
const TEAM_REST = 60;
/** A searching team walks side by side, this far apart (meters), to see more of the land. */
const TEAM_ABREAST = 22;
/** A member of a team invites a human this close (meters) to come along, and the same human at most this often (seconds). */
const INVITE_RANGE = 20;
/** A socialite alone at a keep-up post calls out to humans from further off, as they come to where it stands. */
const BALL_INVITE_RANGE = 30;
export const INVITE_EVERY = 60;
/** They have this long (seconds) to come over. Two socialites with an invitation out wait for the answer: with the human they are three. */
const INVITE_WAIT = 20;
/** Whoever comes this close (meters) joins. They have left again when they are further than GUEST_LOST from the team. */
const GUEST_NEAR = 8;
const GUEST_LOST = 35;
/** Two socialites this close to each other (meters) can ask a human to be the third. */
const PAIR_RANGE = 40;
/** The circle a team makes around a herd before it closes in: just too far off to scare it. */
const TEAM_RING = DEER_SIGHT + 4;
/** It closes in once no gap in the circle is wider than this (radians): a little less than a deer needs. */
const TEAM_GAP = 2.4;
/** The same in a challenge (see challenge.ts). */
const TEAM_GAP_HARD = 1.85;
/** A bot shoots at a deer from this close (meters): too close for it to dodge. */
const HERD_SHOT = 4.5;
/** Around a cornered deer the team draws the circle in to this far (meters), and pounces once everyone is within TEAM_POUNCE. */
const TEAM_TIGHT = 3;
const TEAM_POUNCE = 5;

/**
 * Socialites (the cooperative bots) look each other up to herd deer: they gather, search the land together, make a circle around the herd
 * they find, and close in from all sides at once. What one member sees, all know. A human close to the
 * herd counts as part of the circle: the bots take the other sides.
 */
export interface HerdTeam {
  /** The strip of the world it herds in: that of its members. */
  strip: number;
  members: Set<number>;
  /** Humans who took up an invitation: they count as part of the team, but go where they like. */
  guests: Set<number>;
  /** Humans invited: when, and how far they were from the bot that asked. */
  invited: Map<number, { t: number; d: number }>;
  phase: 'gather' | 'search' | 'ring' | 'close';
  /** Where it gathers, or where it is searching. */
  at: Vec2;
  /** When the gathering, or the hunt since the last kill, started. */
  since: number;
  /** The herd it is after, and where it was last seen. */
  intel: { herd: number; pos: Vec2; t: number } | null;
  /** Where it searched already, oldest first. */
  searched: Vec2[];
  /** What each member does now: where it goes, and the deer it goes for. */
  orders: Map<number, { to: Vec2; sprint: boolean; deer?: number }>;
}

/**
 * In a duel, a bot only counts its opponent as seen this close (bots otherwise see
 * anyone who does not sneak): further away it needs the compass ritual, like a human.
 */
const DUEL_SIGHT = 60;
/** A herding team keeps away from so many of the places where it searched last. */
const TEAM_REMEMBERS = 16;
/** A bot goes looking where it last saw or sensed its opponent, for this long. */
const DUEL_TRAIL_SECONDS = 25;
/** An angel with no devil in sight performs the devil finding ritual at most this often (seconds). */
const DEVIL_RITUAL_EVERY = 20;
/** How keen an armed bot is to buy a better weapon at a shack, rolled once per life. */
export const ARM_WISH: Lean = { peaceful: 0.15, aggressive: 0.6 };
/**
 * How keen a bot with only the slingshot is to buy a weapon at all, rolled once per life. One that does not keeps
 * playing pigeon shoots, which take the slingshot. (On a quest to kill, it always is.)
 */
export const ARM_WISH_UNARMED: Lean = { peaceful: 0.35, aggressive: 0.9 };
/** What it likes to buy, and how much: lone wolves weapons for up close and the crossbow, the others the longbow or the shield, and the aggressive ones also the sword and shield. */
const ARM_LIKES: Partial<Record<Weapon, Lean>> = {
  spear: { peaceful: 0, aggressive: { solo: 1, team: 0 } },
  axe: { peaceful: 0, aggressive: { solo: 1, team: 0 } },
  crossbow: { peaceful: 0, aggressive: { solo: 1, team: 0 } },
  longbow: { peaceful: 1, aggressive: { solo: 0, team: 1 } },
  shield: { peaceful: 1, aggressive: { solo: 0, team: 1 } },
  swordShield: { peaceful: 0, aggressive: 1 },
};
/** It does not count as liking a weapon it likes less than this: a lone wolf with a little team spirit buys no shields. */
const ARM_LIKES_MIN = 0.5;
/** The weapons this personality likes to buy, with how much. */
export function weaponsLiked(p: Personality): { weapon: Weapon; liking: number }[] {
  return (Object.entries(ARM_LIKES) as [Weapon, Lean][])
    .map(([weapon, l]) => ({ weapon, liking: lean(l, p) }))
    .filter((x) => x.liking >= ARM_LIKES_MIN);
}
/** It buys only with this many times the price in coins (it keeps some for clothes), unless it has only the slingshot. */
const ARM_RESERVE = 3;
/** It walks at most this far to a shack for a better weapon, and gives up after ARM_PATIENCE seconds. */
const ARM_DETOUR = 60;
const ARM_PATIENCE = 25;
/** An unarmed bot goes for a dropped weapon at most this far away. */
const DROP_SIGHT = 30;
/** The chance a bot with only the slingshot stuns someone it meets in a fight (one roll per opponent): that helps whoever comes to kill them. */
export const STUN_WISH: Lean = { peaceful: 0.5, aggressive: 1 };
/** A bot builds a shack only with this many times its cost in coins (team players sooner: it is there for everyone)... */
export const BUILD_RESERVE: Lean = { solo: 1.7, team: 1.1 };
/** ...at most this often (seconds), and not this close to one of the same kind. */
const BUILD_EVERY = 60;
export const BUILD_SPREAD = 60;
/** How many shacks of a kind, built by players, are enough for a game this big in this zone. */
export const enoughShacks = (kind: ShackKind, players: number, zone: Zone) => Math.max(1, Math.round(players / (zone.playersPer?.[kind] ?? shackSpec(kind).playersPer)));
/**
 * Bots build up to what is enough, but are slow to replace a shack that is lost: they leave its place open for this long
 * (seconds), about what an average player needs to earn one. So humans slowly take over, by filling the gap before a bot does.
 */
export const REBUILD_WAIT = 180;
/** A ghost goes to a revival totem that a player built from this far at most (meters), and counts each coin it costs as this many meters more. */
export const REVIVER_WALK = 80;
const METERS_A_COIN = 2;
/** How many decorations a bot likes to have standing. (Those who are not creative put down none: see Decorator.) */
export const DECOR_WISH: Lean = { plain: 0, creative: 40 };
/** The boots bots buy. */
const BOT_BOOTS = 'runner';
/** Seconds it tries to reach a cobbler (on top of the walk) before giving up for a while. */
const SHOE_PATIENCE = 25;
/** It goes for boots when a cobbler is at most this far (meters): no treks across the map. */
const SHOE_DETOUR = 80;
/** A devil goes for a shack this close, unless someone to kill is at least this close. */
const WRECK_RANGE = 60;
/** Every hit that a building still takes is worth this many meters of walking to a devil who chooses one: about what it takes. */
const HIT_COST = 3;
const WRECK_IGNORE = 10;
/** To a devil a shop behind a closed gate counts as this much further away (meters): about as long as the gate takes to break. */
const BREAK_IN_COST = 60;
/** To a devil, someone with nothing to take counts as this much further away (meters), and someone with half of what it can take half that. */
const POOR_COST = 20;

/** How keen a ghost bot is to take revenge on its killer, rolled once per death. */
export const REVENGE_WISH: Lean = { peaceful: 0.4, aggressive: 0.85 };

/** A ghost bot visits a shop when it is roughly on the way to a revival totem: at most this many meters out of its way. */
const SHOP_DETOUR = 30;
/** And gives up on shopping after this long. */
const SHOP_PATIENCE = 20;
/** A living bot that is a little idle (see wantsToShop) visits a market at most this far (meters)... */
const SHOP_STROLL = 80;
/** ...at most this often (seconds)... */
const SHOP_EVERY = 120;
/** ...and buys only what costs at most this part of its coins, keeping enough for boots. (A ghost spends freely.) */
const SHOP_SHARE = 1 / 3;

/**
 * AI players.
 *
 * Bots play by the same rules as the human: they only know about flowers they
 * can see (Sight) or sense (Sixth sense), only know the totems they found
 * themselves (seen, or sensed with the finding spell), they move with the same speeds and
 * stamina, and they act only through the same PlayerInput a keyboard produces.
 */
/**
 * What a bot likes best. It still goes for whatever earns coins closest by,
 * but its favourite counts as this much closer: a lone wolf walks a bit further
 * for a devil totem, yet skips one that is really far away.
 *
 * How the types differ is made up; how much all of them like each game is trained on coins (npm run train:bots), so that
 * they go where people who want coins would go. Train again after changing what a game pays.
 */
export const PREFERENCE = {
  // Gathering flowers is quiet work: hermits like it most.
  hunt: { peaceful: { solo: 2.5, team: 1.9 }, aggressive: 1.7 },
  // A pigeon shoot is about aim, which the aggressive like a little more.
  shoot: { peaceful: 1.9, aggressive: 2 },
  // Hiding and seeking with the crown: every player for themselves, and sneaking suits hermits.
  // (It leaves so little that training all but wrote it off.)
  crown: { peaceful: { solo: 0.084, team: 0.063 }, aggressive: { solo: 0.084, team: 0.073 } },
  // Golf is a race that takes a good aim, and everyone plays for themselves in company.
  golf: { peaceful: 4.7, aggressive: 5.1 },
  // Keep-up is team play.
  ball: { solo: 1.3, team: 2.7 },
  // Devil quests pay well, so everyone likes them a bit; lone wolves love them.
  devil: { peaceful: 1.6, aggressive: { solo: 4.2, team: 2.6 } },
  // An angel protects others.
  angel: { peaceful: { solo: 1.3, team: 1.9 }, aggressive: { solo: 1.3, team: 2.8 } },
  // Picking pockets is a loner's trade, and most of all a lone wolf's.
  thief: { peaceful: { solo: 0.9, team: 0.34 }, aggressive: { solo: 1.1, team: 0.34 } },
  // Nobility is long and safest in numbers.
  survival: { solo: 1.1, team: 2.4 },
  /** Going after a killer for someone else: for those who help and can fight. */
  law: { peaceful: { solo: 0.46, team: 1.2 }, aggressive: { solo: 1.2, team: 2.8 } },
} satisfies Record<string, Lean>;

/** Chance that it hides from a devil it spots unless its own caution is set. */
export const CAUTION: Lean = { peaceful: 0.7, aggressive: 0.3 };
/** Chance that it cares for a mushroom it sees (one roll per mushroom, see forager.ts): that is a game for yourself.
 * Not too high, because many bots pass by each one, and people should find some too. */
export const MUSHROOM_WISH: Lean = { solo: 0.4, team: 0.15 };

/** Where a bot last saw (or heard) another player, and how they were moving. */
interface Sighting {
  pos: Vec2;
  vel: Vec2;
  t: number;
}

/**
 * A devil looking for someone it lost sight of. It goes to where they vanished,
 * then checks the places a sneaker would hide (bushes, then trees, then open
 * ground along the way they were going), in a circle that widens as the trail
 * gets colder. Wherever it has been, it has looked.
 */
interface Search {
  target: number;
  /** The time of the sighting this search started from. */
  since: number;
  from: Vec2;
  /** Which way they were going when last seen, if they were moving. */
  dir: Vec2 | null;
  /** Points the devil walked through: open ground close to them has been looked at. */
  looked: Vec2[];
  /** Hiding places the devil stood and stared at. */
  checked: Vec2[];
  spot: SearchSpot | null;
  /** Since when the devil has been staring at the current spot. */
  staring: number | null;
}

interface SearchSpot {
  pos: Vec2;
  /** Seen to be empty once the devil comes this close. */
  r: number;
  /**
   * A hiding place: walking by is not enough, since a hidden sneaker is spotted only by
   * looking right at them for a while. The devil stops there and stares.
   */
  stare?: boolean;
}

/** A trail goes cold: a bot forgets someone it has not seen or heard for this long. */
const MEMORY_SECONDS = 25;
/** How far off a bot hears what someone does. */
const NOISE: Partial<Record<EventType, number>> = {
  swing: 25,
  shoot: 20,
  draw: 12,
  sling: 15,
  pick: 8,
  trample: 12,
  flush: 25,
};
/** A devil stares at a hiding place from this close. */
const STARE_FROM = 8;
/** A search covers how far a sneaker could have gone, up to this. */
const SEARCH_MAX_RADIUS = 26;
/** Bots notice someone armed this close, and may hide. */
const HIDE_ALERT = 22;
/** They come out once the armed player is this far, or out of sight for HIDE_CALM_SECONDS. */
const HIDE_CLEAR = 32;
const HIDE_CALM_SECONDS = 6;
/** Found in hiding: run for it. */
const HIDE_FOUND = 3.5;
const FLEE_SECONDS = 3;
/** How long bots take to see a lightning mark under them and run (seconds): some are too slow, now and then. */
const STRIKE_REACTION_MIN = 0.15;
const STRIKE_REACTION_MAX = 0.6;
// ---- tactics against bows ---
/** With a blade and no shield, a bot starts sneaking up on someone with a bow or crossbow from this far (or from their range, if that is less). */
export const STALK_FROM = 32;
/** From this close it stops sneaking and rushes them: they have no time to draw. */
const STALK_RUSH = 4.5;
/** Someone who has kept facing it this long (seconds) has noticed it: sneaking is no use any more. */
const STALK_NOTICED = 1.5;
/** It sneaks up for at most this long (seconds) before it just goes for them. */
const STALK_PATIENCE = 25;
/** Someone who looks within this angle (radians) of a bot is looking at it. */
const LOOKS_AT = 0.3;
/** Running at a drawn bow it zigzags: this far off the straight line (radians), turning after this long (seconds). */
const WEAVE_ANGLE = 0.75;
const WEAVE_MIN = 0.3;
const WEAVE_MAX = 0.7;
/** How long a bot takes to see that someone draws or swings at it, and raise its shield (seconds). */
const GUARD_REACTION = 0.2;
/** It raises its shield for an arrow that is this close to landing (seconds). */
const GUARD_ARROW = 0.6;
// ---- picking pockets ---
/** On a thief's quest it looks for a pocket this often (seconds), rests this long after a try, and gives up on someone after this long. */
const STEAL_LOOK = 1;
const STEAL_REST = 3;
const STEAL_PATIENCE = 25;
/** From this far it picks someone, and lets them go when they are further than this and the half of it again. */
const STEAL_SIGHT = 24;
/** Someone with less than this to take is not worth it. */
const STEAL_WORTH = 20;
/** It starts to sneak this far from them. */
const STEAL_SNEAK = 14;
/** A bot in sprint boots goes for lightning glass this close. */
const GLASS_SEEK = 15;

/** Where a bot is headed for coins. */
type Goal =
  /** Picking flowers, or looking for them. Clued: it had an idea where they are, so without one it thinks again. */
  | { kind: 'hunt'; clued: boolean }
  | { kind: 'shoot'; spot: ShootSpot; gameId: number | null }
  | { kind: 'totem'; totem: Totem }
  | { kind: 'ball'; field: BallField }
  | { kind: 'crown'; spot: CrownSpot; id: number }
  /** The hole is the one it went for: it may stay for the next. */
  | { kind: 'golf'; course: GolfCourse; hole: number };

/** The crowd key of a goal: f for picking flowers, s<arena id> for a shoot spot, b<arena id> for a keep-up field, c<id> for a coin magnet, g<id> for a golf course, t<id> for a totem. */
const goalKey = (g: Goal) =>
  g.kind === 'hunt' ? 'f' : g.kind === 'shoot' ? `s${g.spot.arena.id}` : g.kind === 'ball' ? `b${g.field.arena.id}` : g.kind === 'crown' ? `c${g.id}` : g.kind === 'golf' ? `g${g.course.id}` : `t${g.totem.id}`;

/** A bot shoots pigeons from about this far: close enough to aim, far enough not to startle them. */
const SHOOT_NEAR = 8;
const SHOOT_FAR = 13;
/** How far a bot fires at a bird in flight. */
const SHOOT_FLYING_MAX = 18;
/** How far off a bot may aim, to the side (radians) at a perched pigeon and at one in flight, and up or down (m). */
const SHOOT_ERROR_PERCHED = 0.11;
// A bird in flight is a wild guess for a bot: it nearly always misses.
const SHOOT_ERROR_FLYING = 0.45;
const SHOOT_ERROR_HEIGHT = 0.6;
const SHOOT_ERROR_HEIGHT_FLYING = 2.5;
/** A bot waits for the pigeons to sit in the trees; only once in this many landings does it try one still in flight. */
const FLYING_TRY = 0.1;
/** A bot hears a flock of pigeons this far off (they are loud), and goes to it. */
const HEAR_FLOCK = 45;
/** A team player calls a volley this far ahead (s), so the others in on it can aim; it lets go within the slack of the call. */
const VOLLEY_CALL = 1.0;
const VOLLEY_SLACK = 0.1;
/** Which bot aims at a pigeon, and when it last did. */
const aimedAt = new WeakMap<Pigeon, { by: number; t: number }>();
/** The volley called at each flock, shared by the bots hunting it. */
const volleys = new WeakMap<ShootGame, { at: number }>();
/** A bot takes up to this long (s) to line up its next shot once the slingshot is ready again. */
const SHOOT_PAUSE = 0.8;
/** With someone in its line of fire for this long (s), a bot tries another pigeon, and leaves this one alone for a while (s). */
const BLOCKED_PATIENCE = 1;
const BLOCKED_SKIP = 8;

/** A bot alone at a keep-up field with no ball gives up after this long. */
const LONELY_SECONDS = 8;
/** How far off (m) a bot with Sight 0 may guess where a keep-up ball comes down. */
export const KEEPUP_JUDGE_ERROR = 1.6;
/** The share of a bot's misjudgement left when the ball is about to come down. */
export const KEEPUP_REREAD = 0.6;
/** How much earlier than the last possible moment a bot with sharp reflexes jumps (seconds, on top of a little chance). */
export const KEEPUP_JUMP_MARGIN = 0.06;

type Mode = 'bull' | 'herd' | 'drive' | 'mushroom' | 'steal' | 'hunt' | 'totem' | 'devil' | 'angel' | 'ghost' | 'range' | 'shoot' | 'ball' | 'crown' | 'golf' | 'hide' | 'survive' | 'gang' | 'arm' | 'shoe' | 'shop' | 'keep' | 'kite' | 'decorate' | 'contract' | 'guard' | 'mark' | 'defend' | 'carry' | 'cart' | 'bandit' | 'wall' | 'wolves';

// ---- contracts players make for each other (see contracts.ts) ---------------------------

/**
 * What a bot offers whoever protects its shop, in zones with many devils: there a new shop earns its builder back only if it
 * stands about twice as long as it does unprotected (see balanceGuide.md).
 */
export const BOT_PROTECT = { pay: 50, stake: 200, minutes: 3, limit: 1 };
/** Bots pay for protection with at least this many devil totems around. With fewer, a shop lasts long enough: it would only cost them. */
const PROTECT_DEVILS = 3;
/** What a bot puts on the head of its killer, when it did not swear revenge, and the chance that it does. */
export const BOT_BOUNTY = { pay: 150, minutes: 5, limit: 0 };
export const BOUNTY_WISH: Lean = { peaceful: 0.25, aggressive: 0.1 };
/** The fines there are to collect (coins) at which a law totem counts as its liking says, and how many times closer it gets at most when there are more. */
const LAW_PULL = 300;
const LAW_PULL_MAX = 4;
/** A bot with coins to spare makes a contract: it keeps this many. */
const CONTRACT_RESERVE = 50;
/** From this far a bot notices the sign of a contract. */
const CONTRACT_SIGHT = 50;
/** The chance that a bot likes to protect, or to kill for coins: one roll per contract. */
export const PROTECT_WISH: Lean = { peaceful: { solo: 0.25, team: 0.6 }, aggressive: { solo: 0.4, team: 0.8 } };
export const HITMAN_WISH: Lean = { peaceful: 0.05, aggressive: 0.7 };
/** A bot protects only for at least this much a minute, after what it expects to lose: standing guard, it earns little else. */
const PROTECT_WAGE = 20;
/** How likely it thinks something it protects goes down, each minute. */
const PROTECT_RISK = 0.15;
/** A bounty of less is not worth its while. */
const BOUNTY_MIN = 60;
/** A protector stays this close to what it protects. */
const GUARD_LEASH = 16;
/** Where a danger was seen or heard this long ago is worth a look. */
const GUARD_TRAIL_SECONDS = 8;

/** A bot forgets where flowers were after this long: the bloom has moved on. */
const CLUE_SECONDS = 40;
/** From this far it notices that someone is picking flowers. */
const PICKER_SEEN = 40;
/** Looking for flowers without an idea where they are counts as a walk this long when choosing what to do. */
const SEARCH_COST = 75;
/** A game with this many players (counting those on their way) is full: a bot not in it already looks for something else. */
export const FULL = { crown: 8, golf: 8, ball: 6, shoot: 5 };
/** Looking for the crown, a bot expects whoever it saw running with it to be this much further on. */
const CROWN_AHEAD = 12;
/** ...and runs straight to where it was seen less than this long ago. */
const CROWN_FRESH = 6;
/** Looking for the crown, a bot circles a bush at this distance. */
const CROWN_CIRCLE = 2.6;
/** With the crown on, a bot runs for it when someone who sees it comes this close, ... */
const CROWN_FLEE = 11;
/** ... and otherwise hides about this far from someone with coins. */
const CROWN_PREY = 6;
/** ...and every next hiding place is at least this far. */
const CROWN_MOVE = 8;
/** ...and at most this far. */
const CROWN_RUN = 32;
/** A bloom grows enough for about this many players, the bot itself included (see FLOWER_GROW_SECONDS). */
export const BLOOM_COMFORT = 4;
/** In a bloom more crowded than that, a bot looks this often (s) whether there is something better to do. */
const CROWDED_RETHINK = 10;
/** In a crowded bloom each player over the comfortable number counts as this many meters of walking: more than at a game, since a bot only counts those it sees. */
const BLOOM_CROWD_COST = 50;
/** At a crowded keep-up field, each player over the comfortable number counts as this many meters of walking. */
const CROWD_COST = 25;
/**
 * A bloom has no end, so a bot gets its fill of picking: every second of it makes flowers count as this much
 * further away (meters), up to a maximum. It wears off as fast while it does something else.
 */
const FILL_PER_SECOND = 0.7;
const FILL_MAX = 80;
const THINK_INTERVAL = 0.2;
/** How often a bot reconsiders where to go. */
/** A bot keeps its goal until it is gone or done; this is only a safety net against getting stuck on one. */
const GOAL_MAX_HOLD = 60;
/** How much a bot's taste varies from one choice to the next (costs are scaled by e^±this). */
const GOAL_WHIM = 0.6;

/**
 * What a bot is out to do: its quest, otherwise its duel. A duel runs next to any quest for
 * players, but a bot keeps it simple: in a duel it takes on nothing else.
 */
function questOf(p: Player): QuestKind | 'duel' | undefined {
  return p.quest?.kind ?? (p.duel ? 'duel' : undefined);
}

/** Whether something in hand can kill: a blade or a bow, not the slingshot or a shield. */
export const killer = killsDeer;

/** Whether a bot has a quest or a duel on its hands. */
function busy(p: Player): boolean {
  return !!p.quest || !!p.duel;
}

export class BotBrain {
  mode: Mode = 'hunt';
  /** Flowers this bot knows about: seen or sensed. */
  readonly known = new Map<number, Vec2>();
  targetFlower: number | null = null;
  waypoint: { pos: Vec2; until: number } | null = null;
  /** How much it has had its fill of picking flowers for now (meters, see FILL_PER_SECOND). */
  private fill = 0;
  /** Where it last saw flowers, or someone picking them (forgotten when it gets old). */
  clue: { pos: Vec2; t: number } | null = null;
  /** The strip of a mixed world it looks for games and flowers in. Undefined in a world of one zone. */
  home: number | undefined;
  /** Where it is headed for coins. */
  goal: Goal | null = null;
  /** How much it likes each game; scripts/train-bots.mjs gives every bot its own, to find out what pays. */
  likes: Record<keyof typeof PREFERENCE, Lean> = PREFERENCE;
  private goalTimer = 0;
  /** When it may next consider leaving a crowded bloom. */
  private crowdedAt = 0;
  private retarget = true;
  private sprintUntil = 0;
  /** Totems this bot found: seen, or reached with the finding spell. */
  readonly totems = new TotemMemory();
  /** The revival totem a ghost is walking to. */
  reviveTarget: number | null = null;
  /** Where that totem was when the ghost set off for it, to tell whether it ran out meanwhile. */
  private headedTo: { id: number; pos: Vec2 } | null = null;
  /** Totems this ghost walked to that were used up (or gone) before it got there. */
  private wastedTrips = 0;
  private wasGhost = false;
  /** Whether it could have sworn revenge when it last died: not on a devil, nor as a devil on an angel, or after a duel. */
  private grudge = false;
  /** Told when this bot comes back to life: how many revival totems it walked to, the last one included (set by the director). */
  onRevived: (trips: number) => void = () => {};
  /** Whether this ghost has been shopping already (or decided not to), until it is alive again. */
  private shopped = false;
  /** Alive: when it may think of going to a market again. */
  private nextShopAt: number;
  /** The market it walks to, what it buys there, and until when it tries. */
  private shopTarget: { shop: Shack; item: string; until: number } | null = null;
  /** Whether it wants a weapon from a shack: one roll per life and per weapon carried. */
  private armRoll: { key: string; wants: boolean } | null = null;
  /** The life (death count) in which it last carried a weapon. */
  private armedLife = -1;
  /** A weapon on the ground it goes to pick up, and those it gave up on. */
  private dropTarget: DroppedWeapon | null = null;
  private readonly skipDrops = new Set<number>();
  private armTarget: { shack: Shack; item: Weapon; until: number } | null = null;
  /** The cobbler it walks to for new boots, and until when it tries. */
  private shoeTarget: { shack: Shack; until: number } | null = null;
  /** After giving up on a cobbler: not again before this time. */
  private shoeAgainAt = 0;
  /** A shack to build this tick, and when it may think about building again. */
  private buildWanted: ShackKind | null = null;
  private nextBuildAt: number;
  /** Runs the shops it built, and builds in villages. */
  readonly keeper: Keeper;
  /** Remembers the mushrooms it found, and picks them when they are ripe. */
  readonly forager: Forager;
  /** Flies kites at storms, with others. */
  readonly kiter: Kiter;
  /** Brings crates of goods from town to town, and robs those who do. */
  readonly carter: Carter;
  readonly trader: Trader;
  readonly golfer: Golfer;
  /** Builds the walls of its town, with others, and turns the gates. */
  readonly mason: Mason;
  /** Decorates, if it is creative. */
  readonly decorator: Decorator;
  /** Plays the bone curse, as a skeleton or as someone who sees one. */
  readonly bones: BoneBot;
  /** A finding spell to cast this tick. */
  private castSeek: SeekKind | null = null;
  /** Where a ghost that knows no revival totem roams meanwhile. */
  private roam: Vec2 | null = null;
  /** Where the captain of its guild called everyone to, for a while (set by captaincy.ts). */
  rally: Call | undefined;
  /** How many others are at or headed for a place (set by the director). */
  crowd: (key: string, self: BotBrain) => number = () => 0;
  /** The kinds of shack there are too few of, the scarcest first (set by the director). */
  shortages: () => ShackKind[] = () => [];
  /** Tells the director at once that this bot builds one, so no other does too (set by the director). */
  onBuild: (kind: ShackKind) => void = () => {};
  /** Which towns get walls: the same for all bots of a game. */
  masonLead!: () => MasonLead;
  hovelLead!: () => HovelLead;
  /** Whether a shop of this kind was lost around here a short while ago: its place is open to players first. */
  leftOpen: (kind: ShackKind, at: Vec2) => boolean = () => false;
  stableLead!: () => StableLead;
  /** Tells the director at once where this bot now heads, so bots choosing at the same moment do not all flock to one spot. */
  headsFor: (from: Goal | null, to: Goal | null) => void = () => {};
  /** Whether someone plays keep-up at a field: a human there, or a bot that has it as its goal (set by the director). */
  playsAt: (q: Player, f: BallField) => boolean = (q, f) => within(q.pos, f.arena.center, f.arena.radius + 4);
  /** A ritual to start this tick (it then keeps still until the ritual is done). */
  private ritualWanted: RitualKind | null = null;
  /** When it last performed the devil finding ritual (an angel with no devil in sight does, now and then). */
  private devilRitualAt = -Infinity;
  /** Where it last saw or sensed its duel opponent or its killer. */
  private foeTrail: { pos: Vec2; t: number } | null = null;
  /** Whether this ghost wants revenge on its killer: one roll per death (keyed by the death count). */
  private revengeRoll: { deaths: number; wants: boolean } | null = null;
  /** Someone's contract it walks to, to take it, and until when it tries. */
  private contractErrand: { contract: number; until: number } | null = null;
  /** One roll per contract it saw the sign of: whether it cares for it. */
  private readonly contractRolls = new Map<number, boolean>();
  /** The life (death count) for which it decided whether to put a bounty on its killer. */
  private bountyRolled = 0;
  /** A contract to make this tick. */
  private contractWanted: ContractOrder | null = null;
  /** Whether bots make and take contracts for each other (set by the director). */
  makesContracts: () => boolean = () => true;
  /** Play only this kind of game (a playtest). */
  only: 'hunt' | 'crown' | 'golf' | null = null;
  /** Looking for the crown: the trail it follows (by when that was), where it looked, and what it looks into now, since when, circling which way. */
  private crownHunt: { id: number; since: number; looked: Vec2[]; at: Vec2 | null; from: number | null; way: number } | null = null;
  /** With the crown on: where it goes to hide, the glint it chose that after, and when it moves on. */
  private crownPlan: { id: number; hideout: Vec2; glint: number; run: boolean; leaveAt: number | null } | null = null;
  /** Who it is after during a quest. */
  targetPlayer: number | null = null;
  /** The gang it hunts a group of nobles with (set by the director). */
  gang: Gang | null = null;
  /** The raid its pack of devils is on (set by the pack lead). */
  raid: Raid | null = null;
  /** A devil it chases away from its village, and until when; and whom it decided to go after, or not. */
  private enemy: { id: number; until: number } | null = null;
  /** The devil totem it waits at for others, since when, and when it last stood there. */
  private waiting: { totem: number; since: number; seen: number } | null = null;
  private readonly defendRolls = new Map<string, boolean>();
  /** The team it herds deer with (set by the director), and until when it does not join another. */
  team: HerdTeam | null = null;
  /** What it does to drive cattle (set by the drovers of the director). */
  driving: DroveOrder | null = null;
  /** What it does to hunt a bull, with someone on a bike (set by the hunters of the director). */
  hunting: ((input: PlayerInput) => HuntMove) | null = null;
  teamRestUntil = 0;
  /** It is off to buy a bow, to hunt deer with. */
  buysForHunt = false;
  /** What it does about wolves, and the one it fights now. */
  readonly wolfGuard: WolfGuard;
  private fightsWolf: Wolf | null = null;
  /** One roll per gathering seen: whether to join it. */
  private joinRolls = new Map<string, boolean>();
  /** Where it last saw or heard each other player (forgotten when the trail goes cold). */
  readonly sightings = new Map<number, Sighting>();
  private heardSeq = 0;
  /** A devil's search for someone it lost sight of. */
  search: Search | null = null;
  /** The nearest threat it can see (a devil, or someone out for revenge on it), refreshed when it thinks. */
  private alert: Player | null = null;
  /** Hiding from a threat: from whom, and the spot it sneaks to. */
  hiding: { from: number; spot: Vec2; inBush: boolean } | null = null;
  private fleeUntil = 0;
  /** The human it asked to come play keep-up at a field: it waits there for them until then (set by the director). */
  askedToPlay: { id: number; field: BallField; until: number } | null = null;
  /** Whether there is a human near an empty keep-up field to ask along (set by the director). */
  couldAsk: (f: BallField) => boolean = () => false;
  /** An emoji to show, to whom, and until when it turns to them. */
  private shows: { emote: Emote | null; to: number; until: number } | null = null;
  /** Someone who angered it, whom it is out to kill until then. */
  rage: { id: number; until: number; place: CrowdedPlace } | null = null;
  /** Someone it shoots a stone at to drive them off, and whether it is drawing for that now. */
  private stoneFor: { id: number; until: number; drawing: boolean } | null = null;
  /** One roll per devil quest: whether to hide from it. */
  private hideRolls = new Map<string, boolean>();
  /** One roll per opponent: whether it stuns them when it has only the slingshot. */
  private stunRoll: { id: number; wants: boolean } | null = null;
  /** The pigeon it is after during a shoot, and where it stands to shoot it. */
  targetPigeon: number | null = null;
  private stand: { pigeon: number; at: Vec2; from: Vec2 } | null = null;
  private scoutTree: number | null = null;
  /** For the pigeons' latest landing (flock id and when it scattered): whether it tries one still in flight. */
  private flyingRoll: { landing: string; tries: boolean } | null = null;
  /** Drawing at a pigeon that took off: it lowers the slingshot when the draw ends. */
  private holdingFire = false;
  /** This shot's aiming error (heading and height), drawn when the bot pulls back the slingshot. */
  private aimError = { yaw: 0, y: 0 };
  /** When it has lined up its next slingshot shot. */
  private nextShotAt = 0;
  /** Since when someone has been in its line of fire. */
  private blockedSince: number | null = null;
  /** Pigeons it gave up on for now (no clear shot), until the given time. */
  private skip = new Map<number, number>();
  /** How long it has been alone at a keep-up field with nobody to pass to. */
  private lonely = 0;
  private thinkTimer = 0;
  private stuckTimer = 0;
  private lastPos: Vec2;
  private detour: { pos: Vec2; until: number } | null = null;
  private strafe = 1;
  /** Whether it fights with some thought: sneaks up on bows, zigzags, shields itself (off: to measure what that does). */
  tactics = true;
  /** Someone with a bow it sneaks up on: since when, and since when they have been looking at it. */
  private stalk: { id: number; since: number; last: number; lookedAt: number | null } | null = null;
  /** The attack it last tried to shield itself from: whose, when it last saw it coming, and whether it is in time for it. */
  private guardRoll: { by: number; last: number; up: boolean } | null = null;
  /** Until when it runs to this side while zigzagging. */
  private weaveUntil = 0;
  /** Current route from the path finder. */
  path: Vec2[] | null = null;
  /** It goes along a road, so it does not cut corners. */
  private onRoad = false;
  private pathGoal: Vec2 = v(0, 0);
  private pathTime = -99;

  constructor(
    readonly sim: Sim,
    readonly player: Player,
    readonly personality: Personality,
    private readonly rng: Rng,
    private readonly nav: NavGrid,
  ) {
    this.lastPos = { ...player.pos };
    // Spread the thinking over time, so a hundred bots do not all plan in the same frame.
    this.thinkTimer = rng.range(0, THINK_INTERVAL);
    this.goalTimer = 0;
    this.nextBuildAt = sim.time + rng.range(0, BUILD_EVERY);
    this.nextShopAt = sim.time + rng.range(0, SHOP_EVERY);
    this.keeper = new Keeper(this, new Rng(player.id * 7919 + 3));
    this.forager = new Forager(this, new Rng(player.id * 6151 + 11), lean(MUSHROOM_WISH, this.personality));
    this.kiter = new Kiter(this, new Rng(player.id * 7907 + 5));
    this.carter = new Carter(this, new Rng(player.id * 7867 + 17));
    this.trader = new Trader(this, new Rng(player.id * 7877 + 9));
    this.mason = new Mason(this);
    this.golfer = new Golfer(this, new Rng(player.id * 7883 + 11));
    this.decorator = new Decorator(this, new Rng(player.id * 7901 + 7));
    this.wolfGuard = new WolfGuard(this, new Rng(player.id * 7919 + 23));
    this.bones = new BoneBot(this, new Rng(player.id * 7873 + 13));
  }

  update(dt: number) {
    const p = this.player;
    const input = emptyInput();
    this.buildWanted = null; // (left over if something came up: by now another bot may have built it)

    this.thinkTimer -= dt;
    if (p.bones) {
      this.haunt(input);
      return;
    }
    if (this.thinkTimer <= 0) {
      this.thinkTimer = THINK_INTERVAL;
      this.perceive();
      this.bones.look();
      this.forager.look();
      this.checkStuck();
      this.maybeAnswerDuel();
      this.maybeJoinSurvival();
      this.maybeBuild();
      this.maybeContract();
      this.lookForContracts();
      this.retarget = true;
    }
    this.goalTimer -= dt;
    // A bolt is about to land here: get away first, whatever else it was doing.
    if (this.dodgeLightning(input) || this.stormHabit(input)) {
      p.input = input;
      return;
    }
    if (this.minds(input) || this.mindsWolves(input)) {
      p.input = input;
      return;
    }
    this.fill = Math.min(FILL_MAX, Math.max(0, this.fill + (this.mode === 'hunt' && this.known.size ? dt : -dt) * FILL_PER_SECOND));

    if (this.ritualWanted || p.ritual) {
      // Keep still for the ritual; if danger shows up meanwhile, give it up and carry on.
      if (!this.alert) {
        if (this.ritualWanted && this.sim.canRitual(p, this.ritualWanted)) input.ritual = this.ritualWanted;
        this.ritualWanted = null;
        if (input.ritual || p.ritual) {
          p.input = input;
          return;
        }
      }
      this.ritualWanted = null;
    }
    this.mode = this.chooseMode();
    const fights = this.mode === 'bull' || this.mode === 'ghost' || this.mode === 'devil' || this.mode === 'angel' || this.mode === 'survive' || this.mode === 'gang' || this.mode === 'guard' || this.mode === 'mark' || this.mode === 'defend' || this.mode === 'bandit' || this.mode === 'wolves';
    if (!fights && this.takeCover(input)) {
      this.mode = 'hide';
      // On foot it is faster, and harder to see.
      if (this.carter.riding) this.carter.getOff(input);
    }
    const foe = this.rageTarget();
    if (foe && p.crate === null) this.engage(input, foe);
    else switch (this.mode) {
      case 'hide':
        break;
      case 'ghost':
        this.revive(input);
        break;
      case 'contract':
        this.goTakeContract(input);
        break;
      case 'guard':
        this.guard(input);
        break;
      case 'mark':
        this.pursue(input);
        break;
      case 'defend':
        this.defend(input);
        break;
      case 'arm':
        this.goArm(input);
        break;
      case 'shoe':
        this.goShoe(input);
        break;
      case 'keep': {
        const to = this.keeper.work(input);
        if (to) this.moveTo(input, to, false);
        break;
      }
      case 'decorate': {
        const to = this.decorator.work(input);
        if (to) this.moveTo(input, to, false);
        break;
      }
      case 'kite': {
        const to = this.kiter.work(input);
        if (to) this.moveTo(input, to, dist(p.pos, to) > 20 && p.stamina > 1.5);
        break;
      }
      case 'wall': {
        const to = this.mason.work(input);
        if (to) this.moveTo(input, to, dist(p.pos, to) > 15 && p.stamina > (this.mason.hurries ? 0.3 : 1.5));
        break;
      }
      case 'carry': {
        const to = this.trader.work(input);
        if (to) this.moveTo(input, to, p.crate === null && dist(p.pos, to) > 15 && p.stamina > 1.5);
        break;
      }
      case 'cart': {
        const to = this.carter.work(input);
        if (to) this.moveTo(input, to, !p.ride && dist(p.pos, to) > 15 && p.stamina > 1.5);
        break;
      }
      case 'wolves': {
        const to = this.wolfGuard.post();
        if (to && dist(p.pos, to) > 1) this.moveTo(input, to, dist(p.pos, to) > 6 && p.stamina > 1);
        break;
      }
      case 'bandit':
        this.engage(input, this.trader.mark!);
        break;
      case 'shop':
        this.goToMarket(input);
        break;
      case 'totem':
        this.goToTotem(input);
        break;
      case 'devil':
        this.devil(input);
        break;
      case 'angel':
        this.angel(input);
        break;
      case 'survive':
        this.survive(input);
        break;
      case 'gang':
        this.huntSurvivors(input);
        break;
      case 'bull':
        this.chaseBull(input);
        break;
      case 'drive':
        if (dist(p.pos, this.driving!.to) > 0.6) this.moveTo(input, this.driving!.to, this.driving!.sprint);
        break;
      case 'herd':
        this.herd(input);
        break;
      case 'mushroom':
        this.chaseMushroom(input);
        break;
      case 'steal':
        this.pickPocket(input);
        break;
      case 'hunt':
        this.hunt(input);
        break;
      case 'ball':
        this.keepUp(input, dt);
        break;
      case 'crown':
        this.playCrown(input);
        break;
      case 'golf': {
        const g = this.goal as { course: GolfCourse };
        const to = this.golfer.work(input, g.course);
        // It is a race: it runs to its ball.
        if (to) this.moveTo(input, to, dist(p.pos, to) > 6 && p.stamina > 1);
        break;
      }
      case 'range':
        this.goToRange(input);
        break;
      case 'shoot':
        this.shoot(input);
        break;
    }
    this.sling(input);
    if (this.shows) {
      const to = this.sim.player(this.shows.to);
      if (!to || this.sim.time > this.shows.until) this.shows = null;
      else {
        if (this.shows.emote) input.emote = this.shows.emote;
        this.shows.emote = null;
        // It turns to whom it means, unless it has to look elsewhere for what it does.
        if (input.face === undefined && !p.action) input.face = heading(sub(to.pos, p.pos));
      }
    }
    if (this.contractWanted) {
      input.contract = this.contractWanted;
      this.contractWanted = null;
    }
    if (this.castSeek) {
      input.seek = this.castSeek;
      this.castSeek = null;
    }
    if (this.buildWanted) {
      // Its front faces the builder.
      input.build = { kind: this.buildWanted, turn: p.facing + Math.PI };
      this.buildWanted = null;
    }
    p.input = input;
  }

  /** Under the bone curse: it goes after people, whatever it was doing before. */
  private haunt(input: PlayerInput) {
    const p = this.player;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = THINK_INTERVAL;
      this.checkStuck();
    }
    if (this.goal) {
      this.headsFor(this.goal, null);
      this.goal = null;
    }
    this.rage = this.stoneFor = this.hiding = this.shows = this.alert = null;
    const to = this.bones.haunt(input);
    if (to) this.moveTo(input, to, false);
    p.input = input;
  }

  /** A skeleton close by: fight it, keep it off or run, or let it come. Returns whether it does something about it. */
  private minds(input: PlayerInput): boolean {
    const p = this.player;
    const move = p.ghost ? null : this.bones.react();
    if (!move) return false;
    this.ritualWanted = null;
    this.stoneFor = null;
    // A crate is in the way of all of that: down with it, for now. And so is a wagon.
    if (this.carter.riding) {
      this.carter.getOff(input);
      return true;
    }
    if (p.crate !== null) {
      this.trader.putDown(input);
      return true;
    }
    if (move.do === 'fight' && weaponClass(p.item) === 'blade') {
      // It comes by itself: stand ready, facing it, and swing in time.
      input.face = input.aim = heading(sub(move.foe.pos, p.pos));
      input.use = !this.mateInTheWay(move.foe) && this.bones.swings(move.foe);
    } else if (move.do === 'fight') this.engage(input, move.foe);
    else if (move.do === 'join') {
      input.face = heading(sub(move.foe.pos, p.pos));
      if (dist(p.pos, move.foe.pos) < 6) this.steer(input, move.foe.pos, false);
    } else {
      this.steer(input, move.to, p.stamina > 0.3);
      if (move.do === 'shield') {
        input.block = true;
        input.hold = true;
        input.use = p.item === 'shield' && !p.action && this.sim.time >= p.readyAt;
        input.aim = input.face = heading(sub(move.foe.pos, p.pos));
      }
    }
    return true;
  }

  /** Wolves close by, or one that has someone in its teeth: fight, or run. Returns whether it does something about it. */
  private mindsWolves(input: PlayerInput): boolean {
    const p = this.player;
    const move = this.wolfGuard.react();
    this.fightsWolf = null;
    if (!move) return false;
    this.ritualWanted = null;
    this.stoneFor = null;
    if (this.carter.riding) {
      this.carter.getOff(input);
      return true;
    }
    if (p.crate !== null) {
      this.trader.putDown(input);
      return true;
    }
    if (move.do === 'run') this.steer(input, move.to, p.stamina > 0.3);
    else if (move.do === 'shield') {
      input.block = input.hold = true;
      input.use = !p.action && this.sim.time >= p.readyAt;
      input.aim = input.face = heading(sub(move.wolf.pos, p.pos));
    } else this.fightWolf(input, move.wolf);
    return true;
  }

  /** Goes for a wolf with the weapon in its hands, or the slingshot. One that comes for it, it waits for with its blade ready. */
  private fightWolf(input: PlayerInput, w: Wolf) {
    const { sim, player: p } = this;
    this.fightsWolf = w;
    const d = dist(p.pos, w.pos);
    const blade = weaponClass(p.item) === 'blade';
    const strike = weaponSpec(p.item)?.strike;
    const shot = shotStats(p.item);
    // Where it is when the blow lands.
    const lead = add(w.pos, scale(w.vel, blade ? (strike?.windup ?? SWORD_WINDUP) : d / shot.speed + (p.action ? 0 : shot.draw)));
    const aim = heading(sub(lead, p.pos)) + this.rng.range(-0.06, 0.06);
    const blocked = this.mateInTheWay(w);
    input.face = aim;
    if (p.action) {
      // A drawn bow cannot be put away: with a friend in the line it turns away from them.
      input.aim = !blade && blocked ? this.emptyWay(aim) : aim;
      input.aimDist = !blade && blocked ? 0 : dist(p.pos, lead);
      return;
    }
    const clear = !sim.wallBetween(p.pos, w.pos) && (blade || this.nav.clearLine(p.pos, w.pos, sim.closedGates()));
    const reach = blade ? (strike?.range ?? SWORD_RANGE) + WOLF_LENGTH + (strike?.lunge ?? SWORD_LUNGE) * 0.5 : p.item === 'slingshot' ? WOLF_SIGHT : shot.maxRange * 0.6;
    const there = dist(p.pos, lead) <= reach && !(strike?.minRange && dist(p.pos, lead) < strike.minRange);
    if (clear && there && !blocked && sim.time >= p.readyAt) {
      input.use = true;
      input.aim = aim;
      input.aimDist = dist(p.pos, lead);
      return;
    }
    const comes = w.prey === p.id && w.state === 'run';
    if (comes && !blade && d < 5) this.steer(input, sim.awayFrom(p, [w]), p.stamina > 0.3);
    else if (comes && blade && d < 7) return;
    else if (!there || !clear) this.moveTo(input, w.pos, d > 5 && p.stamina > 0.5);
    else if (blocked) input.move = scale(v(Math.cos(aim), -Math.sin(aim)), this.strafe);
  }

  /** Shows a human an emoji, and turns to them for a moment. */
  show(emote: Emote, to: Player) {
    this.shows = { emote, to: to.id, until: this.sim.time + EMOTE_SECONDS - 1 };
  }

  /** Whether it is the kind to mind that h joins a crowd, sees them, and has nothing more pressing to do than playing there. */
  canScold(h: Player): boolean {
    const p = this.player;
    return (
      isAggressive(this.personality) && !p.ghost && !p.ride && !busy(p) && !p.ritual && !this.gang && !this.hiding && !this.alert &&
      ['hunt', 'ball', 'range', 'shoot', 'crown', 'golf'].includes(this.mode) && this.sim.canSeePlayer(p, h)
    );
  }

  /** Has it go and kill h, who joined a full place, with the weapon it carries. */
  attack(h: Player, place: CrowdedPlace) {
    this.show('angry', h);
    this.rage = { id: h.id, until: this.sim.time + RAGE_SECONDS, place };
  }

  /** Up in a zeppelin, where only a shot gets to them. */
  private outOfReach(q: Player): boolean {
    return (!!this.sim.aloft(q) && weaponClass(this.player.item) !== 'bow') || !this.sim.canGetTo(this.player, q.pos);
  }

  /** Whoever it is out to kill in anger now, if it still can. */
  private rageTarget(): Player | undefined {
    if (!this.rage) return undefined;
    const { sim, player: p } = this;
    const q = sim.player(this.rage.id);
    const over =
      !q || q.ghost || p.ghost || p.ride || busy(p) || this.hiding || this.alert || !killer(p.item) || sim.time > this.rage.until ||
      !within(q.pos, p.pos, RAGE_RANGE) || !sim.canSeePlayer(p, q);
    if (!over) return q;
    this.rage = null;
    return undefined;
  }

  /** Has it shoot one stone at h, if it has a clear shot. Returns whether it will. */
  slingAt(h: Player): boolean {
    if (this.stoneFor || !this.clearStone(h)) return false;
    this.stoneFor = { id: h.id, until: this.sim.time + 3, drawing: false };
    return true;
  }

  /** Nothing and nobody in the way of a stone at q. */
  private clearStone(q: Player): boolean {
    const p = this.player;
    if (!this.nav.clearLine(p.pos, q.pos, this.sim.closedGates())) return false;
    const to = sub(q.pos, p.pos);
    const d = len(to);
    const dir = norm(to);
    return !this.sim.players.some((o) => {
      if (o === p || o === q || o.ghost) return false;
      const rel = sub(o.pos, p.pos);
      const along = rel.x * dir.x + rel.z * dir.z;
      return along > 0 && along < d && Math.abs(rel.x * dir.z - rel.z * dir.x) < 1;
    });
  }

  /** The stone it shoots to drive someone off: it stands still to draw, and then goes on with what it was doing. */
  private sling(input: PlayerInput) {
    const s = this.stoneFor;
    if (!s) return;
    const { sim, player: p } = this;
    const q = sim.player(s.id);
    if (!q || q.ghost || p.item !== 'slingshot' || (s.drawing ? !p.action : sim.time > s.until || !this.canScold(q))) {
      this.stoneFor = null;
      return;
    }
    // A shot at a pigeon under way goes first.
    if (!s.drawing && (p.action || sim.time < p.readyAt || !this.clearStone(q))) return;
    const lead = add(q.pos, scale(q.vel, dist(p.pos, q.pos) / shotStats('slingshot').speed));
    input.move = v(0, 0);
    input.interact = false;
    input.jump = false;
    input.sneak = false;
    input.use = !s.drawing;
    input.holdFire = false;
    input.aim = input.face = heading(sub(lead, p.pos));
    input.aimDist = dist(p.pos, lead);
    input.aimY = undefined;
    s.drawing = true;
  }

  /** Runs from a lightning mark close by, once it has noticed it. Returns whether it does. */
  private dodgeLightning(input: PlayerInput): boolean {
    const p = this.player;
    if (p.ghost) return false;
    const strike = this.sim.strikeNear(p.pos, STRIKE_RADIUS + 1.5);
    // Its reaction time comes from its id, so it takes nothing from the random numbers.
    const reaction = STRIKE_REACTION_MIN + ((p.id * 0.6180339887) % 1) * (STRIKE_REACTION_MAX - STRIKE_REACTION_MIN);
    if (!strike || this.sim.time < strike.at - STRIKE_WARNING + reaction) return false;
    const away = sub(p.pos, strike.pos);
    const dir = len(away) > 0.1 ? norm(away) : fromHeading(p.facing);
    this.steer(input, add(p.pos, scale(dir, 6)), true);
    return true;
  }

  /**
   * Under a storm: in sprint boots it goes for the lightning glass close by (not where a bolt is marked); in any other
   * boots it slides on the wet ground and cannot dodge, so it walks out from under the cloud. Returns whether it does.
   */
  private stormHabit(input: PlayerInput): boolean {
    const p = this.player;
    const sim = this.sim;
    if (p.ghost || p.ride) return false;
    if (p.boots === 'sprint') {
      let best: Vec2 | null = null;
      let bestD = GLASS_SEEK;
      for (const g of sim.glass) {
        const d = dist(p.pos, g.pos);
        if (d < bestD && !sim.strikeNear(g.pos, STRIKE_RADIUS + 1)) {
          best = g.pos;
          bestD = d;
        }
      }
      if (!best) return false;
      this.steer(input, best, false);
      return true;
    }
    const storm = sim.stormOver(p.pos);
    if (!storm) return false;
    const c = stormPos(storm, sim.time);
    const away = sub(p.pos, c);
    const dir = len(away) > 0.1 ? norm(away) : fromHeading(p.facing);
    this.steer(input, add(c, scale(dir, STORMS[storm.kind].radius + 4)), false);
    return true;
  }

  /**
   * A bot with coins to spare and no quest (or a long angel's quest) builds a shack where it happens to be, if there are
   * too few of that kind (see AIDirector.countShacks) and none is near.
   */
  private maybeBuild() {
    const sim = this.sim;
    const p = this.player;
    if (sim.world.zoneAt(p.pos).villages) {
      if (!p.ghost && !p.crown && !p.duel && !p.quest && !this.shooting && this.freeForErrand()) this.keeper.look(this.shortages(), lean(BUILD_RESERVE, this.personality));
      return;
    }
    if (sim.time < this.nextBuildAt || p.coins < SHACK_COST * lean(BUILD_RESERVE, this.personality) || p.duel || (p.quest && p.quest.kind !== 'angel') || p.ghost || p.crown || this.shooting) return;
    const clear = (k: ShackKind, at: Vec2) => !sim.shacks.some((s) => s.kind === k && s.owner >= 0 && dist(s.pos, at) < BUILD_SPREAD);
    const kinds = this.shortages().filter((k) => clear(k, p.pos));
    if (!kinds.length || sim.inArena(p.pos) || sim.buildProblem(p, p.facing, kinds[0])) return;
    this.orderShack(kinds[0]);
  }

  /** What it protects for someone, if anything. */
  get protecting(): Contract | undefined {
    return this.sim.contracts.length ? this.sim.contracts.find((o) => o.kind === 'protect' && o.takers.includes(this.player.id)) : undefined;
  }

  /**
   * Makes contracts for others: to protect a shop of its own, where many devils roam; and to kill whoever killed it, now and then,
   * if it came back without swearing revenge. (No hard feelings when there was none to swear: a devil only did its quest.)
   */
  private maybeContract() {
    const { sim, player: p } = this;
    if (p.ghost || !this.makesContracts() || !sim.hasTotem('devil')) return;
    const order = (o: ContractOrder) => {
      if (p.coins < contractCost(o) + CONTRACT_RESERVE || sim.contractProblem(p, o)) return false;
      this.contractWanted = o;
      return true;
    };
    // (In a mixed world: where the shop is.)
    const risky = (at: Vec2) => sim.totems.filter((t) => t.kind === 'devil' && sim.world.stripAt(t.pos) === sim.world.stripAt(at)).length >= PROTECT_DEVILS;
    for (const s of sim.shacks) {
      if (s.owner !== p.id || !risky(s.pos) || !isShop(s.kind) || sim.contracts.some((o) => o.shack === s.id && o.by === p.id)) continue;
      if (order({ kind: 'protect', shack: s.id, ...BOT_PROTECT })) return;
    }
    if (p.stats.deaths === this.bountyRolled) return;
    this.bountyRolled = p.stats.deaths;
    if (p.killedBy === null || !this.grudge || p.quest?.kind === 'revenge' || this.rng.next() >= lean(BOUNTY_WISH, this.personality)) return;
    order({ kind: 'kill', target: p.killedBy, stake: 0, ...BOT_BOUNTY });
  }

  /** Whether a contract is worth its while, whoever made it: it judges the prices. To protect, by the least it gets: with every place taken. */
  private worthTaking(o: Contract): boolean {
    const { sim, player: p } = this;
    const minutes = (o.until - sim.time) / 60;
    if (minutes < 0.5) return false;
    if (o.kind === 'kill') return o.pay >= BOUNTY_MIN && this.sim.fightingPays(this.player.pos);
    const loss = o.stake * (1 - Math.exp(-PROTECT_RISK * minutes));
    return protectShare(o, o.limit) - loss / minutes >= PROTECT_WAGE && p.coins >= o.stake;
  }

  /** Whether it is free to take on someone's contract, which may ask it to fight. */
  private freeForContract(): boolean {
    const p = this.player;
    return (
      !p.ghost && !p.crown && !busy(p) && !p.ride && !this.only && !this.team && !this.gang && !this.shooting && !this.protecting &&
      this.goal?.kind !== 'totem' && killer(p.carried) && this.makesContracts()
    );
  }

  /** Notices the signs of contracts around it, and goes to take one it likes. */
  private lookForContracts() {
    const { sim, player: p } = this;
    const e = this.contractErrand;
    if (e) {
      const o = sim.contracts.find((x) => x.id === e.contract);
      if (!o || sim.time > e.until || !this.freeForContract() || !sim.openContract(p, o) || !this.worthTaking(o)) this.contractErrand = null;
      return;
    }
    if (!sim.contracts.length || !this.freeForContract()) return;
    let best: { contract: Contract; at: Vec2 } | undefined;
    for (const o of sim.contracts) {
      const seen = sim.openContract(p, o);
      if (!seen || o.target === p.id || !within(p.pos, seen.at, CONTRACT_SIGHT) || !this.worthTaking(o)) continue;
      if (!this.contractRolls.has(o.id)) {
        if (this.contractRolls.size > 50) this.contractRolls.clear();
        this.contractRolls.set(o.id, this.rng.next() < lean(o.kind === 'kill' ? HITMAN_WISH : PROTECT_WISH, this.personality));
      }
      if (this.contractRolls.get(o.id) && (!best || dist(p.pos, seen.at) < dist(p.pos, best.at))) best = seen;
    }
    if (best) this.contractErrand = { contract: best.contract.id, until: sim.time + 10 + (2 * dist(p.pos, best.at)) / WALK_SPEED };
  }

  private goTakeContract(input: PlayerInput) {
    const contract = this.sim.contracts.find((x) => x.id === this.contractErrand!.contract);
    const at = contract && this.sim.contractAt(contract);
    if (!at) return;
    if (dist(this.player.pos, at) > CONTRACT_RANGE - 1) this.moveTo(input, at, false);
    else input.takeContract = contract.id;
  }

  /**
   * Stands guard: fights whoever endangers what it protects, looks where it last saw or heard one, and otherwise stays
   * close, picking the flowers that happen to grow there.
   */
  private guard(input: PlayerInput) {
    const { sim, player: p } = this;
    const o = this.protecting!;
    const at = sim.contractAt(o);
    if (!at) return;
    let danger: Player | undefined;
    let trail: Vec2 | undefined;
    for (const q of sim.players) {
      if (q === p || !sim.endangers(q, o)) continue;
      const s = this.sightings.get(q.id);
      if (sim.canSeePlayer(p, q)) {
        if (!danger || dist(p.pos, q.pos) < dist(p.pos, danger.pos)) danger = q;
      } else if (s && sim.time - s.t < GUARD_TRAIL_SECONDS) trail = s.pos;
    }
    this.targetPlayer = danger?.id ?? null;
    if (danger) return this.engage(input, danger);
    if (trail && dist(p.pos, trail) > 2) return this.moveTo(input, trail, p.stamina > 1);
    if (!within(p.pos, at, GUARD_LEASH)) return this.moveTo(input, at, !within(p.pos, at, GUARD_LEASH * 2) && p.stamina > 1);
    if ([...this.known.values()].some((f) => within(f, at, GUARD_LEASH))) return this.hunt(input);
    const w = this.waypoint;
    if (!w || dist(p.pos, w.pos) < 2 || sim.time > w.until || !within(w.pos, at, GUARD_LEASH)) this.waypoint = { pos: sim.world.findLand(this.rng, at, 3, GUARD_LEASH * 0.7), until: sim.time + 12 };
    this.moveTo(input, this.waypoint!.pos, false);
  }

  /** Whether it goes after someone it is paid to kill now: it sees them, has a trail to follow, or can spare the Sixth sense to find them. */
  private markAbout(): boolean {
    const { sim, player: p } = this;
    const marks = sim.marksOf(p).filter((q) => !q.ghost);
    if (!marks.length || !killer(p.item)) return false;
    if (marks.some((q) => within(p.pos, q.pos, DUEL_SIGHT) && sim.canSeePlayer(p, q))) return true;
    const t = this.foeTrail;
    return sim.foeCompasses(p).some((c) => c.kind === 'mark') || (!!t && sim.time - t.t < DUEL_TRAIL_SECONDS && dist(p.pos, t.pos) > 6) || p.senseEnergy >= senseMax(p.skills) * 0.6;
  }

  /** Whether it defends its village now: it goes for devils it sees near it, if it is up for that (one roll for each). Nobody pays for it. */
  private defends(): boolean {
    const { sim, player: p } = this;
    if (!p.village || !sim.world.zoneAt(p.pos).war || this.only || p.quest || !killer(p.item) || this.shooting || p.ride) return (this.enemy = null) !== null;
    const foe = this.enemy && sim.player(this.enemy.id);
    if (foe && !foe.ghost && foe.quest?.kind === 'devil' && sim.time < this.enemy!.until && (sim.canSeePlayer(p, foe) || this.sightings.has(foe.id))) return true;
    this.enemy = null;
    let best = DEFEND_SIGHT;
    for (const q of sim.players) {
      if (q === p || q.ghost || q.quest?.kind !== 'devil' || !within(p.pos, q.pos, best) || this.outOfReach(q) || sim.time < q.safeUntil || !sim.canSeePlayer(p, q)) continue;
      if (!sim.shacks.some((s) => s.village === p.village && within(s.pos, q.pos, HOME_RANGE)) || !this.defendRoll(`${q.id}:${q.quest.until}`)) continue;
      best = dist(p.pos, q.pos);
      this.enemy = { id: q.id, until: sim.time + DEFEND_CHASE };
    }
    return !!this.enemy || !!this.rallying() || !!this.warning();
  }

  /** Where it goes and waits for the others: the captain of its guild called, not too far away. */
  private rallying(): Vec2 | undefined {
    const c = this.rally;
    return c && within(this.player.pos, c.pos, RALLY_RANGE) && this.defendRoll(`call ${c.id}`) ? c.pos : undefined;
  }

  /** The flare it goes to look at: its village was warned from a watchtower close by, and it heard the horn. */
  private warning(): Vec2 | undefined {
    const { sim, player: p } = this;
    return sim.flares.find(
      (f) =>
        within(p.pos, f.from, HORN_RANGE) && !within(p.pos, f.pos, HORN_CLOSE) && sim.shacks.some((s) => s.village === p.village && within(s.pos, f.from, HOME_RANGE)) &&
        this.defendRoll(`horn ${f.id}`),
    )?.pos;
  }

  private defendRoll(key: string): boolean {
    let goes = this.defendRolls.get(key);
    if (goes === undefined) {
      if (this.defendRolls.size > 200) this.defendRolls.clear();
      goes = this.rng.next() < lean(DEFEND_WISH, this.personality);
      this.defendRolls.set(key, goes);
    }
    return goes;
  }

  private defend(input: PlayerInput) {
    const { sim, player: p } = this;
    const foe = this.enemy && sim.player(this.enemy.id);
    const call = foe ? undefined : this.rallying();
    const goal = foe ? undefined : (call ?? this.warning());
    // There it waits for the others, each on a side of its own.
    const side = call && add(call, scale(fromHeading(p.id * 2.4), RALLY_NEAR - 1.5));
    const spot = side && !sim.world.blocked(side) ? side : call;
    if (spot && within(p.pos, spot, 1)) return;
    if (goal) this.moveTo(input, spot ?? goal, p.stamina > 0.3 && !(call && within(p.pos, call, RALLY_NEAR)));
    if (!foe) return;
    this.targetPlayer = foe.id;
    if (sim.canSeePlayer(p, foe)) this.engage(input, foe);
    else if (this.sightings.has(foe.id)) this.searchFor(input, foe.id);
  }

  /** Marches with its pack on what it is after: not ahead of the others, together they are stronger. (Whoever is far behind comes later.) */
  private march(input: PlayerInput, r: Raid) {
    const p = this.player;
    const ahead = dist(p.pos, r.target);
    // (Nor does it wait for who is off to buy a weapon.)
    if (r.members.some((m) => m !== p && m.carried && within(m.pos, p.pos, 40) && dist(m.pos, r.target) > ahead + RAID_ABREAST)) return;
    this.moveTo(input, r.target, false);
  }

  private orderShack(kind: ShackKind) {
    this.buildWanted = kind;
    this.onBuild(kind);
    this.nextBuildAt = this.sim.time + BUILD_EVERY;
  }

  /** What shop it is off to build, in a village, if any. */
  get building(): ShackKind | undefined {
    return this.keeper.building;
  }

  /** Whether it can leave what it does for an errand. (On its way to build a shop, a totem has to wait: too few shops were ever built in Frozen Hell.) */
  private freeForErrand(): boolean {
    const g = this.goal;
    const playsBall = !this.keeper.errand && g?.kind === 'ball' && within(this.player.pos, g.field.arena.center, g.field.arena.radius);
    return !this.only && !busy(this.player) && !this.player.crown && !this.team && !this.driving && !this.hunting && !this.gang && !playsBall && (g?.kind !== 'totem' || !!this.keeper.building);
  }

  private chooseMode(): Mode {
    const p = this.player;
    if (this.wasGhost !== p.ghost) {
      // (Coming back for revenge at a judge totem is no revival totem trip.)
      if (this.wasGhost && p.quest?.kind !== 'revenge') this.onRevived(1 + this.wastedTrips);
      if (p.ghost) this.grudge = p.revengeOn !== null;
      this.wasGhost = p.ghost;
      this.wastedTrips = 0;
      this.headedTo = null;
      this.shopped = false;
      this.shopTarget = null;
    }
    if (p.ghost) {
      this.goal = null; // after reviving, choose afresh from where the revival happened
      return 'ghost';
    }
    // The coin magnet steals for as long as it keeps it: that first.
    if (p.crown && !busy(p)) return 'crown';
    // A crate in its hands: it has to get rid of that before it can do anything else.
    if (p.crate !== null) return 'carry';
    // At the reins of a wagon: it gets off first.
    if (this.carter.riding) return 'cart';
    // Out on a bike to hunt a bull; or still on one after that, and then it gets off.
    if (this.hunting || this.sim.bike(p.ride?.vehicle ?? -1)) return 'bull';
    // Driving cattle: its guild called, or it left what it was doing for it.
    if (this.driving) return 'drive';
    // Halfway a hole of golf: it plays on until its ball is in.
    if (this.golfing) return 'golf';
    // Devils near its town, and a gate that it can close.
    if (!busy(p) && !this.only && this.mason.closes()) return 'wall';
    // A bot that lost its weapon to a shield, or fancies a better one, walks to a shack that sells one.
    if (this.wantsWeapon()) return 'arm';
    // In plain shoes, with the coins: off to the nearest cobbler for boots.
    if (this.wantsBoots()) return 'shoe';
    // The quest says what to do with the weapon (an unarmed bot on a quest re-arms above, if it can pay).
    const q = questOf(p);
    if (q === 'survival') return 'survive';
    if (this.gang && (!q || q === 'devil')) return 'gang';
    if (q === 'devil' || q === 'duel' || q === 'revenge' || q === 'law') return 'devil';
    if (q === 'angel') return 'angel';
    // (Whoever it is after, or on the way to where people are.)
    if (q === 'thief') {
      this.stealing();
      return 'steal';
    }
    // What it promised to protect, or whom it is paid to kill, once it knows where they are.
    if (this.protecting) return 'guard';
    if (this.contractErrand) return 'contract';
    if (!this.shooting && this.markAbout()) return 'mark';
    if (this.defends()) return 'defend';
    // Wolves are after a stable in the neighborhood.
    if (!this.only && !this.shooting && this.wolfGuard.wants(this.freeForErrand())) return 'wolves';
    // Someone with a crate it wants, or a crate that lies there.
    if (this.trader.robs(!this.shooting && this.freeForErrand())) return 'bandit';
    if (this.trader.wants(!this.shooting && this.freeForErrand(), false)) return 'carry';
    if (this.carter.wants(!this.shooting && this.freeForErrand(), false)) return 'cart';
    // A storm near its shops, or someone at a storm who needs a hand.
    if (this.kiter.wants(!this.shooting && this.freeForErrand())) return 'kite';
    if (this.mason.wants(!this.shooting && this.freeForErrand())) return 'wall';
    if (this.keeper.busy && this.keeper.wants(!this.shooting && this.freeForErrand(), false)) return 'keep';
    if (this.decorator.busy && this.decorator.wants(!this.shooting && this.freeForErrand(), false)) return 'decorate';
    if (this.shooting) {
      const g = this.goal as { spot: ShootSpot; gameId: number | null };
      g.gameId ??= g.spot.game!.id;
      return 'shoot';
    }
    if (this.team) return 'herd';
    // A mushroom it found is about ripe: drop what it is doing and pick it, unless it is keeping a ball up.
    if (!this.only && !(this.goal?.kind === 'ball' && dist(p.pos, this.goal.field.arena.center) < this.goal.field.arena.radius) && this.forager.wants()) return 'mushroom';
    const valid = this.goalValid();
    if (valid && this.goal?.kind === 'hunt' && this.sim.time >= this.crowdedAt && this.seenAtFlowers() >= BLOOM_COMFORT) {
      this.crowdedAt = this.sim.time + CROWDED_RETHINK;
      const better = this.chooseGoal(true);
      if (better && better.kind !== 'hunt') {
        this.headsFor(this.goal, better);
        this.goal = better;
        this.goalTimer = GOAL_MAX_HOLD;
      }
    }
    let between = false;
    if (this.goalTimer <= 0 || !valid) {
      this.goalTimer = GOAL_MAX_HOLD;
      const was = this.goal;
      this.goal = this.chooseGoal(true);
      this.headsFor(was, this.goal);
      between = !was || !this.goal || goalKey(was) !== goalKey(this.goal);
      const want = this.only ? null : this.wantSeek();
      if (want) {
        // Choose again once the spell shows the way.
        this.castSeek = want;
        this.goalTimer = 0.3;
      }
    }
    if (this.wantsToShop(between)) return 'shop';
    if (this.carter.wants(this.freeForErrand(), between)) return 'cart';
    if (this.trader.wants(this.freeForErrand(), between)) return 'carry';
    if (!this.only && this.keeper.wants(this.freeForErrand(), between || (this.goal?.kind === 'hunt' && !this.clue && !this.known.size))) return 'keep';
    if (!this.only && this.decorator.wants(this.freeForErrand(), between || (this.goal?.kind === 'hunt' && !this.clue && !this.known.size))) return 'decorate';
    const g = this.goal;
    if (g?.kind === 'totem') return 'totem';
    if (g?.kind === 'ball') return 'ball';
    if (g?.kind === 'shoot') return 'range';
    if (g?.kind === 'crown') return 'crown';
    if (g?.kind === 'golf') return 'golf';
    return 'hunt';
  }

  /** Whether it is in a hole of golf: it has a ball in play, and came for that. */
  get golfing(): boolean {
    const g = this.goal;
    return g?.kind === 'golf' && !busy(this.player) && !this.player.ghost && this.golfer.ball()?.course === g.course.id;
  }

  /**
   * Whether it is playing a pigeon shoot: it went for one, is in its area now, and holds the slingshot.
   * (Bots play only with the slingshot: an arrow could kill someone. With a melee weapon nobody can play.)
   */
  get shooting(): boolean {
    const p = this.player;
    const g = this.goal;
    return !p.ghost && p.item === 'slingshot' && g?.kind === 'shoot' && !!g.spot.game && this.sim.rangeOf(p) === g.spot;
  }

  private goalValid(): boolean {
    const g = this.goal;
    if (!g) return false;
    if (g.kind === 'totem') return !busy(this.player) && this.totemPos(g.totem) !== undefined;
    if (g.kind === 'ball') return !!this.askedToPlay || this.lonely < LONELY_SECONDS;
    if (g.kind === 'crown') return g.spot.id === g.id && this.sim.hasCrown(g.spot);
    if (g.kind === 'golf') {
      const goesOn = !busy(this.player) && this.golfer.goesOn(g.course, g.hole);
      g.hole = g.course.hole;
      return goesOn;
    }
    if (g.kind === 'shoot') {
      // Bought or picked up a weapon on the way: it plays only with the slingshot.
      if (!this.sim.ranges.includes(g.spot) || this.player.carried !== null) return false;
      const shoot = g.spot.game;
      if (g.gameId === null) {
        if (shoot) g.gameId = shoot.id;
        return true;
      }
      return shoot?.id === g.gameId && !shoot.leaving && this.pigeonsLeft(shoot) > 0;
    }
    if (this.clue) g.clued = true;
    return !g.clued || this.clue !== null;
  }

  /** Whether a spot is in the part of the world it plays in (its own square of a mixed world, anywhere otherwise), and not in a town that is closed to it. */
  private atHome(at: Vec2): boolean {
    return (this.home === undefined || this.sim.world.stripAt(at) === this.home) && this.sim.canGetTo(this.player, at);
  }

  /**
   * The closest way to earn coins, with the bot's favourite counting as closer.
   * Each choice is a little whimsical, so bots do not all flock to the same place.
   */
  private chooseGoal(withTotems: boolean, withShoots = withTotems): Goal | null {
    const sim = this.sim;
    const p = this.player;
    const pref = (k: keyof typeof PREFERENCE) => lean(this.likes[k], this.personality);
    const cur = this.goal;
    if (this.only === 'hunt') return { kind: 'hunt', clued: this.clue !== null };
    if (this.only === 'crown') {
      const c = sim.crowns.filter((x) => sim.hasCrown(x)).sort((a, b) => dist(p.pos, a.known.pos) - dist(p.pos, b.known.pos))[0];
      return c ? { kind: 'crown', spot: c, id: c.id } : null;
    }
    if (this.only === 'golf') {
      const c = sim.golfCourses.filter((x) => this.golfer.canJoin(x)).sort((a, b) => dist(p.pos, a.tee) - dist(p.pos, b.tee))[0] ?? sim.golfCourses[0];
      return c ? { kind: 'golf', course: c, hole: c.hole } : null;
    }
    // Flowers: where it last saw them, or someone picking them. Without a clue it would have to go and look.
    // Every player over the comfortable number that it sees there counts as a walk: they share what the bloom grows.
    let best: Goal | null = { kind: 'hunt', clued: this.clue !== null };
    // (Undivided by how much it likes flowers: in a crowd they pay less, however much it likes them.)
    let bestCost = (((this.clue ? Math.max(0, dist(p.pos, this.clue.pos) - 10) + 5 : SEARCH_COST) + this.fill) / pref('hunt') + BLOOM_CROWD_COST * Math.max(0, this.seenAtFlowers() + 1 - BLOOM_COMFORT)) * this.whim();
    if (cur?.kind === 'hunt') bestCost *= 0.8;
    if (withTotems) {
      for (const f of sim.fields) {
        if (!this.atHome(f.arena.center)) continue;
        const d = Math.max(0, dist(p.pos, f.arena.center) - f.arena.radius);
        // Keep-up needs company: an empty field is only worth it when others come too. Too many is no fun either:
        // every player over five counts as a walk, so a crowd spreads out even from inside it.
        const others = this.crowd(`b${f.arena.id}`, this);
        if (others >= FULL.ball && !(cur?.kind === 'ball' && cur.field === f)) continue;
        let cost = (d + 5 + CROWD_COST * Math.max(0, others - 5)) / pref('ball');
        if (others === 0 && !f.balls.length && !this.couldAsk(f)) cost *= 3;
        // In a challenge two are not enough either.
        else if (others + 1 < CHALLENGE_BALL_TEAM && sim.challenged(f.arena.center)) cost *= 2;
        cost *= this.whim();
        if (cur?.kind === 'ball' && cur.field === f) cost *= 0.6;
        if (cost < bestCost) {
          bestCost = cost;
          best = { kind: 'ball', field: f };
        }
      }
    }
    if (best?.kind === 'ball' && cur !== best) this.lonely = 0;
    if (withShoots && !busy(p) && p.carried === null) {
      for (const r of sim.ranges) {
        const a = r.arena;
        // Only where a flock is now (and is not flying off).
        if (!r.game || r.game.leaving || !this.atHome(a.center)) continue;
        let cost = (Math.max(0, dist(p.pos, a.center) - a.radius) + 5) / pref('shoot');
        if (this.pigeonsLeft(r.game) <= 3) cost *= 2; // nearly gone
        const others = this.crowd(`s${a.id}`, this);
        if (others >= FULL.shoot && !(cur?.kind === 'shoot' && cur.spot === r)) continue;
        // A team player likes company there (a volley takes others); a soloist would rather have the flock to itself.
        cost *= this.teamPlayer ? 1 / (1 + 0.4 * Math.min(others, 3)) : 1 + 0.3 * others;
        cost *= this.whim();
        if (cur?.kind === 'shoot' && cur.spot === r) cost *= 0.8;
        if (cost < bestCost) {
          bestCost = cost;
          best = { kind: 'shoot', spot: r, gameId: r.game?.id ?? null };
        }
      }
    }
    if (withTotems && !busy(p)) {
      for (const c of sim.crowns) {
        if (!sim.hasCrown(c) || !this.atHome(c.known.pos)) continue;
        // It takes others to hide from: a crown draws a crowd, up to a point.
        const here = cur?.kind === 'crown' && cur.id === c.id;
        const others = this.crowd(`c${c.id}`, this);
        if (others >= FULL.crown && !here) continue;
        let cost = (Math.max(0, dist(p.pos, c.known.pos) - CROWN_ROOM) + 5) / pref('crown');
        cost *= others === 0 ? 2 : 1 / (1 + 0.4 * Math.min(others, 5));
        cost += (CROWD_COST * Math.max(0, others - 5)) / pref('crown');
        cost *= this.whim();
        if (here) cost *= 0.8;
        if (cost < bestCost) {
          bestCost = cost;
          best = { kind: 'crown', spot: c, id: c.id };
        }
      }
      for (const c of sim.golfCourses) {
        if (!this.golfer.canJoin(c) || !this.atHome(c.tee)) continue;
        const here = cur?.kind === 'golf' && cur.course === c;
        const others = this.crowd(`g${c.id}`, this);
        if (others >= FULL.golf && !here) continue;
        let cost = (dist(p.pos, c.tee) + 5) / pref('golf');
        // A race takes others, up to a point.
        cost *= 1 / (1 + 0.4 * Math.min(others, 4));
        cost += CROWD_COST * Math.max(0, others - 5);
        cost *= this.whim();
        if (here) cost *= 0.8;
        if (cost < bestCost) {
          bestCost = cost;
          best = { kind: 'golf', course: c, hole: c.hole };
        }
      }
      const devils = this.devilsAbout();
      for (const t of sim.totems) {
        if (t.kind === 'revive' || t.kind === 'judge') continue;
        const at = this.totemPos(t);
        if (!at || !this.atHome(at)) continue;
        // (Only when there is someone to hunt who can pay.)
        if (t.kind === 'law' && !(sim.canEnforce(p) && sim.outlaws(p).some((q) => sim.fineOn(q) > 0 && this.atHome(q.pos)))) continue;
        let k = pref(t.kind);
        // These quests take a weapon of your own: anything will do for an angel, a devil needs more than a shield.
        // (With a pack that others wait for it can go without: see fitsPack.)
        const gathers = this.gathers(t);
        if (!this.armedFor(t.kind) && !gathers) continue;
        if (t.kind === 'angel' && !devils) k *= 0.6; // no devils to hunt yet
        // The more there is to collect, the better the law pays; but those who hunt already share in that.
        if (t.kind === 'law') k *= Math.min(LAW_PULL_MAX, sim.outlaws(p).reduce((n, q) => n + sim.fineOn(q), 0) / LAW_PULL / (1 + sim.players.filter((q) => q.quest?.kind === 'law').length));
        let cost = (dist(p.pos, at) + 5) / k;
        if (t.kind === 'survival' || (t.kind === 'devil' && sim.world.zoneAt(at).war)) {
          // Nobility is better in company, and so is a pack of devils: others there, or on the way, make it more attractive.
          if (gathers) {
            if (!this.canMakeGathering(t) || !this.fitsPack(t)) continue;
            cost *= 0.4;
          }
          cost /= 1 + 0.3 * this.crowd(`t${t.id}`, this);
        } else {
          // Only one player gets a totem's quest: others racing for it make it a long shot.
          cost *= 1 + this.crowd(`t${t.id}`, this);
        }
        cost *= this.whim();
        if (cur?.kind === 'totem' && cur.totem === t) cost *= 0.8;
        if (cost < bestCost) {
          bestCost = cost;
          best = { kind: 'totem', totem: t };
        }
      }
    }
    return best;
  }

  /** How many others it sees around where it last knew flowers to be. */
  private seenAtFlowers(): number {
    const { sim, player: p, clue } = this;
    if (!clue) return 0;
    return sim.players.filter((q) => q !== p && !q.ghost && within(q.pos, clue.pos, BLOOM_RADIUS) && sim.inView(p, q.pos) && sim.canSeePlayer(p, q)).length;
  }

  /**
   * Where the bot believes a totem is: where its finding spell points, or where it
   * last saw it. Undefined if it does not know (anymore).
   */
  private totemPos(t: Totem): Vec2 | undefined {
    const sought = this.sim.seekTarget(this.player);
    if (sought === t && t.readyAt <= this.sim.time) return t.pos;
    return this.totems.known.get(t.id)?.pos;
  }

  private knowsTotem(kind: TotemKind) {
    for (const k of this.totems.known.values()) if (k.kind === kind) return true;
    return false;
  }

  /**
   * Cast the finding spell when the bot knows no totem it would like: a lone wolf looks
   * for a devil, a pack hunter for an angel (once there are devils), a peaceful bot now and then
   * for any. Not during a hunt: the Sixth sense is for flowers there.
   */
  /** Whether it carries what a totem's quest takes: the totem gives no weapon. */
  private armedFor(kind: Totem['kind']): boolean {
    const c = this.player.carried;
    return kind === 'devil' ? c !== null && c !== 'shield' : kind === 'angel' ? c !== null : kind !== 'law' || c !== 'shield';
  }

  private wantSeek(): SeekKind | null {
    const sim = this.sim;
    const p = this.player;
    if (busy(p) || this.shooting || p.seek || this.known.size > 0 || !this.armedFor('angel')) return null;
    const type = botType(this.personality);
    if (!sim.hasTotem('devil', 'angel', 'survival')) return null;
    let want: SeekKind =
      type === 'lone wolf' && this.armedFor('devil') && sim.hasTotem('devil') ? 'devil' : type === 'pack hunter' && this.devilsAbout() && sim.hasTotem('angel') ? 'angel' : 'any';
    if (want === 'any' ? this.knowsTotem('devil') || this.knowsTotem('angel') : this.knowsTotem(want)) return null;
    if (!isAggressive(this.personality) && this.rng.next() < 0.5) return null;
    if (p.senseEnergy < seekCost(want)) want = 'any';
    return p.senseEnergy >= seekCost(want) ? want : null;
  }

  /** Whether anyone else is on a devil's quest right now. */
  private devilsAbout(): boolean {
    return this.sim.players.some((q) => q !== this.player && !q.ghost && q.quest?.kind === 'devil');
  }

  /** Whether q is out to kill this bot: a devil, or someone on a revenge against it, their own or the law's. */
  private threat(q: Player): boolean {
    if (q.ghost || !q.quest) return false;
    return q.quest.kind === 'devil' || (q.quest.kind === 'revenge' && q.quest.foe === this.player.id) || (q.quest.kind === 'law' && this.sim.isOutlaw(this.player));
  }

  /** The chance that it hides from a threat: its own caution if it has one, otherwise by its aggression. */
  private get caution(): number {
    return this.personality.caution ?? lean(CAUTION, this.personality);
  }

  private whim() {
    return Math.exp(this.rng.range(-GOAL_WHIM, GOAL_WHIM));
  }

  /** With nobody to fight right now, a quest holder gathers flowers, or looks for them. */
  private gather(input: PlayerInput) {
    if (this.goal?.kind !== 'hunt') this.goal = { kind: 'hunt', clued: this.clue !== null };
    this.hunt(input);
  }


  // ---- keep-up -----------------------------------------------------------------

  /**
   * Keep-up: whoever may touch the ball and is nearest to where it comes down runs there
   * and turns toward someone about a pass away. Everyone else spreads out around the post.
   */
  private keepUp(input: PlayerInput, dt: number) {
    const sim = this.sim;
    const p = this.player;
    const f = (this.goal as { field: BallField }).field;
    const c = f.arena.center;
    // Teammates: those playing here, not whoever happens to walk across the field.
    const mates = sim.players.filter((q) => q !== p && !q.ghost && this.playsAt(q, f));
    const needs = sim.challenged(c) ? CHALLENGE_BALL_TEAM : 2;
    const ready = () => mates.length + 1 >= needs && mates.some((q) => within(q.pos, c, f.arena.radius) && len(q.vel) < 1.5);
    this.lonely = !f.balls.length && mates.length + 1 < needs && dist(p.pos, c) < f.arena.radius ? this.lonely + dt : 0;
    const b = this.ballFor(f);
    if (b) {
      // The guess gets better as the ball comes down, but not all the way.
      const reread = Math.max(KEEPUP_REREAD, Math.min(1, this.timeLeft(b) / 1.2));
      const spot = add(b.target, scale(this.misjudge(b), reread));
      const d = dist(p.pos, spot);
      // Sprint there, but not until the bar is empty.
      if (d > 0.25) this.moveTo(input, spot, d > 3 && p.stamina > 0.4);
      // (In a challenge not to who had it last: they cannot touch it then.)
      input.face = this.passAim(f, b.target, b.hard ? mates.filter((q) => q.id !== b.lastTouch) : mates);
      this.timeJump(input, b);
      return;
    }
    // Get another ball from the post while there are fewer than one per two players (in a challenge: three).
    const want = Math.max(1, Math.floor((mates.length + 1) / needs));
    if (f.balls.length < want && f.reserve > 0 && sim.time >= f.freeAt && ready() && this.isServer(f)) {
      const d = dist(p.pos, c);
      if (d > BALL_SERVE_RANGE - 0.6) this.moveTo(input, c, false);
      else {
        // Face away from the post, so the ball comes down in the open.
        input.face = heading(sub(p.pos, c));
        input.interact = true;
      }
      return;
    }
    if (f.balls.length) {
      // Play for the return: stand about a pass away from where the nearest ball will be caught,
      // on our side of it, so the catcher is likely to send it here.
      let near = f.balls[0];
      for (const x of f.balls) if (dist(p.pos, x.target) < dist(p.pos, near.target)) near = x;
      const away = sub(p.pos, near.target);
      const dir = len(away) > 0.5 ? norm(away) : fromHeading(p.id * 2.39996);
      const spot = add(near.target, scale(dir, BALL_PASS_DIST));
      const d = dist(p.pos, spot);
      if (d > 1) this.moveTo(input, spot, d > 6 && p.stamina > 1.5);
      input.face = heading(sub(near.pos, p.pos));
      return;
    }
    // Wait at a spot on a ring around the post: across the ring is about a pass away.
    const slot = add(c, scale(fromHeading(p.id * 2.39996), BALL_PASS_DIST / 2));
    const d = dist(p.pos, slot);
    if (d > 1) this.moveTo(input, slot, d > 20 && p.stamina > 2);
    input.face = heading(sub(c, p.pos));
  }

  /** One flight of one ball: it changes when someone touches it. */
  private static flight(b: Ball): string {
    return `${b.id}:${b.streak}:${b.lastTouch}`;
  }

  /** Seconds until a ball is down at catching height where it is headed. */
  private timeLeft(b: Ball): number {
    const ty = this.sim.world.groundAt(b.target) + BALL_CATCH_HEIGHT;
    return (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * BALL_GRAVITY * (b.y - ty)))) / BALL_GRAVITY;
  }

  /**
   * The ball this bot goes for, if any. The balls are shared out among the bots playing here:
   * the one coming down first goes to the nearest bot, the next to the nearest of the others,
   * and so on. With more than two bots, a bot without a ball of its own races another for
   * one it can get to in time, half the time. Bots never wait for a human: whoever gets there
   * first and jumps into it, catches it.
   */
  private races = new Map<string, boolean>();
  private ballFor(f: BallField): Ball | null {
    if (!f.balls.length) return null;
    const sim = this.sim;
    const p = this.player;
    const mine = shareBalls(f, sim, this.playsAt, (b) => this.timeLeft(b)).get(p.id);
    if (mine) return mine;
    const bots = sim.players.filter((q) => !q.isHuman && !q.ghost && this.playsAt(q, f)).length;
    if (bots <= 2) return null;
    if (this.races.size > 64) this.races.clear();
    for (const b of f.balls) {
      if (!sim.canTouch(p, b)) continue;
      const key = BotBrain.flight(b);
      let go = this.races.get(key);
      if (go === undefined) {
        go = dist(p.pos, b.target) / sprintSpeed(p.skills) < this.timeLeft(b) && this.rng.next() < 0.5;
        this.races.set(key, go);
      }
      if (go) return b;
    }
    return null;
  }

  /**
   * Bots judge where a ball comes down a little wrong, once per flight: sharp eyes (Sight)
   * judge better, careless bots worse. A bad enough guess misses the ball.
   */
  private judged = new Map<string, Vec2>();
  private misjudge(b: Ball): Vec2 {
    const key = BotBrain.flight(b);
    let off = this.judged.get(key);
    if (!off) {
      if (this.judged.size > 64) this.judged.clear();
      // A ball tossed out by the post, coming down just in front, is easy to judge.
      const short = b.lastTouch < 0 ? 0.25 : 1;
      const max = short * (KEEPUP_JUDGE_ERROR - 0.05 * this.player.skills.sight + (this.personality.careless ? 0.5 : 0));
      // Uniform over a disc of that radius.
      off = scale(fromHeading(this.rng.range(0, Math.PI * 2)), max * Math.sqrt(this.rng.next()));
      this.judged.set(key, off);
    }
    return off;
  }

  /**
   * Jump into the ball, a little late: bots wait for about the last moment a jump from here
   * still meets it, so they touch it low. A human who jumps in time meets it higher up and
   * steals the catch. The margin is a little random, and slow reflexes leave less of it.
   */
  private jumpPlan: { key: string; margin: number } | null = null;
  private timeJump(input: PlayerInput, b: Ball) {
    const sim = this.sim;
    const p = this.player;
    if (p.jumpY > 0 || p.jumpVy > 0 || !sim.canTouch(p, b)) return;
    if (this.timeLeft(b) > 1.2) return;
    const key = BotBrain.flight(b);
    let plan = this.jumpPlan;
    if (plan?.key !== key) {
      const reflex = this.personality.reflex ?? 0.7;
      const margin = this.rng.range(0.02, 0.08) + reflex * KEEPUP_JUMP_MARGIN;
      plan = this.jumpPlan = { key, margin };
    }
    // Go once waiting any longer than the margin would be too late.
    if (this.wouldMeet(b, 0) && !this.wouldMeet(b, plan.margin)) input.jump = true;
  }

  /** Whether a jump started this many seconds from now, from where this bot stands, would touch the ball. */
  private wouldMeet(b: Ball, delay: number): boolean {
    const p = this.player;
    const ground = this.sim.world.groundAt(p.pos);
    const r = PLAYER_RADIUS + BALL_TOUCH_RADIUS - 0.1;
    const air = (2 * JUMP_SPEED) / JUMP_GRAVITY;
    for (let j = 1 / 60; j < air; j += 1 / 60) {
      const t = delay + j;
      const jy = JUMP_SPEED * j - 0.5 * JUMP_GRAVITY * j * j;
      if (jy < JUMP_MIN_HEIGHT || b.vy - BALL_GRAVITY * t >= 0) continue;
      const above = b.y + b.vy * t - 0.5 * BALL_GRAVITY * t * t - ground - jy;
      if (above < 0.2 || above > BALL_REACH) continue;
      if (dist(p.pos, add(b.pos, scale(b.vel, t))) <= r) return true;
    }
    return false;
  }

  /** The bot nearest to the post, of those playing here without a ball to go for, gets the next ball. */
  private isServer(f: BallField): boolean {
    const me = this.player;
    const c = f.arena.center;
    const mine = dist(me.pos, c);
    const busy = shareBalls(f, this.sim, this.playsAt, (b) => this.timeLeft(b));
    return !this.sim.players.some((q) => {
      if (q === me || q.ghost || q.isHuman || busy.has(q.id) || !this.playsAt(q, f)) return false;
      const d = dist(q.pos, c);
      return d < mine || (d === mine && q.id < me.id);
    });
  }

  /** Which way to face from a point so the ball goes to someone about a pass away, with some error. */
  private passAim(f: BallField, from: Vec2, mates: Player[]): number {
    let best: Player | undefined;
    let bestScore = Infinity;
    for (const q of mates) {
      const score = Math.abs(dist(from, q.pos) - BALL_PASS_DIST) + dist(q.pos, f.arena.center) / 3;
      if (score < bestScore) {
        bestScore = score;
        best = q;
      }
    }
    const to = best ? best.pos : f.arena.center;
    const base = dist(from, to) > 0.5 ? heading(sub(to, from)) : this.rng.range(-Math.PI, Math.PI);
    const err = this.personality.careless ? 0.35 : 0.12;
    return base + this.rng.range(-err, err);
  }

  // ---- pigeon shoots ---------------------------------------------------------

  private pigeonsLeft(g: ShootGame): number {
    let n = 0;
    for (const id of g.pigeonIds) {
      const pg = this.sim.pigeon(id);
      if (pg && (pg.state === 'perched' || pg.state === 'sky' || (pg.state === 'flying' && !pg.leaving))) n++;
    }
    return n;
  }

  /** Walk into the area where a flock is: the slingshot is all it takes. */
  private goToRange(input: PlayerInput) {
    const p = this.player;
    const r = (this.goal as { spot: ShootSpot }).spot;
    const d = dist(p.pos, r.arena.center);
    // Walk, not sprint, the last stretch: sprinting scares the pigeons.
    this.moveTo(input, r.arena.center, p.stamina > 2 && d > r.arena.radius + 12);
  }

  /** Whether it hunts pigeons in volleys with others (a team player): it waits for a volley call and lets go with the rest. */
  private get teamPlayer(): boolean {
    return isTeamPlayer(this.personality);
  }

  private shoot(input: PlayerInput) {
    const sim = this.sim;
    const p = this.player;
    const r = sim.rangeOf(p) ?? sim.ranges.find((x) => x.game && dist(p.pos, x.arena.center) < x.arena.radius + 8);
    const g = r?.game;
    if (!r || !g) return; // the shoot is over: it chooses again in a moment
    let target = this.targetPigeon !== null ? sim.pigeon(this.targetPigeon) : undefined;
    // Once per landing it decides whether to try a pigeon while it is still coming down (rarely).
    const landing = `${g.id}:${g.scatterAt}`;
    if (this.flyingRoll?.landing !== landing) this.flyingRoll = { landing, tries: this.rng.next() < FLYING_TRY };
    const usable = (pg: Pigeon | undefined) =>
      !!pg && (pg.state === 'perched' || (pg.state === 'flying' && !pg.leaving && this.flyingRoll!.tries)) && sim.canSeePigeon(p, pg);
    // Drawing at a pigeon that took off meanwhile (someone else shot first): lower the slingshot, unless the stone
    // would still go with that first shot.
    if (!p.action) this.holdingFire = false;
    else if ((!target || (target.state !== 'perched' && target.state !== 'flying')) && sim.time > g.scatterAt + VOLLEY_WINDOW - 0.05) this.holdingFire = true;
    if (this.holdingFire) {
      input.holdFire = true;
      this.targetPigeon = null;
      this.scout(input, g);
      return;
    }
    // Keep the target through a draw; otherwise re-pick a few times a second.
    if (!usable(target) || (this.retarget && !p.action)) {
      this.retarget = false;
      target = this.choosePigeon(g);
    }
    this.targetPigeon = target ? target.id : null;
    if (target) aimedAt.set(target, { by: p.id, t: sim.time });
    if (!target) {
      this.scout(input, g);
      return;
    }
    const d = dist(p.pos, target.pos);
    const flying = target.state === 'flying';
    if (!flying) {
      // Find a place to shoot from: not too close, not too far, with no trunk in the way.
      const ok = d >= SHOOT_NEAR - 2 && d <= SHOOT_FAR + 3 && sim.clearShot(p.pos, target.pos);
      if (!ok) {
        const stand = this.standFor(target);
        if (!stand || dist(p.pos, stand) < 0.3) {
          // Nowhere to shoot it from (or the spot is no good after all): try another one for a while.
          this.skip.set(target.id, sim.time + 8);
          this.targetPigeon = null;
          this.scout(input, g);
          return;
        }
        const sprint = !!this.personality.careless && dist(p.pos, stand) > 12 && p.stamina > 1;
        if (dist(p.pos, stand) < 2) this.steer(input, stand, false);
        else this.moveTo(input, stand, sprint);
        return;
      }
    } else if (d > SHOOT_FLYING_MAX) {
      // Out of reach in flight: follow it to the tree it is heading for.
      const goal = target.leaving ? r.arena.center : add(target.to.pos, scale(norm(sub(p.pos, target.to.pos)), SHOOT_FAR - 2));
      if (!target.leaving && dist(p.pos, goal) < 1.5 && dist(p.pos, target.to.pos) > SHOOT_NEAR) {
        // There before the bird: creep toward its tree (creeping does not flush it) until it lands.
        input.sneak = true;
        this.steer(input, target.to.pos, false);
      } else this.moveTo(input, goal, false);
      return;
    }
    // Aim where the pigeon will be when the stone gets there.
    const release = p.action ? p.action.end : sim.time + SLING_DRAW;
    let at = pigeonAt(target, release);
    const speed = shotStats(p.item)?.speed ?? ARROW_SPEED;
    for (let k = 0; k < 2; k++) at = pigeonAt(target, release + dist(p.pos, at.pos) / speed);
    const blocked = !p.action && this.someoneInLine(at.pos);
    if (!blocked) this.blockedSince = null;
    else if (this.blockedSince === null) this.blockedSince = sim.time;
    else if (sim.time > this.blockedSince + BLOCKED_PATIENCE) {
      // They are not moving out of the way: another pigeon, or the same one from elsewhere later.
      this.blockedSince = null;
      this.skip.set(target.id, sim.time + BLOCKED_SKIP);
      this.targetPigeon = null;
      this.stand = null;
      this.scout(input, g);
      return;
    }
    let fire = !p.action && sim.time >= Math.max(p.readyAt, this.nextShotAt) && !blocked;
    if (this.teamPlayer && !p.action && sim.time >= p.readyAt) {
      // A volley: the first one ready calls it a moment ahead, and everyone in on it draws so that the stones go together.
      let call = volleys.get(g);
      if (!call || sim.time > call.at - SLING_DRAW + VOLLEY_SLACK) {
        call = { at: sim.time + VOLLEY_CALL };
        volleys.set(g, call);
      }
      const drawAt = call.at - SLING_DRAW;
      fire = sim.time >= drawAt && sim.time <= drawAt + VOLLEY_SLACK && !blocked;
    }
    if (fire) {
      // A fresh aiming error for each shot (a perched bird is the easier mark), and a moment to line up the one after.
      const spread = flying ? SHOOT_ERROR_FLYING : SHOOT_ERROR_PERCHED;
      const up = flying ? SHOOT_ERROR_HEIGHT_FLYING : SHOOT_ERROR_HEIGHT;
      this.aimError = { yaw: this.rng.range(-spread, spread), y: this.rng.range(-up, up) };
      this.nextShotAt = sim.time + SLING_COOLDOWN + this.rng.range(0, SHOOT_PAUSE);
    }
    const aim = heading(sub(at.pos, p.pos)) + this.aimError.yaw;
    input.face = aim;
    input.aimDist = dist(p.pos, at.pos);
    input.aimY = at.y + this.aimError.y;
    if (p.action) input.aim = aim;
    else if (fire) {
      input.use = true;
      input.aim = aim;
    }
  }

  /** The visible pigeon most worth a shot: close, sitting still, and not someone else's target. */
  private choosePigeon(g: ShootGame): Pigeon | undefined {
    const sim = this.sim;
    const p = this.player;
    let best: Pigeon | undefined;
    let bestScore = Infinity;
    for (const id of g.pigeonIds) {
      const pg = sim.pigeon(id);
      if (!pg || !(pg.state === 'perched' || (pg.state === 'flying' && !pg.leaving && this.flyingRoll?.tries)) || !sim.canSeePigeon(p, pg)) continue;
      if ((this.skip.get(pg.id) ?? 0) > sim.time) continue;
      const d = dist(p.pos, pg.pos);
      let score = Math.abs(d - (SHOOT_NEAR + SHOOT_FAR) / 2);
      if (pg.state === 'flying') score += d > SHOOT_FLYING_MAX ? 99 : 6;
      if (pg.id === this.targetPigeon) score -= 3;
      // Another bot is aiming at this one: better take another (in a volley, each its own pigeon).
      const aimed = aimedAt.get(pg);
      if (aimed && aimed.by !== p.id && sim.time - aimed.t < 1) score += 12;
      for (const o of sim.players) {
        if (o !== p && o.item === 'slingshot' && sim.rangeOf(o) && dist(o.pos, pg.pos) < d - 2) score += 4; // someone closer is on it
      }
      if (score < bestScore) {
        bestScore = score;
        best = pg;
      }
    }
    return best;
  }

  /** Whether someone stands in the way of a shot at this point, or not far beyond it (a stone that misses carries on, and would stun them). */
  private someoneInLine(to: Vec2): boolean {
    const p = this.player;
    const d = sub(to, p.pos);
    const l = len(d);
    if (l < 0.1) return false;
    return this.sim.players.some((o) => {
      if (o === p || o.ghost) return false;
      const rel = sub(o.pos, p.pos);
      const along = (rel.x * d.x + rel.z * d.z) / l;
      return along > 0.5 && along < l + 12 && Math.abs(rel.x * d.z - rel.z * d.x) / l < 1.2;
    });
  }

  /** A spot on open ground, 8 to 13 m from a perched pigeon, with a clear shot at it. */
  private standFor(pg: Pigeon): Vec2 | null {
    const sim = this.sim;
    const p = this.player;
    if (this.stand && this.stand.pigeon === pg.id && dist(this.stand.from, pg.pos) < 0.1) return this.stand.at;
    let best: Vec2 | null = null;
    let bestD = Infinity;
    for (let k = 0; k < 24; k++) {
      const ang = (k / 24) * Math.PI * 2;
      const r = k % 2 ? SHOOT_NEAR + 1 : SHOOT_FAR - 1;
      const c = add(pg.pos, v(Math.sin(ang) * r, Math.cos(ang) * r));
      if (this.nav.isBlocked(c) || sim.world.obstaclesNear(c, 1).length > 0 || !sim.clearShot(c, pg.pos)) continue;
      const d = dist(p.pos, c);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    this.stand = best ? { pigeon: pg.id, at: best, from: { ...pg.pos } } : null;
    return best;
  }

  /**
   * No pigeon to shoot at: go to where the flock is (a flock is loud: it is heard from a way off, or seen flying up), and
   * wait there at a shooting distance while it is up in the sky. Heard nothing: walk among the hunt's trees.
   */
  private scout(input: PlayerInput, g: ShootGame) {
    const sim = this.sim;
    const p = this.player;
    const trees = sim.world.trees;
    let heard: Vec2 | undefined;
    let heardD = HEAR_FLOCK;
    let up = false;
    for (const id of g.pigeonIds) {
      const c = sim.pigeon(id);
      if (!c || c.state === 'hit' || c.state === 'fled' || c.leaving) continue;
      if (c.state === 'sky' || c.state === 'flying') up = true;
      const at = c.state === 'sky' ? c.from.pos : c.state === 'flying' ? c.to.pos : c.pos;
      const d = dist(p.pos, at);
      if (d < heardD) {
        heardD = d;
        heard = at;
      }
    }
    if (heard && (up || dist(p.pos, heard) > SHOOT_FAR + 4)) {
      const goal = add(heard, scale(norm(sub(p.pos, heard)), (SHOOT_NEAR + SHOOT_FAR) / 2));
      if (dist(p.pos, goal) > 1.5) this.moveTo(input, goal, false);
      else {
        // Standing, watching them circle, ready for when they land.
        input.face = heading(sub(heard, p.pos));
      }
      return;
    }
    if (this.scoutTree === null || !g.trees.includes(this.scoutTree) || dist(p.pos, trees[this.scoutTree].pos) < 9) {
      this.scoutTree = this.rng.pick(g.trees);
    }
    const t = trees[this.scoutTree].pos;
    // Head for a point some way short of the tree, so walking up does not flush what sits in it.
    const goal = add(t, scale(norm(sub(p.pos, t)), 8));
    this.moveTo(input, goal, false);
  }

  // ---- quests, fighting and reviving ----------------------------------------

  private goToTotem(input: PlayerInput) {
    const t = (this.goal as { totem: Totem }).totem;
    const at = this.totemPos(t) ?? t.pos;
    const d = dist(this.player.pos, at);
    if (t.gatherUntil !== undefined) {
      // Nobles are being gathered: get well inside the ring and wait for it to start.
      if (d > SURVIVAL_RANGE - 2) this.moveTo(input, at, d > 10 && this.player.stamina > 1);
      return;
    }
    this.moveTo(input, at, d > 15 && this.player.stamina > 2);
    if (d < TOTEM_RANGE - 0.3 && this.readyToSetOut(t)) input.interact = true;
  }

  /**
   * Whether it uses the totem it stands at now. In a zone at war it waits at a devil totem for others, since together they are
   * stronger: until there are enough, or it has waited long enough. (Anyone else there may be done waiting sooner.)
   */
  private readyToSetOut(t: Totem): boolean {
    const { sim } = this;
    if (t.kind !== 'devil' || !sim.world.zoneAt(t.pos).war) return true;
    if (this.waiting?.totem !== t.id || this.waiting.seen < sim.time - 2) this.waiting = { totem: t.id, since: sim.time, seen: sim.time };
    this.waiting.seen = sim.time;
    return sim.packWaiting(t).length >= PACK_ENOUGH || sim.time - this.waiting.since >= PACK_WAIT;
  }

  /** Whether others are getting together at a totem: someone seeks nobility, or someone waits at a devil totem in a zone at war. */
  private gathers(t: Totem): boolean {
    return t.gatherUntil !== undefined || (this.sim.world.zoneAt(t.pos).war === true && this.sim.packWaiting(t).some((q) => q !== this.player));
  }

  private revive(input: PlayerInput) {
    const sim = this.sim;
    const p = this.player;
    if (this.goShopping(input)) return;
    if (this.takeRevenge(input)) return;
    if (this.comeBackAtReviver(input)) return;
    // Follow the Sixth sense if it shows the way. Otherwise pick a revival totem it knows of,
    // the nearer the likelier, and keep going there until it is not there.
    const sought = sim.seekTarget(p);
    let t = (sought?.kind === 'revive' ? sought : undefined) ?? (this.reviveTarget !== null ? sim.totems.find((x) => x.id === this.reviveTarget) : undefined);
    let at = t && this.totemPos(t);
    if (!t || !at) {
      t = this.pickReviveTotem();
      at = t && this.totemPos(t);
    }
    this.reviveTarget = t && at ? t.id : null;
    this.noteHeading(t && at ? { id: t.id, pos: at } : null);
    // Knows none, or only far away ones: sense the way (Q).
    if (!p.seek && p.senseEnergy >= SENSE_COST.revive && (!at || dist(p.pos, at) > 40)) input.sense = true;
    if (!t || !at) {
      // Roam meanwhile.
      if (!this.roam || dist(p.pos, this.roam) < 4) this.roam = sim.world.findLand(this.rng, p.pos, 30, 60, this.home);
      this.moveTo(input, this.roam, false);
      return;
    }
    this.roam = null;
    const d = dist(p.pos, at);
    if (d > TOTEM_RANGE - 0.5) this.moveTo(input, at, false);
    else input.interact = true;
  }

  /** A revival totem that a player built, if one is close by and the walk to one it knows in the wild is no better. A coin counts as so many meters. */
  private comeBackAtReviver(input: PlayerInput): boolean {
    const { sim, player: p } = this;
    const wild = Math.min(Infinity, ...[...this.totems.known.values()].filter((t) => t.kind === 'revive').map((t) => dist(p.pos, t.pos)));
    let best: Shack | undefined;
    let least = Math.min(wild, REVIVER_WALK);
    for (const s of sim.shacks) {
      if (s.kind !== 'reviver' || !within(s.pos, p.pos, REVIVER_WALK) || sim.comeBackProblem(p, s)) continue;
      const far = dist(p.pos, s.pos) + sim.comeBackCost(p, s) * METERS_A_COIN;
      if (far < least) [best, least] = [s, far];
    }
    if (!best) return false;
    this.reviveTarget = null;
    if (dist(p.pos, best.pos) > REVIVER_REACH - 0.5) this.moveTo(input, best.pos, false);
    else input.comeBack = { at: best.id, fee: sim.comeBackCost(p, best) };
    return true;
  }

  /**
   * A ghost that was killed may go to a judge totem instead, to come back with a
   * revenge on its killer: to one it knows, or one its Sixth sense finds. Returns
   * whether it is on its way there.
   */
  private takeRevenge(input: PlayerInput): boolean {
    const sim = this.sim;
    const p = this.player;
    if (!sim.canTakeRevenge(p)) return false;
    if (this.revengeRoll?.deaths !== p.stats.deaths) {
      this.revengeRoll = { deaths: p.stats.deaths, wants: this.rng.next() < lean(REVENGE_WISH, this.personality) };
    }
    if (!this.revengeRoll.wants) return false;
    const sought = sim.seekTarget(p);
    let t = sought?.kind === 'judge' ? sought : undefined;
    if (!t) {
      let bestD = Infinity;
      for (const [id, k] of this.totems.known) {
        const x = sim.totems.find((o) => o.id === id);
        if (k.kind !== 'judge' || !x || x.readyAt > sim.time) continue;
        const d = dist(p.pos, k.pos);
        if (d < bestD) {
          bestD = d;
          t = x;
        }
      }
    }
    if (t) {
      const at = this.totemPos(t) ?? t.pos;
      // Only a far one known: sense the way, there may be one nearer (as on the way back to life).
      if (!p.seek && dist(p.pos, at) > 40 && p.senseEnergy >= seekCost('judge')) this.castSeek = 'judge';
      if (dist(p.pos, at) > TOTEM_RANGE - 0.5) this.moveTo(input, at, false);
      else input.interact = true;
      return true;
    }
    // Knows none: sense the way to one, once. If none is out, come back at a revival totem.
    if (p.seek?.kind === 'judge') return false;
    if (!p.seek && p.senseEnergy >= seekCost('judge')) {
      this.castSeek = 'judge';
      return true;
    }
    return false;
  }

  /**
   * Dead is when you go shopping: a ghost with coins to spare walks to a nearby shop
   * first and buys something it does not have yet, preferably for a slot it has free.
   * Returns whether it is busy shopping.
   */
  private goShopping(input: PlayerInput): boolean {
    const sim = this.sim;
    const p = this.player;
    if (this.shopped) return false;
    if (!this.shopTarget) {
      this.shopped = true; // decide once per death
      const shop = this.nearestMarket();
      if (!shop) return false;
      const revive = [...this.totems.known.values()].filter((t) => t.kind === 'revive');
      const toTotem = (from: Vec2) => Math.min(Infinity, ...revive.map((t) => dist(from, t.pos)));
      if (dist(p.pos, shop.pos) + toTotem(shop.pos) > toTotem(p.pos) + SHOP_DETOUR) return false;
      const item = this.pickTreat(p.coins, shop);
      if (!item) return false;
      this.shopTarget = { shop, item, until: sim.time + SHOP_PATIENCE };
      this.shopped = false;
    }
    if (!this.canStillShop()) {
      this.shopTarget = null;
      this.shopped = true;
      return false;
    }
    this.goToMarket(input);
    return true;
  }

  /**
   * Whether a living bot goes to a market now: only when it is a little idle, and has coins to spare. Idle is between two
   * games (it just chose another one, which can wait), or looking around for flowers without knowing of any.
   */
  private wantsToShop(between: boolean): boolean {
    const sim = this.sim;
    const p = this.player;
    // (Others race for a totem, or wait at it.)
    if (this.only || busy(p) || this.goal?.kind === 'totem') {
      this.shopTarget = null;
      return false;
    }
    if (this.shopTarget) {
      if (this.canStillShop()) return true;
      this.shopTarget = null;
      this.nextShopAt = sim.time + SHOP_EVERY;
      return false;
    }
    const searching = this.goal?.kind === 'hunt' && !this.clue && !this.known.size;
    if (!(between || searching) || sim.time < this.nextShopAt) return false;
    // Nothing to buy or no market near: look again in a while, not every tick.
    this.nextShopAt = sim.time + 5;
    const shop = bestShop(sim, p.pos, 'fun', SHOP_STROLL, undefined, p)?.shop;
    if (!shop) return false;
    const item = this.pickTreat(Math.min(p.coins * SHOP_SHARE, p.coins - bootSpec(BOT_BOOTS)!.price), shop);
    if (!item) return false;
    this.shopTarget = { shop, item, until: sim.time + SHOP_PATIENCE + dist(p.pos, shop.pos) / WALK_SPEED };
    return true;
  }

  private nearestMarket(): Shack | undefined {
    const p = this.player;
    let best: Shack | undefined;
    for (const s of this.sim.shacks) if (s.kind === 'fun' && (!best || dist(p.pos, s.pos) < dist(p.pos, best.pos))) best = s;
    return best;
  }

  /** Clothes or a song it does not have yet, for at most this many coins: preferably for a slot it has free, or its first song. */
  private pickTreat(budget: number, shop: Shack): string | undefined {
    const p = this.player;
    const wanted = (x: { id: string }) => !ownsTrack(p.owned, x.id) && this.sim.priceFor(p, x.id, shop) <= budget;
    const clothes = COSMETICS.filter(wanted);
    // One song per station at most, so that the many songs do not keep it from dressing up.
    const songs = STATIONS.flatMap((s) => TRACKS.find((t) => t.station === s.id && wanted(t)) ?? []);
    const first = [...clothes.filter((c) => !p.outfit[c.slot]), ...(p.owned.some((id) => track(id)) ? [] : songs)];
    const pool = first.length ? first : [...clothes, ...songs];
    return pool.length ? this.rng.pick(pool).id : undefined;
  }

  /** Whether what it is going to the market for still makes sense. (The market may have come down on the way.) */
  private canStillShop(): boolean {
    const { shop, item, until } = this.shopTarget!;
    const p = this.player;
    return !p.owned.includes(item) && this.sim.priceFor(p, item, shop) <= p.coins && this.sim.time <= until && this.sim.shacks.includes(shop);
  }

  /** Walk to the market and buy what it came for. */
  private goToMarket(input: PlayerInput) {
    const { shop, item } = this.shopTarget!;
    if (dist(this.player.pos, shop.pos) > SHACK_RANGE - 0.8) this.moveTo(input, shop.pos, false);
    else input.buy = item;
  }

  private armKey() {
    return `${this.player.stats.deaths}/${this.player.carried}`;
  }

  /**
   * Whether to go to a shack for a weapon now. An unarmed bot (everyone starts so) goes to buy anything it can pay for;
   * otherwise, once per life, a bot with no quest and coins to spare may go for a weapon it likes
   * if a shack is not far.
   */
  private wantsWeapon(): boolean {
    const sim = this.sim;
    const p = this.player;
    this.dropTarget = null;
    if (p.ghost || this.shooting || p.duel) {
      this.armTarget = null;
      return false;
    }
    if (this.only) return false;
    // On a quest with only the slingshot, or on a quest to kill with only a shield, which cannot: it needs a weapon.
    // (An angel's shield will do: disarming a devil pays as much as killing one.)
    const killing = p.quest?.kind === 'devil' || p.quest?.kind === 'revenge' || p.quest?.kind === 'law';
    const unarmed = p.carried === null;
    if (!unarmed) this.armedLife = p.stats.deaths;
    // Lost its weapon to a shield (it had one this life), or on a quest, with only the slingshot: it re-arms.
    // Sent to buy a bow to hunt deer with (see AIDirector.armHunter).
    const hunt = this.buysForHunt && unarmed;
    // (Or to keep wolves off, with whatever it can get.)
    const disarmed = hunt || (unarmed && this.wolfGuard.needsWeapon) || (unarmed && ((!!p.quest && p.quest.kind !== 'thief') || this.armedLife === p.stats.deaths)) || (p.carried === 'shield' && killing);
    // A weapon lying close by is free: better than any shack (unless it is off to a pigeon shoot, which takes the slingshot).
    if ((disarmed || (unarmed && this.goal?.kind !== 'shoot')) && (this.dropTarget = this.nearbyDrop(killing || hunt))) return true;
    const t = this.armTarget;
    if (t) {
      if (p.carried === t.item || sim.time > t.until || !sim.shacks.includes(t.shack) || p.coins < priceAt(weaponSpec(t.item)!.price, t.shack.price)) {
        this.armTarget = null;
        this.armRoll = { key: this.armKey(), wants: false };
        return false;
      }
      return true;
    }
    if (!disarmed && p.quest) return false;
    // On its way to join nobles or a pack: join first (the group needs it there in time), buy later.
    if (!busy(p) && this.goal?.kind === 'totem' && (this.goal.totem.kind === 'survival' || this.gathers(this.goal.totem))) return false;
    const key = this.armKey();
    if (this.armRoll?.key !== key) this.armRoll = { key, wants: disarmed || this.rng.next() < lean(unarmed ? ARM_WISH_UNARMED : ARM_WISH, this.personality) };
    if (!this.armRoll.wants && !disarmed) return false;
    // With only the slingshot, and keen on a weapon: it goes as soon as it can pay, a bit further than for a better one.
    const keen = disarmed || unarmed;
    // Armed, it detours only a little for a better weapon. Unarmed with nothing to kill for, it goes a bit
    // further, and otherwise keeps playing until a shack is nearer. With a quest to kill for, it goes however far.
    const reach = !keen ? ARM_DETOUR : killing || hunt ? Infinity : ARM_DETOUR * 2;
    // The best shop of each kind within reach, for its prices and the walk: what those sell is what it can choose from.
    const near = new Map<ShackKind, Shack>();
    for (const kind of ['melee', 'ranged'] as const) {
      const best = bestShop(sim, p.pos, kind, reach, undefined, p);
      if (best) near.set(kind, best.shop);
    }
    const cost = (w: Weapon) => priceAt(weaponSpec(w)!.price, near.get(shackFor(w))!.price);
    if (!near.has('melee') && !near.has('ranged')) return false;
    const useful = (w: Weapon) => w !== p.carried && !(killing && w === 'shield') && !(hunt && weaponClass(w) !== 'bow') && near.has(shackFor(w));
    const likes = weaponsLiked(this.personality).filter(({ weapon: w }) => useful(w) && cost(w) * (keen ? 1 : ARM_RESERVE) <= p.coins);
    // With only the slingshot and none it likes within reach: the cheapest it can pay for.
    const cheapest = keen ? WEAPONS.filter((w) => useful(w.id) && cost(w.id) <= p.coins).sort((a, b) => cost(a.id) - cost(b.id))[0]?.id : undefined;
    const item = likes.length ? this.pickLiked(likes) : cheapest;
    if (!item) {
      // Unarmed, it keeps checking: it goes as soon as it has the coins. Otherwise not again this life.
      if (!keen) this.armRoll.wants = false;
      return false;
    }
    const shack = near.get(shackFor(item))!;
    this.armTarget = { shack, item, until: sim.time + ARM_PATIENCE + dist(p.pos, shack.pos) / WALK_SPEED };
    return true;
  }

  /** One of the weapons it likes, the most liked most often. */
  private pickLiked(likes: { weapon: Weapon; liking: number }[]): Weapon {
    let r = this.rng.next() * likes.reduce((a, x) => a + x.liking, 0);
    for (const x of likes) if ((r -= x.liking) <= 0) return x.weapon;
    return likes[likes.length - 1].weapon;
  }

  /** Whether it goes for new boots: everyone wants boots, so as soon as it is in plain shoes, can pay and a cobbler is near, unless busy. */
  private wantsBoots(): boolean {
    const sim = this.sim;
    const p = this.player;
    const price = bootSpec(BOT_BOOTS)!.price;
    const t = this.shoeTarget;
    if (t) {
      if (p.boots !== 'plain' || sim.time > t.until || !sim.shacks.includes(t.shack) || p.coins < priceAt(price, t.shack.price) || busy(p)) {
        if (p.boots === 'plain') this.shoeAgainAt = sim.time + SHOE_PATIENCE;
        this.shoeTarget = null;
        return false;
      }
      return true;
    }
    if (p.boots !== 'plain' || busy(p) || this.shooting || sim.time < this.shoeAgainAt) return false;
    // On its way to a totem (a gathering for nobility waits for nobody), the totem first.
    if (this.goal?.kind === 'totem') return false;
    if (p.coins < priceAt(price, priceMin('boots'))) return false;
    const best = bestShop(sim, p.pos, 'boots', SHOE_DETOUR, price, p)?.shop;
    if (!best || p.coins < priceAt(price, best.price)) return false;
    this.shoeTarget = { shack: best, until: sim.time + SHOE_PATIENCE + dist(p.pos, best.pos) / WALK_SPEED };
    return true;
  }

  /** Walk to the cobbler and buy boots. */
  private goShoe(input: PlayerInput) {
    const p = this.player;
    const { shack } = this.shoeTarget!;
    const d = dist(p.pos, shack.pos);
    if (d > SHACK_RANGE - 0.8) this.moveTo(input, shack.pos, false);
    else input.boots = BOT_BOOTS;
  }

  /** The nearest weapon on the ground it can use and reach before it is gone. */
  private nearbyDrop(killing: boolean): DroppedWeapon | null {
    const sim = this.sim;
    const p = this.player;
    let best: DroppedWeapon | null = null;
    let bestD = DROP_SIGHT;
    for (const d of sim.dropped) {
      const gap = dist(p.pos, d.pos);
      if (gap > bestD || this.skipDrops.has(d.id) || (killing && d.weapon === 'shield')) continue;
      if (d.until - sim.time < gap / WALK_SPEED) continue;
      best = d;
      bestD = gap;
    }
    return best;
  }

  /** Walk to a dropped weapon and pick it up, or to the shack and buy one. */
  private goArm(input: PlayerInput) {
    const p = this.player;
    const drop = this.dropTarget;
    if (drop) {
      const gap = dist(p.pos, drop.pos);
      if (gap > GRAB_RANGE - 0.8) this.moveTo(input, drop.pos, gap > 10 && p.stamina > 1);
      // A fresh press: E still held from picking up something else picks up nothing.
      else if (this.sim.grabbable(p)) input.interact = !p.input.interact;
      // E does something else here (a totem, a flower): leave it.
      else if (!p.action && !p.ritual) this.skipDrops.add(drop.id);
      return;
    }
    const { shack, item } = this.armTarget!;
    const d = dist(p.pos, shack.pos);
    if (d > SHACK_RANGE - 0.8) this.moveTo(input, shack.pos, p.carried === null && d > 10 && p.stamina > 1);
    else input.arm = item;
  }

  /** A ghost changed where it is going: was the totem it walked to still there? */
  private noteHeading(next: { id: number; pos: Vec2 } | null) {
    const h = this.headedTo;
    if (h && next && h.id === next.id && dist(h.pos, next.pos) < 0.5) return;
    if (h) {
      const t = this.sim.totems.find((x) => x.id === h.id);
      if (!t || t.readyAt > this.sim.time || dist(t.pos, h.pos) > 0.5) this.wastedTrips++;
    }
    this.headedTo = next && { id: next.id, pos: { ...next.pos } };
  }

  /** A random revival totem it knows of, weighted by 1 / distance² (and less if other ghosts already head there). */
  private pickReviveTotem(): Totem | undefined {
    const sim = this.sim;
    const p = this.player;
    const options = sim.totems.filter((t) => t.kind === 'revive' && this.totemPos(t));
    if (options.length === 0) return undefined;
    const weights = options.map((t) => {
      const d = Math.max(10, dist(p.pos, this.totemPos(t)!));
      return 1 / (d * d) / (1 + this.crowd(`r${t.id}`, this));
    });
    let r = this.rng.next() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r <= 0) return options[i];
    }
    return options[options.length - 1];
  }

  /**
   * Someone to go after: a player it can see, or one it lost sight of not long ago.
   * A lost trail counts as further away, and more so the colder it gets.
   */
  private pickVictim(): { q: Player; seen: boolean } | undefined {
    const sim = this.sim;
    const p = this.player;
    const guarded = this.protecting;
    const cur = this.targetPlayer !== null ? sim.player(this.targetPlayer) : undefined;
    let best: { q: Player; seen: boolean } | undefined;
    let bestScore = Infinity;
    for (const q of sim.players) {
      if (q === p || q.ghost || guarded?.target === q.id || this.outOfReach(q) || !sim.killPays(p, q)) continue;
      if (!this.atHome(q.pos) && !within(q.pos, p.pos, BORDER_CHASE)) continue;
      const seen = sim.canSeePlayer(p, q);
      const s = seen ? undefined : this.sightings.get(q.id);
      if (!seen && !s) continue;
      let score = dist(p.pos, seen ? q.pos : s!.pos);
      if (score > 80) continue;
      if (s) score += 8 + (sim.time - s.t) * 1.5;
      if (q.quest?.kind === 'angel') score += 15; // an angel is out for devils: it fights back
      if (sim.isPrey(p, q)) score -= 30; // a noble has a big bounty on them
      if (this.raid && p.village && q.village === p.village) score += NEIGHBOUR_COST;
      score += POOR_COST * (1 - sim.killLoot(q) / sim.payAt(q.pos).kill); // (everyone's coins are on their name tag)
      if (q === cur) score -= 6;
      if (sim.time < q.safeUntil) score += 30;
      if (score < bestScore) {
        bestScore = score;
        best = { q, seen };
      }
    }
    this.targetPlayer = best ? best.q.id : null;
    return best;
  }

  // ---- nobility ------------------------------------------------------------------

  /** Whether the bot can get inside a gathering's ring before nobility starts, or while others would still wait for a pack. */
  private canMakeGathering(t: Totem): boolean {
    const p = this.player;
    const d = Math.max(0, dist(p.pos, t.pos) - (t.kind === 'devil' ? PACK_RANGE : SURVIVAL_RANGE - 2));
    const left = t.gatherUntil === undefined ? PACK_WAIT : t.gatherUntil - this.sim.time - 0.5;
    // In plain shoes the sprint is soon over: walking after that.
    const sprint = p.boots === 'plain' ? Math.min(left, p.stamina) : left;
    return d < (sprint * sprintSpeed(p.skills) + (left - sprint) * WALK_SPEED) * 0.85;
  }

  /** Whether it can go with who waits at a devil totem: with a weapon or the coins for one, and none of them of another village. (Any other gathering is for everyone.) */
  private fitsPack(t: Totem): boolean {
    if (t.kind !== 'devil') return true;
    const home = this.player.village;
    return (this.armedFor('devil') || this.canArm()) && (!home || this.sim.packWaiting(t).every((q) => !q.village || q.village === home));
  }

  /** Whether it can buy a weapon to kill with somewhere, with coins to spare: it does so on the way. */
  private canArm(): boolean {
    return this.player.coins >= PACK_PURSE && this.sim.shacks.some((s) => s.kind === 'melee' || s.kind === 'ranged');
  }

  /** A bot that sees nobles being gathered, or others waiting at a devil totem, may go and join them. */
  private maybeJoinSurvival() {
    const p = this.player;
    if (p.ghost || p.crown || busy(p) || p.ritual || this.gang || this.shooting || this.golfing || this.protecting) return;
    if (this.goal?.kind === 'totem' && this.gathers(this.goal.totem)) return;
    for (const t of this.sim.questTotems()) {
      if (!this.gathers(t) || !this.atHome(t.pos)) continue;
      // The call for nobility is heard some way off, and a gathering is seen from further than a totem.
      const noticed = (t.kind === 'survival' && within(p.pos, t.pos, SURVIVAL_CALL_RANGE)) || this.sim.canSeeTotem(p, t);
      if (!noticed || !this.canMakeGathering(t) || !this.fitsPack(t)) continue;
      const key = `${t.id}@${t.gatherUntil ?? t.readyAt}`;
      if (!this.joinRolls.has(key)) {
        if (this.joinRolls.size > 50) this.joinRolls.clear();
        // Mid-hunt, it is less tempting.
        const k = this.known.size ? 0.4 : 1;
        this.joinRolls.set(key, this.rng.next() < lean(t.kind === 'devil' ? PACK_JOIN : SURVIVAL_JOIN, this.personality) * k);
      }
      if (!this.joinRolls.get(key)) continue;
      this.goal = { kind: 'totem', totem: t };
      this.goalTimer = GOAL_MAX_HOLD;
      return;
    }
  }

  /**
   * As a noble: stick together, close to people who pay taxes, and stay alive. The group follows one leader (a human
   * member if there is one) who gathers flowers. A noble gains nothing by killing,
   * so it does not fight: it runs from anyone who comes close, and when a bigger band
   * of hunters shows up, the leader runs from it.
   */
  private survive(input: PlayerInput) {
    const sim = this.sim;
    const p = this.player;
    const group = sim.survivalGroup(p);
    // Run from the nearest hunter who comes close.
    let near: Player | undefined;
    let nearD = SURVIVOR_FLEE;
    let hunters = 0;
    let away = v(0, 0);
    for (const q of sim.players) {
      if (q === p || q.ghost || group.includes(q) || !sim.canSeePlayer(p, q)) continue;
      const d = dist(p.pos, q.pos);
      if (d < 30) {
        hunters++;
        away = add(away, scale(norm(sub(p.pos, q.pos)), 1 / Math.max(d, 1)));
      }
      if (d < nearD) {
        nearD = d;
        near = q;
      }
    }
    // Out of the way of a friend's swing, and of a friend's arrows on their way.
    for (const m of group) {
      if (m === p || m.action?.kind !== 'swing') continue;
      const rel = sub(p.pos, m.pos);
      if (len(rel) < SWORD_FINISHER_RANGE + 1 && Math.abs(angleDiff(heading(rel), m.facing)) < SWORD_ARC + 0.3) {
        this.steer(input, add(p.pos, scale(norm(rel), 3)), false);
        return;
      }
    }
    for (const ar of sim.arrows) {
      if (ar.owner === p.id || !group.some((m) => m.id === ar.owner)) continue;
      const rel = sub(p.pos, ar.pos);
      const along = rel.x * ar.dir.x + rel.z * ar.dir.z;
      const lateral = rel.x * ar.dir.z - rel.z * ar.dir.x;
      if (along > 0 && along < 12 && Math.abs(lateral) < 1.3) {
        input.move = scale(v(ar.dir.z, -ar.dir.x), lateral >= 0 ? 1 : -1);
        return;
      }
    }
    // Out of the way of a friend drawing a bow.
    for (const m of group) {
      if (m === p || m.action?.kind !== 'draw') continue;
      const rel = sub(p.pos, m.pos);
      const along = rel.x * Math.sin(m.facing) + rel.z * Math.cos(m.facing);
      const lateral = rel.x * Math.cos(m.facing) - rel.z * Math.sin(m.facing);
      if (along > 0 && along < 35 && Math.abs(lateral) < 2) {
        const side = lateral >= 0 ? 1 : -1;
        input.move = scale(v(Math.cos(m.facing), -Math.sin(m.facing)), side);
        return;
      }
    }
    if (near) {
      this.targetPlayer = null;
      this.steer(input, add(p.pos, scale(norm(sub(p.pos, near.pos)), 6)), p.stamina > 0.5);
      return;
    }
    const leader = group.find((q) => q.isHuman) ?? group[0] ?? p;
    if (leader === p) {
      if (hunters > group.length) {
        // Outnumbered: get away from them, with the group in tow.
        this.steer(input, add(p.pos, scale(norm(away), 8)), p.stamina > 1.5);
        return;
      }
      // Taxes need people: with few around, off to the nearest village, but not into it. Otherwise gather flowers here.
      if (sim.taxpayers(group).length < NOBLE_CROWD) {
        const shop = sim.shacks.filter((s) => isShop(s.kind)).sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos))[0];
        if (shop && dist(shop.pos, p.pos) > NOBLE_KEEP) {
          this.moveTo(input, shop.pos, false);
          return;
        }
      }
      this.gather(input);
      return;
    }
    const d = dist(p.pos, leader.pos);
    // Flowers near the leader: pick them, never far from them.
    if (d < 15 && [...this.known.values()].some((f) => dist(f, leader.pos) < 12)) {
      this.hunt(input);
      return;
    }
    if (d > SURVIVOR_FOLLOW) this.moveTo(input, leader.pos, d > 10 && p.stamina > 1);
    else if (input.move.x === 0 && input.move.z === 0) input.face = leader.facing;
  }

  /**
   * In a gang against a group of nobles: wait at the rally point until the gang is big
   * enough, then attack together. Survivors who come close are fought anyway.
   */
  private huntSurvivors(input: PlayerInput) {
    const sim = this.sim;
    const p = this.player;
    const g = this.gang!;
    const prey = sim.survivors(g.group);
    let target: Player | undefined;
    let targetD = Infinity;
    for (const q of prey) {
      if (!sim.canSeePlayer(p, q) && !sim.isRevealed(q)) continue;
      const d = dist(p.pos, q.pos);
      if (d < targetD) {
        targetD = d;
        target = q;
      }
    }
    if (target && (g.attacking || targetD < 10)) {
      this.targetPlayer = target.id;
      if (sim.canSeePlayer(p, target)) this.engage(input, target);
      else this.moveTo(input, target.pos, targetD > 8 && p.stamina > 1);
      return;
    }
    if (g.attacking && g.intel) {
      const d = dist(p.pos, g.intel.pos);
      if (d > 4) {
        this.moveTo(input, g.intel.pos, d > 12 && p.stamina > 1);
        return;
      }
      // Nobody where they were: look around the hiding places near it.
      const lost = prey.find((q) => this.sightings.has(q.id));
      if (lost) this.searchFor(input, lost.id);
      else this.gather(input);
      return;
    }
    if (g.rally) {
      const d = dist(p.pos, g.rally);
      if (d > 3) this.moveTo(input, g.rally, d > 20 && p.stamina > 2);
      else input.sneak = true; // keep out of sight while the gang gathers
      return;
    }
    this.gather(input);
  }

  /** Whether to call for a duel now, with this chance: only when free, and not mid-hunt. */
  private wantsDuel(chance: number): boolean {
    const p = this.player;
    if (p.ghost || busy(p) || this.protecting || p.duelSeek || p.ritual || this.ritualWanted || (this.mode === 'hunt' && this.known.size > 0)) return false;
    return this.rng.next() < chance;
  }

  /** A human calls for a duel that anyone may answer: now and then, a bot answers. */
  private maybeAnswerDuel() {
    if (this.sim.players.some((q) => q.isHuman && q.duelSeek && !q.duelSeek.friendsOnly) && this.wantsDuel(lean(DUEL_ANSWER, this.personality))) this.ritualWanted = 'duel';
  }

  /**
   * A duel or a revenge: only the foe counts. Fight them when in sight; otherwise go
   * where they were last seen or sensed, and when that trail is cold, sense them again:
   * the compass ritual in a duel, Sixth sense in a revenge.
   */
  private pursue(input: PlayerInput) {
    const sim = this.sim;
    const p = this.player;
    const revenge = p.quest?.kind === 'revenge';
    const law = p.quest?.kind === 'law';
    const marks = this.mode === 'mark' ? sim.marksOf(p).filter((q) => !q.ghost).sort((a, b) => dist(p.pos, a.pos) - dist(p.pos, b.pos)) : [];
    const mark = marks.find((q) => q.id === p.markSense?.id) ?? marks[0];
    const wanted = law ? sim.outlaws(p).filter((q) => sim.fineOn(q) > 0 && this.atHome(q.pos)) : [];
    const foe = mark ?? (revenge ? sim.revengeFoe(p) : law ? wanted.find((q) => sim.canSeePlayer(p, q)) ?? wanted[0] : sim.duelFoe(p));
    // (Nobody to hunt for the law right now.)
    if (!foe) return this.gather(input);
    const inSight = !foe.ghost && sim.canSeePlayer(p, foe) && within(p.pos, foe.pos, DUEL_SIGHT);
    if (inSight || sim.foeCompasses(p).some((c) => c.foe === foe)) this.foeTrail = { pos: { ...foe.pos }, t: sim.time };
    if (inSight) {
      this.targetPlayer = foe.id;
      this.engage(input, foe);
      return;
    }
    const trail = this.foeTrail;
    if (trail && sim.time - trail.t < DUEL_TRAIL_SECONDS && dist(p.pos, trail.pos) > 6) {
      const d = dist(p.pos, trail.pos);
      this.moveTo(input, trail.pos, d > 25 && p.stamina > 1.5);
      return;
    }
    this.foeTrail = null;
    // Lost them: sense them again, or gather flowers until the Sixth sense allows it.
    if ((revenge || law || mark) && !foe.ghost && p.senseEnergy >= SENSE_COST.revenge) input.sense = true;
    else if (!revenge && !law && sim.canRitual(p, 'compass')) this.ritualWanted = 'compass';
    else this.gather(input);
  }

  private devil(input: PlayerInput) {
    const p = this.player;
    if (questOf(p) === 'duel' || p.quest?.kind === 'revenge' || p.quest?.kind === 'law') {
      this.pursue(input);
      return;
    }
    const victim = this.pickVictim();
    const raid = p.quest?.kind === 'devil' ? this.raid : null;
    // (Whoever is still on the way when the first of them get there goes on.)
    const marches = raid && (!raid.there || (raid.on && !within(p.pos, raid.target, WRECK_RANGE))) && !(victim?.seen && within(p.pos, victim.q.pos, RAID_SIGHT));
    // (What it comes by on its way it does not leave standing.)
    if (marches && !this.shackToWreck(RAID_REACH)) {
      this.search = null;
      this.march(input, raid);
      return;
    }
    const shack = p.quest?.kind === 'devil' && !this.gang ? this.shackToWreck() : undefined;
    if (shack && !(victim?.seen && dist(p.pos, victim.q.pos) < WRECK_IGNORE)) {
      this.search = null;
      this.wreck(input, shack);
      return;
    }
    if (!victim) {
      // Nobody around: gather flowers meanwhile, where other players will come.
      this.search = null;
      this.gather(input);
      return;
    }
    const q = victim.q;
    if (!victim.seen) {
      this.searchFor(input, q.id);
      return;
    }
    this.search = null;
    this.engage(input, q);
  }

  /** The shack that takes a devil the least time to bring down for the reward, the walk included: not its own, no waypoint (it pays too little to bother) or monument
   * (far too many hits for the time it has), and only with a weapon that does harm. */
  private shackToWreck(range = WRECK_RANGE): Shack | undefined {
    const p = this.player;
    const cls = weaponClass(p.item);
    if (cls !== 'blade' && !(cls === 'bow' && p.item !== 'slingshot')) return undefined;
    const pack = this.sim.packOf(p);
    let best: Shack | undefined;
    // (Behind a closed gate takes longer.)
    const far = (s: Shack) => dist(p.pos, s.pos) + hitsLeft(s) * HIT_COST + (this.sim.canGetTo(p, s.pos) ? 0 : BREAK_IN_COST);
    for (const s of this.sim.shacks) {
      const d = dist(p.pos, s.pos);
      if (shackSpec(s.kind).botsWreck && s.owner !== p.id && !(p.village && s.village === p.village) && !pack.some((q) => q.id === s.owner) && this.protecting?.shack !== s.id && d <= range && (!best || far(s) < far(best))) best = s;
    }
    return best;
  }

  /** Walk up to a shack and hit it until it comes down. */
  private wreck(input: PlayerInput, s: Shack) {
    const p = this.player;
    const d = dist(p.pos, s.pos);
    const reach = weaponClass(p.item) === 'bow' ? 12 : shackRadius(s) + (weaponSpec(p.item)?.strike?.range ?? SWORD_RANGE) - 0.4;
    if (d > reach || !this.nav.clearLine(p.pos, s.pos, this.sim.closedGates())) {
      this.moveTo(input, s.pos, d > reach + 4 && p.stamina > 1);
      return;
    }
    const to = heading(sub(s.pos, p.pos));
    input.aim = input.face = to;
    input.aimDist = d;
    if (this.mateInTheWay(s)) {
      // One of its pack stands there: around the building, until it hits nothing but that. (Now and then the other way, or they circle side by side.)
      if (this.rng.next() < 0.02) this.strafe *= -1;
      input.move = scale(v(Math.cos(to), -Math.sin(to)), this.strafe);
      // (Already striking, or its bow drawn: turned away from them.)
      if (p.action) input.aim = to + 1.2 * this.strafe;
      return;
    }
    input.use = !p.action && this.sim.time >= p.readyAt;
  }

  /**
   * Whether a fellow noble or gang member would be hit by attacking q: within a
   * sword's reach and arc, or close to the arrow's line before q. Bots hold back then.
   */
  private mateInTheWay(q: Player | Deer | Shack | Wolf): boolean {
    const sim = this.sim;
    const p = this.player;
    // In anger it means only the one who angered it: everyone else is spared.
    const mates = this.fightsWolf === q ? sim.players.filter((m) => within(m.pos, p.pos, 50) && !sim.spared(m)) : 'bones' in q && q.bones ? sim.players.filter((m) => !m.bones && within(m.pos, p.pos, 40)) : this.rage ? sim.players : p.quest?.kind === 'survival' ? sim.survivalGroup(p) : this.gang ? [...this.gang.members].map((id) => sim.player(id)) : p.quest?.kind === 'devil' ? sim.packOf(p) : this.mode === 'defend' ? sim.players.filter((m) => m.village === p.village && within(m.pos, p.pos, 25)) : this.team ? sim.players.filter((m) => within(m.pos, p.pos, 25)) : []; // (hunting deer is no reason to hit anyone)
    if (!mates.length) return false;
    const toQ = heading(sub(q.pos, p.pos));
    const dq = dist(p.pos, q.pos);
    for (const m of mates) {
      if (!m || m === p || m === q || m.ghost) continue;
      const rel = sub(m.pos, p.pos);
      const d = len(rel);
      const cls = weaponClass(p.item);
      if (cls === 'shield') continue; // a shield does not hurt
      if (cls === 'blade') {
        const strike = weaponSpec(p.item)?.strike;
        const reach = strike?.range ?? SWORD_FINISHER_RANGE;
        const lunge = this.team || p.quest?.kind === 'devil' ? (strike?.lunge ?? SWORD_LUNGE) + 0.5 : 0; // (and they may walk on during the swing)
        if (d <= reach + 0.5 + lunge && Math.abs(angleDiff(heading(rel), toQ)) <= (strike?.arc ?? SWORD_ARC) + 0.2) return true;
      } else {
        const along = (rel.x * Math.sin(toQ) + rel.z * Math.cos(toQ));
        const lateral = Math.abs(rel.x * Math.cos(toQ) - rel.z * Math.sin(toQ));
        // (A shot that misses a deer or a wolf flies on, into whoever is on the other side.)
        const beyond = (this.team || this.fightsWolf) && p.item !== 'slingshot' ? 12 : 1;
        if (along > 0 && along < dq + beyond && lateral < (this.team ? 1.2 : 1.6) + (this.fightsWolf ? along * 0.05 : 0)) return true;
      }
    }
    return false;
  }

  /**
   * Fight a player in sight: with a blade up close, with a bow from a distance, with the slingshot to stun them
   * (for someone else to kill), or with a shield held up and pushed into them to take their weapon. With nothing
   * to gain by a kill, it backs off, unless they angered it.
   */
  private engage(input: PlayerInput, q: Player) {
    if (this.outOfReach(q)) {
      this.gather(input);
      return;
    }
    const sim = this.sim;
    const p = this.player;
    const d = dist(p.pos, q.pos);
    const toQ = heading(sub(q.pos, p.pos));
    const cls = weaponClass(p.item);
    // A kill that pays nothing is not worth trying, and in some zones bots do not fight: keep away instead.
    if (!cls || !(sim.killPays(p, q) || this.rage?.id === q.id || (this.mode === 'defend' && this.enemy?.id === q.id))) {
      this.steer(input, add(p.pos, scale(norm(sub(p.pos, q.pos)), 4)), d < 12 && p.stamina > 0.5);
      return;
    }
    if (cls === 'shield') {
      // Shield against shield, or a gang's shield against an unarmed noble: neither can do anything, so gather flowers rather than stand there.
      if (q.item === 'shield' || (q.item === 'slingshot' && this.mode === 'gang')) {
        this.gather(input);
        return;
      }
      // Nothing left to take: keep watch from close by.
      if (!q.item || q.item === 'slingshot') {
        if (d > 3) this.moveTo(input, q.pos, false);
        return;
      }
      if (d > 0.9) this.moveTo(input, q.pos, d > 6 && p.stamina > 0.5);
      if (this.guardUp(input, q) || this.approachBow(input, q, 1, false)) return;
      if (d < 4) {
        // Up close the shield goes up and stays up, facing them, while it walks in.
        if (!sim.isBlocking(p) && sim.time >= p.readyAt) input.use = true;
        input.hold = true;
        input.aim = toQ;
        input.face = toQ;
      }
      return;
    }
    if (cls === 'blade') {
      const reach = weaponSpec(p.item)?.strike?.range ?? SWORD_RANGE;
      if (hasShield(p.item)) {
        // Behind the shield while they shoot or swing, still walking in; it strikes once that is over.
        if (this.guardUp(input, q)) {
          if (d > reach - 0.6) this.moveTo(input, q.pos, false);
          return;
        }
      }
      if (this.approachBow(input, q, reach, !hasShield(p.item))) return;
      const inside = weaponSpec(p.item)?.strike?.minRange ?? 0;
      // Too close for a spear's point: step back first.
      if (d < inside + 0.3) {
        this.steer(input, add(p.pos, scale(norm(sub(p.pos, q.pos)), 3)), false);
        input.face = toQ;
        return;
      }
      if (d > reach - 0.6) this.moveTo(input, q.pos, d > 4 && p.stamina > 0.5);
      if (d <= reach - 0.3 && sim.time >= p.readyAt && !p.action && sim.time >= q.safeUntil) {
        if (!this.mateInTheWay(q)) {
          input.use = true;
          input.aim = toQ;
        } else {
          // A friend would be hit too: circle around q until they would not. (Now and then the other way, or friends circle side by side.)
          if (this.rng.next() < 0.02) this.strafe *= -1;
          input.move = scale(v(Math.cos(toQ), -Math.sin(toQ)), this.strafe);
          input.face = toQ;
        }
      }
      if (p.action) input.aim = toQ;
      return;
    }
    // Bow: keep a good distance with a clear shot (a longbow further, a crossbow closer).
    const shot = shotStats(p.item);
    const far = shot.maxRange * 0.45;
    const clear = this.nav.clearLine(p.pos, q.pos, this.sim.closedGates());
    if (d > far || !clear) this.moveTo(input, q.pos, d > far + 10 && p.stamina > 1);
    else if (d < 7) this.steer(input, add(p.pos, scale(norm(sub(p.pos, q.pos)), 3)), true);
    else {
      // Side-step while shooting.
      if (this.rng.next() < 0.01) this.strafe *= -1;
      const side = scale(v(Math.cos(toQ), -Math.sin(toQ)), this.strafe);
      input.move = scale(side, 0.6);
    }
    // Lead the target a little, with some aiming error.
    const lead = add(q.pos, scale(q.vel, d / shot.speed));
    const aim = heading(sub(lead, p.pos)) + this.rng.range(-0.05, 0.05);
    input.face = aim;
    // The arrow arcs: aim it to come down where the target will be.
    input.aimDist = dist(p.pos, lead);
    // Up in a zeppelin: aim over the rail. (What falls short hits the zeppelin.)
    if (sim.aloft(q)) input.aimY = sim.footing(q) + GONDOLA_RAIL + 0.7;
    const mateInTheWay = this.mateInTheWay(q);
    if (mateInTheWay) {
      // A friend in the line of fire: step aside for a clear shot, and turn a drawn bow away from them.
      input.move = scale(v(Math.cos(toQ), -Math.sin(toQ)), this.strafe);
    }
    if (p.action) input.aim = mateInTheWay ? aim + 0.7 * this.strafe : aim;
    // A stone only stuns, and not someone stunned a moment ago: no point slinging it then.
    const worth = p.item !== 'slingshot' || (sim.canBeStunned(q) && this.wantsStun(q));
    if (clear && worth && d < shot.maxRange * 0.7 && sim.time >= p.readyAt && !p.action && sim.time >= q.safeUntil && !mateInTheWay) {
      input.use = true;
      input.aim = aim;
    }
  }

  /** Whether q carries something that kills from afar. */
  private hasBow(q: Player): boolean {
    return q.item !== 'slingshot' && weaponClass(q.item) === 'bow';
  }

  /** Raise the shield, or keep it up, if q is about to hit it or an arrow is about to land. Returns whether it does. */
  private guardUp(input: PlayerInput, q: Player): boolean {
    const sim = this.sim;
    const p = this.player;
    if (!this.tactics || p.action?.kind === 'swing') return false;
    let from: Vec2 | null = null;
    let by = q.id;
    for (const a of sim.arrows) {
      if (a.owner === p.id) continue;
      const rel = sub(p.pos, a.pos);
      const speed = a.speed ?? ARROW_SPEED;
      const ahead = dot(rel, a.dir);
      if (ahead < 0 || ahead > speed * GUARD_ARROW || Math.abs(rel.x * a.dir.z - rel.z * a.dir.x) > 1) continue;
      from = a.pos;
      by = a.owner;
      break;
    }
    const act = q.action;
    if (!from && act && act.kind !== 'block' && sim.time - act.start >= GUARD_REACTION) {
      const d = dist(p.pos, q.pos);
      const range = act.kind === 'draw' ? shotStats(q.item).maxRange : (weaponSpec(q.item)?.strike?.range ?? SWORD_FINISHER_RANGE) + SWORD_LUNGE + 0.3;
      if (d < range && Math.abs(angleDiff(heading(sub(p.pos, q.pos)), q.facing)) < (act.kind === 'draw' ? LOOKS_AT : BLOCK_ARC)) from = q.pos;
    }
    if (!from) return false;
    // One roll of its reflex per attack: a draw and the arrow it lets go are the same one.
    const r = this.guardRoll;
    if (r?.by === by && sim.time - r.last < 0.1) r.last = sim.time;
    else this.guardRoll = { by, last: sim.time, up: this.rng.next() < (this.personality.reflex ?? 0.7) };
    if (!this.guardRoll!.up) return false;
    input.block = true;
    input.aim = input.face = heading(sub(from, p.pos));
    return true;
  }

  /**
   * With a blade and no shield, running straight at someone with a bow is asking to be shot. From some way off it
   * sneaks, around their line of sight and toward their back. If they are on to it, it runs: straight while
   * they reload, zigzagging while they can shoot. With a shield it does not sneak (`sneaks`), only the rest. Returns whether it moves this way (otherwise: just go for them).
   */
  private approachBow(input: PlayerInput, q: Player, reach: number, sneaks: boolean): boolean {
    const sim = this.sim;
    const p = this.player;
    // (A gang attacks all at once: that is its own tactic.)
    if (!this.tactics || !this.hasBow(q) || this.mode === 'gang') return false;
    const d = dist(p.pos, q.pos);
    if (d < STALK_RUSH || p.action) return false;
    const shot = shotStats(q.item);
    if (d > Math.min(STALK_FROM, shot.maxRange)) return false;
    const now = sim.time;
    let s = this.stalk;
    // (Lost from sight for a while, or someone else: a new approach.)
    if (!s || s.id !== q.id || now - s.last > 5) s = this.stalk = { id: q.id, since: now, last: now, lookedAt: null };
    s.last = now;
    const toP = heading(sub(p.pos, q.pos));
    const off = angleDiff(toP, q.facing);
    const looks = Math.abs(off) < LOOKS_AT && sim.canSeePlayer(q, p);
    if (!looks) s.lookedAt = null;
    else s.lookedAt ??= now;
    const aims = looks && q.action?.kind === 'draw';
    const noticed = s.lookedAt !== null && now - s.lookedAt > STALK_NOTICED;
    const reloading = !q.action && q.readyAt > now;
    if (reloading && (looks || !p.sneaking) && (d - reach) / sprintSpeed(p.skills) < q.readyAt - now + shot.draw) {
      // Their next shot comes too late.
      this.moveTo(input, q.pos, p.stamina > 0.3);
      return true;
    }
    if (aims || noticed) {
      if (!this.nav.clearLine(p.pos, q.pos, this.sim.closedGates())) return false;
      if (now >= this.weaveUntil) {
        this.strafe *= -1;
        this.weaveUntil = now + this.rng.range(WEAVE_MIN, WEAVE_MAX);
      }
      this.steer(input, add(p.pos, scale(fromHeading(toP + Math.PI + WEAVE_ANGLE * this.strafe), 4)), p.stamina > 0.3);
      return true;
    }
    if (!sneaks || now - s.since > STALK_PATIENCE) return false;
    const behind = !sim.inView(q, p.pos);
    // Behind someone who walks on, it has to keep up, and they cannot see it anyway.
    if (behind && len(q.vel) > WALK_SPEED * SNEAK_SPEED * 0.8) return false;
    input.sneak = true;
    if (behind) this.moveTo(input, q.pos, false);
    else {
      // Around them, away from where they look, closing in on the way.
      const side = off >= 0 ? 1 : -1;
      const at = add(q.pos, scale(fromHeading(q.facing + side * Math.min(Math.PI, Math.abs(off) + 0.7)), Math.max(STALK_RUSH, d * 0.75)));
      this.moveTo(input, at, false);
    }
    return true;
  }

  /**
   * Look for someone who slipped out of sight: first where they were last seen,
   * then the hiding places around it (see Search).
   */
  private searchFor(input: PlayerInput, id: number) {
    const p = this.player;
    const s = this.sightings.get(id)!;
    let sr = this.search;
    if (!sr || sr.target !== id || sr.since !== s.t) {
      // A fresh trail (just lost them, or heard them somewhere): start from there.
      sr = this.search = {
        target: id,
        since: s.t,
        from: { ...s.pos },
        dir: len(s.vel) > 0.5 ? norm(s.vel) : null,
        looked: [],
        checked: [],
        spot: null,
        staring: null,
      };
    }
    const last = sr.looked[sr.looked.length - 1];
    if (!last || dist(last, p.pos) > 1.5) sr.looked.push({ ...p.pos });
    if (sr.spot && this.searched(sr, sr.spot)) sr.spot = null;
    if (!sr.spot) sr.spot = this.nextSearchSpot(sr);
    if (!sr.spot) {
      // Looked everywhere they could be: the trail has gone cold.
      this.sightings.delete(id);
      this.search = null;
      return;
    }
    const d = dist(p.pos, sr.spot.pos);
    if (sr.spot.stare && d < STARE_FROM) {
      // Close enough: stand and stare at it, a little longer than it takes to spot someone.
      // (No need to walk up to it: a devil looks precisely enough from a few meters.)
      sr.staring ??= this.sim.time;
      if (d > 0.2) input.face = heading(sub(sr.spot.pos, p.pos));
      if (this.sim.time - sr.staring >= SPOT_SECONDS + 0.5) {
        sr.checked.push({ ...sr.spot.pos });
        sr.spot = null;
        sr.staring = null;
      }
      return;
    }
    sr.staring = null;
    this.moveTo(input, sr.spot.pos, d > 14 && p.stamina > 2);
  }

  private searched(sr: Search, spot: SearchSpot): boolean {
    if (spot.stare) return sr.checked.some((c) => dist(c, spot.pos) < 0.5);
    return sr.looked.some((l) => dist(l, spot.pos) < spot.r);
  }

  /**
   * The most promising place not yet looked at: close to the devil, close to where
   * the prey vanished, ahead of the way they were going, and good cover.
   */
  private nextSearchSpot(sr: Search): SearchSpot | null {
    const sim = this.sim;
    const w = sim.world;
    const p = this.player;
    const age = sim.time - sr.since;
    // How far a sneaker could have got by now.
    const reach = Math.min(SEARCH_MAX_RADIUS, 5 + WALK_SPEED * SNEAK_SPEED * age);
    const options: { spot: SearchSpot; bonus: number }[] = [{ spot: { pos: sr.from, r: 2 }, bonus: 10 }];
    if (sr.dir) {
      for (let k = 5; k <= reach; k += 5) options.push({ spot: { pos: add(sr.from, scale(sr.dir, k)), r: 4 }, bonus: 3 });
    }
    // Bushes and trees are stared at from close by: someone hidden there is a narrow target.
    for (const b of w.bushesNear(sr.from, reach)) options.push({ spot: { pos: b.pos, r: 1.6, stare: true }, bonus: 5 });
    for (const t of w.treesNear(sr.from, reach)) {
      const side = t.trunkRadius + 1;
      const toward = dist(t.pos, p.pos) > 0.1 ? norm(sub(p.pos, t.pos)) : v(1, 0);
      options.push({ spot: { pos: add(t.pos, scale(toward, side)), r: side + 1.2, stare: true }, bonus: 2 });
    }
    // Some open ground in a ring, for someone standing still in the open.
    for (let k = 0; k < 8; k++) {
      options.push({ spot: { pos: add(sr.from, scale(fromHeading((k / 8) * Math.PI * 2), reach * 0.6)), r: 4.5 }, bonus: 0 });
    }
    let best: SearchSpot | null = null;
    let bestScore = Infinity;
    for (const { spot, bonus } of options) {
      if (this.nav.isBlocked(spot.pos) || this.searched(sr, spot)) continue;
      let score = dist(p.pos, spot.pos) + 0.6 * dist(sr.from, spot.pos) - bonus * 2;
      if (sr.dir) {
        const off = sub(spot.pos, sr.from);
        if (len(off) > 1) score -= 5 * (norm(off).x * sr.dir.x + norm(off).z * sr.dir.z);
      }
      score += this.rng.range(0, 2); // not every devil searches in the same order
      if (score < bestScore) {
        bestScore = score;
        best = spot;
      }
    }
    return best;
  }

  private angel(input: PlayerInput) {
    const sim = this.sim;
    const p = this.player;
    // Go after the nearest devil it can see, or one it saw not long ago.
    let best: Player | undefined;
    let bestAt: Vec2 = p.pos;
    let bestD = 90;
    let bestSeen = false;
    for (const q of sim.players) {
      if (q === p || q.ghost || q.quest?.kind !== 'devil' || this.outOfReach(q)) continue;
      const seen = sim.canSeePlayer(p, q);
      const s = this.sightings.get(q.id);
      if (!seen && (!s || sim.time - s.t > 10)) continue;
      const at = seen ? q.pos : s!.pos;
      const d = dist(p.pos, at) + (seen ? 0 : 6);
      if (d < bestD) {
        bestD = d;
        best = q;
        bestAt = at;
        bestSeen = seen;
      }
    }
    if (!best) {
      // No devils in sight: follow the devil finding ritual's compass, or perform the ritual now and then.
      const sensed = sim.sensedDevil(p);
      if (sensed) {
        this.sightings.set(sensed.id, { pos: { ...sensed.pos }, vel: { ...sensed.vel }, t: sim.time });
        this.moveTo(input, sensed.pos, dist(p.pos, sensed.pos) > 6 && p.stamina > 1);
        return;
      }
      if (!this.alert && !p.devilSense && sim.time - this.devilRitualAt > DEVIL_RITUAL_EVERY && sim.canRitual(p, 'devil')) {
        this.devilRitualAt = sim.time;
        this.ritualWanted = 'devil';
        return;
      }
      // Nothing to go on: gather flowers while keeping watch.
      this.gather(input);
      return;
    }
    this.targetPlayer = best.id;
    const d = dist(p.pos, bestAt);
    if (!bestSeen && d < 2) {
      // Not here any more: forget that lead.
      this.sightings.delete(best.id);
      return;
    }
    if (!bestSeen) {
      this.moveTo(input, bestAt, d > 6 && p.stamina > 1);
      return;
    }
    this.engage(input, best);
  }

  /**
   * Someone without a quest who spots a threat (a devil, or someone out for revenge on it) may sneak into the nearest bush (or behind a
   * tree) away from it and keep still until it has gone. Found anyway: run.
   * Returns whether it is busy hiding or fleeing.
   */
  private takeCover(input: PlayerInput): boolean {
    const sim = this.sim;
    const p = this.player;
    if (busy(p)) {
      // On a quest or in a duel it fights instead.
      this.hiding = null;
      return false;
    }
    const from = this.hiding ? sim.player(this.hiding.from) : this.alert;
    if (sim.time < this.fleeUntil && from && !from.ghost) {
      this.steer(input, add(p.pos, scale(norm(sub(p.pos, from.pos)), 5)), true);
      return true;
    }
    if (!from || !this.threat(from)) {
      this.hiding = null;
      return false;
    }
    if (!this.hiding) {
      const key = `${from.id}:${from.quest?.until ?? 0}`;
      if (!this.hideRolls.has(key)) {
        if (this.hideRolls.size > 50) this.hideRolls.clear();
        this.hideRolls.set(key, this.rng.next() < (this.caution));
      }
      if (!this.hideRolls.get(key)) return false;
      this.hiding = { from: from.id, ...this.hidingSpot(from) };
    }
    const seen = sim.canSeePlayer(p, from);
    const s = this.sightings.get(from.id);
    const d = dist(p.pos, from.pos);
    if ((seen && d > HIDE_CLEAR) || (!seen && (!s || sim.time - s.t > HIDE_CALM_SECONDS))) {
      this.hiding = null; // it has gone
      return false;
    }
    if (seen && d < HIDE_FOUND && from.hideWidth === null) {
      // Found: run for it.
      this.hiding = null;
      this.fleeUntil = sim.time + FLEE_SECONDS;
      this.steer(input, add(p.pos, scale(norm(sub(p.pos, from.pos)), 5)), true);
      return true;
    }
    input.sneak = true;
    const h = this.hiding;
    const there = dist(p.pos, h.spot) < (h.inBush ? 0.5 : 0.8);
    if (!there) this.moveTo(input, h.spot, false);
    return true;
  }

  /** The nearest bush away from the threat; otherwise the far side of a tree; otherwise just away. */
  private hidingSpot(from: Player): { spot: Vec2; inBush: boolean } {
    const sim = this.sim;
    const p = this.player;
    const away = dist(p.pos, from.pos) > 0.1 ? norm(sub(p.pos, from.pos)) : v(1, 0);
    const toThreat = dist(p.pos, from.pos);
    let best: { spot: Vec2; inBush: boolean } | null = null;
    let bestScore = Infinity;
    for (const b of sim.world.bushesNear(p.pos, 14)) {
      if (dist(b.pos, from.pos) < toThreat - 2 || this.nav.isBlocked(b.pos)) continue;
      const score = dist(p.pos, b.pos) - 3 * dot(norm(sub(b.pos, p.pos)), away);
      if (score < bestScore) {
        bestScore = score;
        best = { spot: { ...b.pos }, inBush: true };
      }
    }
    if (best) return best;
    for (const t of sim.world.treesNear(p.pos, 10)) {
      const spot = add(t.pos, scale(norm(sub(t.pos, from.pos)), t.trunkRadius + PLAYER_RADIUS + 0.3));
      if (dist(spot, from.pos) < toThreat - 2 || this.nav.isBlocked(spot)) continue;
      const score = dist(p.pos, spot) + 3;
      if (score < bestScore) {
        bestScore = score;
        best = { spot, inBush: false };
      }
    }
    return best ?? { spot: add(p.pos, scale(away, 6)), inBush: false };
  }

  // ---- perception ----------------------------------------------------------

  /**
   * Who it can see, and what it hears: fighting, shooting, picking, trampling and
   * startled pigeons give away where someone is, even someone sneaking.
   */
  private watchPlayers() {
    const sim = this.sim;
    const p = this.player;
    const now = sim.time;
    let alert: Player | null = null;
    let alertD = HIDE_ALERT;
    for (const q of sim.players) {
      if (q === p) continue;
      if (q.ghost) {
        this.sightings.delete(q.id);
        continue;
      }
      if (!sim.canSeePlayer(p, q)) continue;
      const seen = this.sightings.get(q.id);
      if (seen) {
        seen.pos.x = q.pos.x;
        seen.pos.z = q.pos.z;
        seen.vel.x = q.vel.x;
        seen.vel.z = q.vel.z;
        seen.t = now;
      } else this.sightings.set(q.id, { pos: { ...q.pos }, vel: { ...q.vel }, t: now });
      if (!this.threat(q)) continue;
      const d = dist(p.pos, q.pos);
      if (d < alertD) {
        alertD = d;
        alert = q;
      }
    }
    this.alert = alert;
    const events = sim.events;
    let i = events.length;
    while (i > 0 && events[i - 1].seq > this.heardSeq) i--;
    for (; i < events.length; i++) {
      const e = events[i];
      this.heardSeq = e.seq;
      const range = NOISE[e.type];
      const who = e.involves[0];
      if (!range || !e.at || who === undefined || who === p.id || dist(e.at, p.pos) > range) continue;
      const prev = this.sightings.get(who);
      if (prev && prev.t >= e.t) continue;
      this.sightings.set(who, { pos: { ...e.at }, vel: v(0, 0), t: e.t });
    }
    for (const [id, s] of this.sightings) {
      if (now - s.t > MEMORY_SECONDS || !sim.player(id)) this.sightings.delete(id);
    }
  }

  private perceive() {
    const sim = this.sim;
    const p = this.player;
    this.totems.update(sim, p);
    this.watchPlayers();
    const now = sim.time;
    if (p.ghost) {
      this.known.clear();
      return;
    }
    // Where the flowers it sees now are, on average.
    let seen = 0;
    let off = v(0, 0);
    for (const f of sim.growingFlowers()) {
      if (!sim.canSee(p, f) || !this.atHome(f.pos)) continue;
      this.known.set(f.id, { ...f.pos });
      off = add(off, sub(f.pos, p.pos));
      seen++;
    }
    for (const id of [...this.known.keys()]) {
      const f = sim.flower(id);
      if (!f || f.state !== 'growing' || dist(f.pos, p.pos) > 70) this.known.delete(id);
    }
    if (seen) {
      this.clue = { pos: onMap(add(p.pos, scale(off, 1 / seen))), t: now };
      return;
    }
    if (this.clue && now - this.clue.t > CLUE_SECONDS) this.clue = null;
    // Someone picking something, not a mushroom or meat: that is where the flowers are.
    let nearest = PICKER_SEEN;
    for (const q of sim.players) {
      if (q === p || q.ghost || q.pickTarget === null || sim.picksMushroom(q) || sim.cutsMeat(q)) continue;
      const d = dist(p.pos, q.pos);
      if (d > nearest || !this.atHome(q.pos) || !sim.inView(p, q.pos) || !sim.canSeePlayer(p, q)) continue;
      nearest = d;
      this.clue = { pos: { ...q.pos }, t: now };
    }
  }

  // ---- playing -------------------------------------------------------------

  private hunt(input: PlayerInput) {
    const p = this.player;
    // Re-pick the flower a few times a second, or when the one it was after is gone.
    const cur = this.targetFlower !== null ? this.known.get(this.targetFlower) : undefined;
    let target: { id: number; pos: Vec2 } | null = cur ? { id: this.targetFlower!, pos: cur } : null;
    if (this.retarget || !target) {
      this.retarget = false;
      target = this.chooseTarget();
    }
    this.targetFlower = target ? target.id : null;
    if (target) {
      const d = dist(p.pos, target.pos);
      if (d > PICK_RANGE - 0.4) {
        // Sprint when far, but not close to flowers (sprinting over one tramples it).
        const sprintFrom = this.personality.careless ? 2.5 : 7;
        this.moveTo(input, target.pos, d > sprintFrom && p.stamina > 1 && !p.exhausted);
      }
      if (d <= PICK_RANGE - 0.1) input.interact = true;
      return;
    }
    // It keeps still while the flower finding ritual lasts.
    if (p.ritual?.kind === 'flowerGuide') return;
    // Without a clue, it keeps most of its Sixth sense for other things.
    if (p.senseEnergy >= (this.clue ? SENSE_COST.flowerGuide : senseMax(p.skills) * 0.95) && this.sim.canRitual(p, 'flowerGuide')) {
      input.ritual = 'flowerGuide';
      return;
    }
    this.explore(input);
  }

  // ---- Coin Magnet -------------------------------------------------------

  /** Looks for whoever hides with the crown, or hides with it. */
  private playCrown(input: PlayerInput) {
    const { sim, player: p } = this;
    const spot = p.crown ? sim.crowns.find((c) => c.wearer === p.id) : this.goal?.kind === 'crown' ? this.goal.spot : undefined;
    if (!spot) return;
    if (p.crown) return this.hideCrown(input, spot);
    const wearer = spot.wearer === null ? undefined : sim.player(spot.wearer);
    if (!wearer || sim.canSeePlayer(p, wearer)) {
      // There it is: get to it before the others do.
      const at = wearer ? wearer.pos : spot.pos;
      const d = dist(p.pos, at);
      this.moveTo(input, at, d > 3 && p.stamina > 0.5 && !p.exhausted);
      if (d < CROWN_REACH - 0.2) input.interact = true;
      return;
    }
    this.seekCrown(input, spot, wearer.id);
  }

  /**
   * Looks for whoever hides with the crown, always on the move: from one hiding place to the next, circling each while
   * looking into it. Around the last glint or sighting if there was one, otherwise all around where it was taken.
   */
  private seekCrown(input: PlayerInput, spot: CrownSpot, wearer: number) {
    const { sim, player: p } = this;
    const now = sim.time;
    // The freshest trail. (Where they were when they took it says nothing: they ran off unseen.)
    const seen = this.sightings.get(wearer);
    let trail = spot.known;
    if (seen && seen.t > spot.hiddenAt && seen.t > trail.at) {
      // Off they went, that way: look further on.
      const speed = len(seen.vel);
      trail = { pos: speed > 3 ? onMap(add(seen.pos, scale(seen.vel, CROWN_AHEAD / speed))) : seen.pos, at: seen.t };
    }
    const since = trail.at;
    // Still a long way off, or it was right there a moment ago: run.
    if (dist(p.pos, trail.pos) > (now - trail.at < CROWN_FRESH ? 10 : CROWN_HUNT)) return this.moveTo(input, trail.pos, p.stamina > 2 && !p.exhausted);
    let hunt = this.crownHunt;
    if (hunt?.id !== spot.id || hunt.since !== since) {
      hunt = this.crownHunt = { id: spot.id, since, looked: [], at: null, from: null, way: this.rng.next() < 0.5 ? 1 : -1 };
    }
    if (hunt.from !== null && now - hunt.from > CROWN_SPOT_SECONDS + 0.4) {
      hunt.looked.push(hunt.at!);
      hunt.at = null;
    }
    if (!hunt.at) {
      hunt.at = this.crownHaunt(trail, hunt.looked);
      hunt.from = null;
      // Looked everywhere: once more, for they may have moved.
      if (!hunt.at) hunt.looked = [];
    }
    const at = hunt.at ?? trail.pos;
    const d = dist(p.pos, at);
    if (d > CROWN_CIRCLE + 1) this.moveTo(input, at, d > 9 && p.stamina > 1.5 && !p.exhausted);
    else {
      const off = heading(sub(p.pos, at)) + 0.7 * hunt.way;
      this.moveTo(input, onMap(add(at, scale(fromHeading(off), CROWN_CIRCLE))), false);
    }
    if (hunt.at && d < STARE_FROM) {
      hunt.from ??= now;
      if (d > 0.2) input.face = heading(sub(at, p.pos));
    }
  }

  /** The next bush or tree to look behind for the crown: close by, close to the trail, and not where others look already. */
  private crownHaunt(trail: { pos: Vec2; at: number }, looked: Vec2[]): Vec2 | null {
    const { sim, player: p } = this;
    // How far they can have got since.
    const reach = Math.min(CROWN_HUNT, 12 + WALK_SPEED * 1.4 * (sim.time - trail.at));
    const others = sim.players.filter((q) => q !== p && !q.ghost && within(q.pos, trail.pos, reach + 8) && sim.canSeePlayer(p, q));
    const places = [
      ...sim.world.bushesNear(trail.pos, reach).map((b) => ({ pos: b.pos, cost: 0 })),
      ...sim.world.treesNear(trail.pos, reach).map((t) => ({ pos: t.pos, cost: 5 })),
    ];
    let best: Vec2 | null = null;
    let bestScore = Infinity;
    for (const { pos, cost } of places) {
      if (looked.some((l) => dist(l, pos) < 1)) continue;
      const score =
        cost + 0.7 * dist(p.pos, pos) + 0.4 * dist(trail.pos, pos) + this.rng.range(0, 8) +
        others.reduce((n, q) => n + Math.max(0, 8 - dist(q.pos, pos)), 0);
      if (score < bestScore) {
        bestScore = score;
        best = { ...pos };
      }
    }
    return best;
  }

  /**
   * With the crown on, never in one place for long: it dashes far away while nobody can see it (or the crown has just
   * given it away anyway), and otherwise slips from bush to bush. Runs from whoever sees it and comes close.
   */
  private hideCrown(input: PlayerInput, spot: CrownSpot) {
    const { sim, player: p } = this;
    const now = sim.time;
    const dash = now < p.crown!.veilUntil;
    const glint = spot.glint?.at ?? 0;
    const hunter = dash
      ? undefined
      : sim.players.find((q) => q !== p && !q.ghost && within(q.pos, p.pos, CROWN_FLEE) && sim.canSeePlayer(q, p) && sim.canSeePlayer(p, q));
    let plan = this.crownPlan;
    const there = !!plan && dist(p.pos, plan.hideout) < 0.5;
    if (there && plan!.leaveAt === null) plan!.leaveAt = now + this.rng.range(1, 4);
    const fresh = !plan || plan.id !== spot.id || plan.glint !== glint;
    if (fresh || (hunter && (!plan!.run || there)) || (!dash && plan!.leaveAt !== null && now > plan!.leaveAt)) {
      const flee = dash || !!hunter;
      plan = this.crownPlan = { id: spot.id, hideout: this.crownBush(spot, flee), glint, run: flee, leaveAt: null };
    } else if (!dash && !hunter) plan!.run = false;
    const d = dist(p.pos, plan!.hideout);
    // (Crouching before it can be seen again.)
    const run = plan!.run && d > 1.5 && (!dash || p.crown!.veilUntil - now > 0.3);
    input.sneak = !run;
    if (d > 0.4) this.moveTo(input, plan!.hideout, run && p.stamina > 0.3 && !p.exhausted);
  }

  /**
   * The next bush to hide in with the crown, anywhere: fleeing, as far as it can get from the others and from here; otherwise
   * one not too far and close to someone with coins. With nobody around to steal from, back toward where they look for it.
   */
  private crownBush(spot: CrownSpot, flee: boolean): Vec2 {
    const { sim, player: p } = this;
    const seen = sim.players.filter((q) => q !== p && !q.ghost && within(q.pos, p.pos, CROWN_HUNT + 15) && sim.canSeePlayer(p, q));
    const lonely = !sim.crownSeekers(spot).length;
    let best: Vec2 | null = null;
    let bestScore = Infinity;
    for (const b of sim.world.bushesNear(p.pos, CROWN_RUN)) {
      const d = dist(b.pos, p.pos);
      if (d < CROWN_MOVE || this.nav.isBlocked(b.pos)) continue;
      const nearest = Math.min(flee ? 40 : 15, ...seen.map((q) => dist(q.pos, b.pos)));
      // Unseen, it creeps up on someone: close enough to empty their pockets, not so close that they bump into it.
      const prey = Math.min(CROWN_STEAL_RANGE + 10, ...seen.filter((q) => q.coins > 0).map((q) => dist(q.pos, b.pos)));
      let score = flee ? -1.5 * nearest - 0.7 * d + this.rng.range(0, 10) : 0.4 * d + 2 * Math.abs(prey - CROWN_PREY) + this.rng.range(0, 15);
      if (lonely) score += 1.5 * dist(spot.known.pos, b.pos);
      // Not right past someone.
      const way = norm(sub(b.pos, p.pos));
      for (const q of seen) {
        const to = sub(q.pos, p.pos);
        const along = to.x * way.x + to.z * way.z;
        if (along > 0 && along < d && Math.abs(to.x * way.z - to.z * way.x) < 4) score += 20;
      }
      if (score < bestScore) {
        bestScore = score;
        best = { ...b.pos };
      }
    }
    return best ?? sim.world.findLand(this.rng, p.pos, CROWN_MOVE, CROWN_RUN, this.home);
  }

  // ---- mushrooms and deer -----------------------------------------------------

  /** Whose pocket it is after, until when; and when it looks for the next one. */
  private stealFrom: { id: number; until: number } | null = null;
  private nextStealAt = 0;
  /** Whom it found to be robbed already, and until when it leaves them alone. */
  private readonly emptyPockets = new Map<number, number>();

  /** Where it goes to find people to steal from, while it sees nobody. */
  private prowlTo: Vec2 | null = null;

  /** On a thief's quest: whether it is after someone's pocket. It goes on with the one it chose, or chooses one. */
  private stealing(): boolean {
    const { sim, player: p } = this;
    if (p.ride) return false;
    const s = this.stealFrom;
    if (s) {
      const q = sim.player(s.id);
      // (If something else came up in between, that was that.)
      // Caught in the act: it leaves them alone for a good while.
      if (q && sim.caughtStealing(p, q)) this.emptyPockets.set(q.id, sim.time + STEAL_COOLDOWN);
      // With a hand in their pocket it goes on, whatever else it thinks of.
      else if (q && p.steal?.victim === q.id) return true;
      else if (this.mode === 'steal' && q && sim.time < s.until && !sim.robbing.has(p.id) && this.robbable(q, STEAL_SIGHT * 1.5)) return true;
      this.stealFrom = null;
      this.nextStealAt = sim.time + STEAL_REST;
      return false;
    }
    if (sim.time < this.nextStealAt) return false;
    this.nextStealAt = sim.time + STEAL_LOOK;
    // The closest who is not going anywhere: a sneaker does not keep up with a walker.
    const marks = sim.players.filter((q) => !q.sneaking && len(q.vel) < WALK_SPEED * SNEAK_SPEED && this.robbable(q, STEAL_SIGHT));
    if (!marks.length) return false;
    const q = marks.reduce((a, b) => (dist(p.pos, b.pos) < dist(p.pos, a.pos) ? b : a));
    this.stealFrom = { id: q.id, until: sim.time + STEAL_PATIENCE };
    this.prowlTo = null;
    return true;
  }

  /** Whether q is worth sneaking up on: in sight, this close, with coins on their name tag, and not out to kill. */
  private robbable(q: Player, range: number): boolean {
    const { sim, player: p } = this;
    if (q === p || q.ghost || !within(p.pos, q.pos, range) || (q.coins < STEAL_WORTH && !sim.cargoToSteal(p, q)) || this.outOfReach(q) || this.threat(q)) return false;
    return (this.emptyPockets.get(q.id) ?? 0) <= sim.time && sim.canSeePlayer(p, q);
  }

  /** To one of the places where people play, which everyone knows, and then to another. */
  private prowl(input: PlayerInput) {
    const { sim, player: p } = this;
    let to = this.prowlTo;
    if (!to || within(p.pos, to, 12)) {
      const places = [...sim.fields.map((f) => f.arena.center), ...sim.golfCourses.map((c) => c.tee), ...sim.ranges.map((r) => r.arena.center), ...sim.shacks.filter((s) => s.kind === 'town').map((s) => s.pos)];
      const there = places.filter((at) => this.atHome(at) && !within(p.pos, at, 15));
      const some = Array.from({ length: 3 }, () => (there.length ? this.rng.pick(there) : sim.world.findLand(this.rng, p.pos, 30, 60, this.home)));
      to = this.prowlTo = some.reduce((a, b) => (dist(p.pos, b) < dist(p.pos, a) ? b : a));
    }
    this.moveTo(input, to, false);
  }

  /** Sneaks around someone to their back, and holds E there for as long as it takes. */
  private pickPocket(input: PlayerInput) {
    const { sim, player: p } = this;
    const q = this.stealFrom && sim.player(this.stealFrom.id);
    if (!q) return this.prowl(input);
    const d = dist(p.pos, q.pos);
    const toP = heading(sub(p.pos, q.pos));
    input.sneak = d < STEAL_SNEAK;
    // At a wagon, where the crates are.
    const wagon = sim.cargoToSteal(p, q) ? sim.wagonOf(q) : undefined;
    if (wagon && !sim.inReach(p, q) && dist(p.pos, wagon.pos) > BIKE_REACH - 0.4) return this.moveTo(input, wagon.pos, false);
    if (sim.inReach(p, q) || p.steal?.victim === q.id) {
      input.face = toP + Math.PI;
      const why = sim.stealProblem(p, q);
      if (q.robbed) {
        // Someone was here before: it finds nothing, and tries someone else.
        this.emptyPockets.set(q.id, sim.time + STEAL_COOLDOWN);
        return;
      }
      if (!why) input.interact = input.pickpocket = true;
      // Right behind their back, and along with them when they turn or move.
      const back = add(q.pos, scale(fromHeading(q.facing), 0.9 - STEAL_RANGE));
      if (!wagon && dist(p.pos, back) > 0.25) this.steer(input, back, false);
      return;
    }
    if (!sim.inView(q, p.pos)) {
      this.moveTo(input, q.pos, false);
      return;
    }
    // Around them, out of the way they look, closing in.
    const off = angleDiff(toP, q.facing);
    const side = off >= 0 ? 1 : -1;
    this.moveTo(input, add(q.pos, scale(fromHeading(q.facing + side * Math.min(Math.PI, Math.abs(off) + 0.8)), Math.max(STEAL_RANGE - 0.3, Math.min(d * 0.8, 8)))), false);
  }

  /** Whether it uses its slingshot on q in a fight. */
  private wantsStun(q: Player): boolean {
    if (this.stunRoll?.id !== q.id) this.stunRoll = { id: q.id, wants: this.rng.next() < lean(STUN_WISH, this.personality) };
    return this.stunRoll.wants;
  }

  /** Goes to the mushroom it is off to pick, sprinting while it can, and picks it. */
  private chaseMushroom(input: PlayerInput) {
    const p = this.player;
    const m = this.forager.going;
    if (!m) return;
    const d = dist(p.pos, m.pos);
    if (d > PICK_RANGE - 0.4) this.moveTo(input, m.pos, d > 3 && p.stamina > 0.5 && !p.exhausted);
    if (d <= PICK_RANGE - 0.1) input.interact = true;
  }

  /** Hunting a bull: on foot to a bike, a bow or some meat, or riding along with the bull. */
  private chaseBull(input: PlayerInput) {
    const p = this.player;
    if (!this.hunting) {
      if (p.ride?.phase === 'riding') input.mount = true;
      return;
    }
    const move = this.hunting(input);
    if (!move) return;
    const brake = () => (input.move = scale(fromHeading(p.facing), 0.06));
    if ('to' in move) {
      this.moveTo(input, move.to, !p.ride && dist(p.pos, move.to) > 5 && p.stamina > 0.5);
      if (move.stop) input.move = scale(input.move, Math.max(0.1, Math.min(1, dist(p.pos, move.to) / 9)));
      return;
    }
    const speed = len(move.vel);
    if (speed < 0.5) brake();
    // Something in the way: it follows where the bull went.
    else if (!this.nav.clearLine(p.pos, onMap(add(p.pos, scale(move.vel, 0.8))), this.sim.shutFor(p))) this.moveTo(input, move.trail, false);
    else {
      this.steer(input, add(p.pos, move.vel), false);
      input.move = scale(input.move, Math.min(1, speed / BIKE_TOP));
    }
  }

  /** Whether it can herd deer now: nothing else on its hands that it has to finish. */
  freeToHerd(): boolean {
    const p = this.player;
    return botType(this.personality) === 'socialite' && !this.driving && !this.hunting && !this.only && !p.ghost && !p.bones && !p.ride && !busy(p) && !p.ritual && !p.duelSeek && !this.shooting && !this.golfing && !this.gang && !this.hiding && !this.protecting && !p.crown && p.crate === null && !this.trader.job && !this.keeper.building;
  }

  /** Whether it can help drive cattle now: as for deer, but anyone may, and it leaves deer and pigeons for it. When its guild `called` it leaves any game. */
  freeToDrive(called = false): boolean {
    const p = this.player;
    return !this.only && !this.hunting && !p.ghost && !p.bones && !p.ride && !busy(p) && !p.ritual && !p.duelSeek && !p.steal && (called || !this.golfing) && !this.gang && !this.hiding && !this.protecting && !p.crown && p.crate === null && !this.trader.job && !this.carter.busy && !this.keeper.building && !this.wantsWeapon();
  }

  /** On its way to a gathering for nobility, which waits for nobody: not the time to start on something else. */
  joinsSurvival(): boolean {
    return this.goal?.kind === 'totem' && this.goal.totem.kind === 'survival';
  }

  /** Does its part in the herding team: goes where the team needs it, and uses its weapon on a deer that is close enough. */
  private herd(input: PlayerInput) {
    const p = this.player;
    const o = this.team?.orders.get(p.id);
    if (!o) return;
    const deer = o.deer !== undefined ? this.sim.deer.find((d) => d.id === o.deer && alive(d)) : undefined;
    const to = deer ? deer.pos : o.to;
    const d = dist(p.pos, to);
    if (d > 1) this.moveTo(input, to, o.sprint && d > (deer ? 1.5 : 5) && p.stamina > 1 && !p.exhausted);
    this.attackDeer(input);
  }

  /** The way closest to this one (heading) where a shot hits nobody: of all ways, the one with the most room if need be. */
  private emptyWay(way: number): number {
    const { sim, player: p } = this;
    const others = sim.players.filter((q) => q !== p && !q.ghost && within(q.pos, p.pos, 20)).map((q) => ({ a: heading(sub(q.pos, p.pos)), wide: Math.atan2(1.5, dist(q.pos, p.pos)) }));
    let best = way;
    let bestRoom = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = way + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
      const room = Math.min(...others.map((o) => Math.abs(angleDiff(o.a, a)) - o.wide));
      if (room > 0) return a;
      if (room > bestRoom) [best, bestRoom] = [a, room];
    }
    return best;
  }

  /** Strikes or shoots the nearest deer, once it is so close that it cannot get away, with no teammate in the way. */
  private attackDeer(input: PlayerInput) {
    const { sim, player: p } = this;
    const cls = weaponClass(p.item);
    if (!killsDeer(p.item)) return;
    const strike = weaponSpec(p.item)?.strike;
    const reach = cls === 'bow' ? HERD_SHOT : (strike?.range ?? SWORD_RANGE);
    let prey: Deer | undefined;
    for (const d of sim.deer) if (alive(d) && dist(p.pos, d.pos) <= reach && (!prey || dist(p.pos, d.pos) < dist(p.pos, prey.pos))) prey = d;
    // A drawn bow cannot be put away: with nothing to shoot, or a friend in the line, it turns out of the circle.
    const away = this.team ? heading(sub(p.pos, prey?.pos ?? sim.players.find((q) => q !== p && !q.ghost && this.team!.members.has(q.id) && within(q.pos, p.pos, 15))?.pos ?? add(p.pos, fromHeading(p.facing + Math.PI)))) : p.facing;
    const putAway = () => {
      input.aim = input.face = this.emptyWay(away);
      input.aimDist = 0; // (into the ground, close by)
    };
    if (!prey || (strike?.minRange && dist(p.pos, prey.pos) < strike.minRange)) {
      if (p.action && cls === 'bow') putAway();
      return;
    }
    // Where it will be when the arrow gets there.
    const lead = cls === 'bow' ? add(prey.pos, scale(prey.vel, dist(p.pos, prey.pos) / shotStats(p.item).speed)) : prey.pos;
    const aim = heading(sub(lead, p.pos)) + this.rng.range(-0.05, 0.05);
    const blocked = this.mateInTheWay(prey);
    input.face = aim;
    input.aimDist = dist(p.pos, lead);
    if (p.action) {
      if (blocked && cls === 'bow') putAway();
      else input.aim = aim;
    } else if (!blocked && sim.time >= p.readyAt) {
      input.use = true;
      input.aim = aim;
    }
  }

  private chooseTarget(): { id: number; pos: Vec2 } | null {
    const sim = this.sim;
    const p = this.player;
    const near = sim.players.filter((o) => o !== p && !o.ghost && Math.abs(o.pos.x - p.pos.x) < 30 && Math.abs(o.pos.z - p.pos.z) < 30);
    let best: { id: number; pos: Vec2 } | null = null;
    let bestScore = Infinity;
    for (const [id, pos] of this.known) {
      let score = dist(p.pos, pos);
      for (const o of near) {
        if (o.pickTarget === id) score += 30;
        else if (dist(o.pos, pos) < Math.min(3, score)) score += 8;
      }
      if (id === this.targetFlower) score -= 2; // a little commitment avoids dithering
      if (score < bestScore) {
        bestScore = score;
        best = { id, pos };
      }
    }
    return best;
  }

  /** Look for flowers: around where it last knew them to be, or anywhere. */
  private explore(input: PlayerInput) {
    const sim = this.sim;
    const p = this.player;
    if (this.clue && !sim.canGetTo(p, this.clue.pos)) this.clue = null;
    const near = this.clue?.pos;
    const w = this.waypoint;
    if (w && !sim.canGetTo(p, w.pos)) this.waypoint = null;
    if (w && (dist(p.pos, w.pos) < 2.5 || sim.time > w.until || (near && dist(w.pos, near) > BLOOM_RADIUS))) this.waypoint = null;
    if (!this.waypoint) {
      const pos = near ? sim.world.findLand(this.rng, near, 0, BLOOM_RADIUS * 0.8, this.home) : sim.world.findLand(this.rng, p.pos, 35, 75, this.home);
      if (!sim.canGetTo(p, pos)) return; // (It thinks of another in a moment.)
      this.waypoint = { pos, until: sim.time + 25 };
    }
    const to = this.waypoint.pos;
    this.moveTo(input, to, dist(p.pos, to) > 12 && p.stamina > 2);
  }

  // ---- movement ------------------------------------------------------------

  /** A town is closed to it: a devil breaks the gate, anyone else thinks of something else to do. */
  private shutOut(input: PlayerInput, goal: Vec2) {
    const p = this.player;
    const cls = weaponClass(p.item);
    const gate = p.quest?.kind === 'devil' && (cls === 'blade' || (cls === 'bow' && p.item !== 'slingshot')) ? this.sim.gateBefore(p, goal) : undefined;
    if (gate) {
      this.breakGate(input, gate);
      return;
    }
    this.goal = this.armTarget = this.shoeTarget = this.shopTarget = null;
    this.keeper.drop();
    this.path = null;
    this.explore(input);
  }

  /** Walk up to a gate and hit it until it comes down. */
  private breakGate(input: PlayerInput, g: WallPiece) {
    const p = this.player;
    const at = closestOn(g, p.pos);
    const d = dist(p.pos, at);
    const reach = weaponClass(p.item) === 'bow' ? 10 : (weaponSpec(p.item)?.strike?.range ?? SWORD_RANGE) - 0.3;
    const least = weaponSpec(p.item)?.strike?.minRange ?? 0;
    if (d > reach || this.sim.wallNet.between(p.pos, add(p.pos, scale(sub(at, p.pos), 0.9)))) {
      // To the outside of its middle.
      const m = wallMiddle(g);
      const out = norm(v(g.a.z - g.b.z, g.b.x - g.a.x));
      const spots = [0, 0.25, -0.25, 0.45, -0.45].map((k) => onMap(add(add(m, scale(sub(g.b, g.a), k)), scale(out, Math.max(1.4, least + 0.5)))));
      // (Not by way of moveTo: that comes back here for a spot it cannot get to.)
      this.walkTo(input, spots.find((s) => this.sim.canGetTo(p, s)) ?? spots[0], d > 12 && p.stamina > 1);
      return;
    }
    input.aim = input.face = heading(sub(at, p.pos));
    input.aimDist = d;
    input.use = !p.action && this.sim.time >= p.readyAt;
  }

  /** Walk toward a goal: straight when the way is clear, otherwise along a planned path. */
  private moveTo(input: PlayerInput, goal: Vec2, sprint: boolean) {
    const p = this.player;
    if (!this.sim.canGetTo(p, goal)) {
      this.shutOut(input, goal);
      return;
    }
    this.walkTo(input, goal, sprint);
  }

  private walkTo(input: PlayerInput, goal: Vec2, sprint: boolean) {
    const p = this.player;
    const shut = this.sim.shutFor(p);
    if (this.detour && this.detour.until > this.sim.time) {
      this.steer(input, this.detour.pos, sprint);
      return;
    }
    const near = dist(p.pos, goal) < 8;
    if (near && this.nav.clearLine(p.pos, goal, shut)) {
      this.path = null;
      this.steer(input, goal, sprint);
      return;
    }
    const t = this.sim.time;
    // At the end of the path, but the goal (someone moving, say) is elsewhere by now: plan again soon.
    const arrived = this.path?.length === 1 && dist(p.pos, this.path[0]) < 0.3 && t - this.pathTime > 0.5;
    if (!this.path || arrived || dist(this.pathGoal, goal) > 2.5 || t - this.pathTime > 5) {
      let road = p.ghost ? null : this.sim.roads.route(p.pos, goal);
      if (road && this.sim.shutOnWay(p, road.points)) road = null;
      this.onRoad = !!road;
      const [on, off] = road ? [road.points[0], road.points[road.points.length - 1]] : [];
      // Along a road it walks from point to point, but not every one of them.
      this.path = road && on && off
        ? [...(this.nav.findPath(p.pos, on, shut) ?? [on]), ...road.points.filter((_, i) => i % 2 === 1), ...(this.nav.findPath(off, goal, shut) ?? [goal])]
        : (this.nav.findPath(p.pos, goal, shut) ?? [goal]);
      this.pathGoal = { ...goal };
      this.pathTime = t;
    }
    const path = this.path;
    while (path.length > 1 && (dist(p.pos, path[0]) < (p.ride ? 2 : 1) || (!this.onRoad && this.nav.clearLine(p.pos, path[1], shut)))) path.shift();
    this.steer(input, path[0], sprint);
  }

  private steer(input: PlayerInput, goal: Vec2, sprint: boolean) {
    const p = this.player;
    const to = sub(goal, p.pos);
    if (len(to) < 0.2) return;
    const dir = norm(to);
    let steer = dir;
    // Steer around tree trunks (and the marker) a few meters ahead.
    const reach = Math.min(3.5, len(to));
    const avoid = (pos: Vec2, r: number) => {
      const rel = sub(pos, p.pos);
      const along = rel.x * dir.x + rel.z * dir.z;
      if (along < 0 || along > reach) return;
      const lateral = sub(rel, scale(dir, along));
      const perp = len(lateral);
      const clearance = r + PLAYER_RADIUS + 0.4;
      if (perp >= clearance) return;
      const away = perp > 1e-3 ? scale(lateral, -1 / perp) : v(-dir.z, dir.x);
      steer = add(steer, scale(away, ((clearance - perp) / clearance) * 2));
    };
    const { world, ranges, fields, shacks } = this.sim;
    for (const o of world.obstaclesNear(p.pos, 4)) avoid(o.pos, o.radius);
    for (const spots of [ranges, fields]) for (const h of spots) if (dist(h.arena.center, p.pos) < 6) avoid(h.arena.center, 0.6);
    for (const t of this.sim.totemsNear(p.pos, 6)) if (!(this.goal?.kind === 'totem' && this.goal.totem === t)) avoid(t.pos, 0.55);
    for (const s of shacks) if (within(s.pos, p.pos, 6) && s !== this.armTarget?.shack) avoid(shackBody(s).pos, shackRadius(s));
    for (const d of this.sim.decorNear(p.pos, 4.5)) if (decorSpec(d.kind).radius) avoid(d.pos, decorSpec(d.kind).radius);
    input.move = norm(steer);
    // Keep a sprint going a moment, so speed does not flicker between walking and running.
    if (sprint) this.sprintUntil = this.sim.time + 0.35;
    input.sprint = sprint || (this.sim.time < this.sprintUntil && !this.player.exhausted);
  }

  private checkStuck() {
    const p = this.player;
    const moved = dist(p.pos, this.lastPos);
    this.lastPos = { ...p.pos };
    const wantsToMove = len(p.input.move) > 0.1;
    if (wantsToMove && moved < 0.15) this.stuckTimer += THINK_INTERVAL;
    else this.stuckTimer = 0;
    if (this.stuckTimer > 0.8) {
      this.stuckTimer = 0;
      const a = this.rng.range(0, Math.PI * 2);
      this.detour = { pos: add(p.pos, v(Math.sin(a) * 3, Math.cos(a) * 3)), until: this.sim.time + 0.8 };
      this.path = null; // replan after the detour
    }
  }
}

const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.z * b.z;

/** Owns all bot brains and tells them when a game ends. */
export class AIDirector {
  readonly brains: BotBrain[] = [];
  /** Bot revivals, and the revival totems walked to for them (the ones they came back at included). trips / revives is the average walks per revival. */
  readonly reviveStats = { revives: 0, trips: 0 };
  private readonly rng: Rng;
  readonly nav: NavGrid;
  /** Where the packs of devils go. */
  readonly packs = new PackLead(this);
  /** AI players that act as captain of their guild. */
  readonly captains: GuildCaptains;
  readonly drovers: Drovers;
  readonly hunters: Hunters;
  readonly masons = new MasonLead(this);
  readonly hovels = new HovelLead(this);
  readonly stables = new StableLead(this);
  /** Whether bots make and take contracts for each other (off: to measure what those do). */
  contractsOn = true;

  constructor(
    readonly sim: Sim,
    seed = 99,
  ) {
    this.rng = new Rng(seed);
    this.nav = new NavGrid(sim.world, () => sim.wallNet);
    this.manners = new Manners(sim);
    this.captains = new GuildCaptains(this, seed);
    this.drovers = new Drovers(this, seed);
    this.hunters = new Hunters(this, seed);
  }

  /** Players at or headed for each game spot and totem (t<id>), refreshed twice a second. */
  private crowdCounts = new Map<string, number>();
  private byPlayer = new Map<number, BotBrain>();
  private crowdTimer = 0;
  private readonly manners: Manners;
  private mannersTimer = 0;
  /** The kinds of shack bots may build now, the scarcest first. */
  /** Per strip of the world (one for a world of one zone): the kinds of shack there are too few of, the scarcest first. */
  private shortages: ShackKind[][] = [];
  /** Per strip and kind of shack: how many built by players stood at the last count, and when the ones lost lately went. */
  private readonly shackCounts = new Map<string, { count: number; lost: number[] }>();

  /**
   * Finds the kinds of shack there are too few of. All that players built count, whether human or bot. In a mixed world each
   * zone's strip counts on its own: its zone's kinds, for the players in it.
   */
  private countShacks() {
    const sim = this.sim;
    const w = sim.world;
    this.shortages = w.strips.map((zone, k) => {
      const here = (q: Vec2) => w.stripAt(q) === k;
      const crowd = w.mixed ? sim.headcount().filter((q) => here(q.pos)).length : sim.headcount().length;
      const short: { kind: ShackKind; share: number }[] = [];
      for (const kind of zone.botShacks) {
        const count = sim.shacks.filter((s) => s.kind === kind && s.owner >= 0 && here(s.pos)).length;
        const key = `${k}:${kind}`;
        const c = this.shackCounts.get(key) ?? { count, lost: [] };
        this.shackCounts.set(key, c);
        for (let i = count; i < c.count; i++) c.lost.push(sim.time);
        c.count = count;
        c.lost = c.lost.filter((t) => sim.time - t < REBUILD_WAIT);
        const enough = enoughShacks(kind, crowd, zone);
        // (One that a bot is on its way to build counts already.)
        const coming = this.brains.filter((b) => b.building === kind && here(b.player.pos)).length;
        if (count + coming + c.lost.length < enough) short.push({ kind, share: count / enough });
      }
      return short.sort((a, b) => a.share - b.share).map((x) => x.kind);
    });
  }

  private countCrowds() {
    const sim = this.sim;
    const counts = new Map<string, number>();
    const bump = (k: string) => counts.set(k, (counts.get(k) ?? 0) + 1);
    const goalOf = new Map<number, string>();
    for (const b of this.brains) {
      const g = b.goal;
      if (b.player.ghost) {
        if (b.reviveTarget !== null) goalOf.set(b.player.id, `r${b.reviveTarget}`);

      } else if (g) goalOf.set(b.player.id, goalKey(g));
    }
    for (const p of sim.players) {
      const goal = goalOf.get(p.id);
      if (p.ghost && !goal) continue;
      if (goal) {
        bump(goal);
        continue;
      }
      // Humans count where they are.
      const f = sim.fieldOf(p);
      if (f) bump(`b${f.arena.id}`);
      const r = sim.ranges.find((x) => dist(p.pos, x.arena.center) < x.arena.radius + 6);
      if (r) bump(`s${r.arena.id}`);
      const c = sim.crownNear(p);
      if (c) bump(`c${c.id}`);
    }
    this.crowdCounts = counts;
  }

  add(player: Player, personality: Personality): BotBrain {
    const brain = new BotBrain(this.sim, player, personality, new Rng(Math.floor(this.rng.next() * 1e9)), this.nav);
    brain.headsFor = (from, to) => {
      const c = this.crowdCounts;
      if (from) c.set(goalKey(from), Math.max(0, (c.get(goalKey(from)) ?? 0) - 1));
      if (to) c.set(goalKey(to), (c.get(goalKey(to)) ?? 0) + 1);
    };
    brain.crowd = (key, self) => {
      const n = this.crowdCounts.get(key) ?? 0;
      const g = self.goal;
      const mine = self.player.ghost
        ? key === `r${self.reviveTarget}`
        : g && goalKey(g) === key;
      return Math.max(0, n - (mine ? 1 : 0));
    };
    const strip = () => this.sim.world.stripAt(brain.player.pos);
    brain.shortages = () => this.shortages[strip()] ?? [];
    brain.makesContracts = () => this.contractsOn;
    brain.masonLead = () => this.masons;
    brain.hovelLead = () => this.hovels;
    brain.leftOpen = (kind, at) => !!this.shackCounts.get(`${this.sim.world.stripAt(at)}:${kind}`)?.lost.length;
    brain.stableLead = () => this.stables;
    brain.onBuild = (kind) => {
      const k = strip();
      if (this.shortages[k]) this.shortages[k] = this.shortages[k].filter((x) => x !== kind);
    };
    brain.onRevived = (trips) => {
      this.reviveStats.revives++;
      this.reviveStats.trips += trips;
    };
    brain.couldAsk = (f) =>
      botType(personality) === 'socialite' && f.reserve > 0 &&
      this.sim.players.some((h) => this.canAsk(player, h) && within(h.pos, f.arena.center, BALL_INVITE_RANGE) && within(h.pos, player.pos, 2 * BALL_INVITE_RANGE));
    brain.playsAt = (q, f) => {
      const g = this.byPlayer.get(q.id)?.goal;
      return g ? g.kind === 'ball' && g.field === f : within(q.pos, f.arena.center, f.arena.radius + 4);
    };
    // In a mixed world it stays in the square it starts in, its favorite zone: also when another host takes over.
    if (this.sim.world.mixed) brain.home = strip();
    settle(brain);
    for (const part of [brain.keeper, brain.forager, brain.kiter, brain.carter, brain.trader, brain.mason, brain.golfer, brain.decorator, brain.bones]) settle(part);
    this.brains.push(brain);
    this.byPlayer.set(player.id, brain);
    return brain;
  }

  update(dt: number) {
    this.playZero();
    this.crowdTimer -= dt;
    if (this.crowdTimer <= 0) {
      this.crowdTimer = 0.5;
      this.countCrowds();
      this.organizeGangs();
      this.packs.update();
      this.captains.update();
      this.masons.update();
      this.hovels.update();
      this.stables.update();
      this.countShacks();
    }
    this.drovers.update();
    this.hunters.update();
    this.teamTimer -= dt;
    if (this.teamTimer <= 0) {
      this.teamTimer = 0.25;
      this.organizeTeams();
    }
    this.mannersTimer -= dt;
    if (this.mannersTimer <= 0) {
      this.mannersTimer = 0.25;
      this.manners.update(this.brains);
      this.findPlayers();
    }
    for (const b of this.brains) {
      b.update(dt);
      // None of them kills a cow for something else it is after. (What they shoot at a bull hits nothing else.)
      const { player: p } = b;
      // (These bots leave it to people to challenge the gods, also when they hold E for something else next to that totem. It is no rule: another kind of bot can.)
      if (p.input.interact && this.sim.challengeTotemFor(p)) p.input = { ...p.input, interact: false };
      if (p.input.use && !b.hunting && this.sim.cowInTheWay(p, p.input.aim ?? p.input.face ?? p.facing)) p.input = { ...p.input, use: false };
    }
  }

  /** Skeleton zero comes and goes by itself (see rules/bones.ts): it is played while it is there, like any bot that is a skeleton. */
  private playZero() {
    const { sim } = this;
    if (!sim.curses.length) return;
    for (const b of [...this.brains]) if (this.zeros.has(b.player.id) && sim.player(b.player.id) !== b.player) {
      this.zeros.delete(b.player.id);
      this.remove(b.player.id);
    }
    for (const p of sim.players) if (sim.isZero(p) && !this.zeros.has(p.id)) {
      this.zeros.add(p.id);
      if (!this.byPlayer.has(p.id)) this.add(p, { ...BOT_TYPES['pack hunter'] });
    }
  }
  private readonly zeros = new Set<number>();

  /** Stop playing a bot (its player is about to leave the game). */
  remove(playerId: number) {
    const i = this.brains.findIndex((b) => b.player.id === playerId);
    if (i >= 0) this.brains.splice(i, 1);
    this.byPlayer.delete(playerId);
    for (const g of this.gangs.values()) g.members.delete(playerId);
    for (const t of this.teams) t.members.delete(playerId);
  }

  /** The gangs hunting groups of nobles, by group. */
  readonly gangs = new Map<string, Gang>();
  /** Which bots rolled to join a gang against which group: one roll each. */
  private gangRolls = new Map<string, boolean>();

  /** Whether a bot is free to be in a gang: alive, and with no quest but a devil's. */
  private canGang(b: BotBrain): boolean {
    const p = b.player;
    return !p.ghost && !p.bones && !b.raid && !b.shooting && !b.protecting && !p.ritual && !p.duel && (!p.quest || p.quest.kind === 'devil');
  }

  /**
   * Bands bots together against each group of nobles: shares what members see,
   * recruits until the gang outnumbers the group, chooses a rally point out of the
   * nobles' sight, and says when to attack.
   */
  private organizeGangs() {
    const sim = this.sim;
    const groups = new Map<string, Player[]>();
    for (const q of sim.players) {
      if (q.ghost || q.quest?.kind !== 'survival') continue;
      const g = q.quest.group!;
      groups.set(g, [...(groups.get(g) ?? []), q]);
    }
    for (const [id, g] of this.gangs) {
      if (groups.has(id)) continue;
      for (const m of g.members) {
        const b = this.byPlayer.get(m);
        if (b?.gang === g) b.gang = null;
      }
      this.gangs.delete(id);
    }
    for (const [id, prey] of groups) {
      let g = this.gangs.get(id);
      if (!g) {
        g = { group: id, members: new Set(), intel: null, rally: null, rallyFor: null, attacking: false, since: sim.time };
        this.gangs.set(id, g);
      }
      // Drop members who died, left or took on something else.
      for (const m of [...g.members]) {
        const b = this.byPlayer.get(m);
        if (!b || !this.canGang(b)) {
          g.members.delete(m);
          if (b?.gang === g) b.gang = null;
        }
      }
      // What the gang knows: where nobles are, which all can see, or seen by a member.
      for (const q of prey) {
        const at = sim.isRevealed(q) ? { pos: { ...q.pos }, t: sim.time } : undefined;
        let best = at;
        for (const m of g.members) {
          const s = this.byPlayer.get(m)?.sightings.get(q.id);
          if (s && (!best || s.t > best.t)) best = { pos: { ...s.pos }, t: s.t };
        }
        if (best && (!g.intel || best.t > g.intel.t)) g.intel = best;
      }
      if (g.intel && sim.time - g.intel.t > GANG_INTEL_SECONDS) {
        g.intel = null;
        g.attacking = false;
      }
      if (!g.intel) continue;
      // Recruit the nearest willing bots until the gang outnumbers them.
      const want = prey.length + 1;
      if (g.members.size < want) {
        const free = this.brains
          .filter((b) => !b.gang && !prey.includes(b.player) && this.canGang(b) && dist(b.player.pos, g!.intel!.pos) < GANG_RECRUIT_RANGE)
          .sort((a, b) => dist(a.player.pos, g!.intel!.pos) - dist(b.player.pos, g!.intel!.pos));
        for (const b of free) {
          if (g.members.size >= want) break;
          const key = `${b.player.id}:${id}`;
          if (!this.gangRolls.has(key)) {
            if (this.gangRolls.size > 500) this.gangRolls.clear();
            this.gangRolls.set(key, this.rng.next() < lean(GANG_WISH, b.personality));
          }
          if (!this.gangRolls.get(key)) continue;
          g.members.add(b.player.id);
          b.gang = g;
        }
      }
      // The rally point: some way from the nobles, on the side where the gang comes from.
      const members = [...g.members].map((m) => this.byPlayer.get(m)!.player);
      if (!members.length) continue;
      if (!g.rally || !g.rallyFor || dist(g.rallyFor, g.intel.pos) > 8) {
        const from = members[0].pos;
        const dir = dist(from, g.intel.pos) > 1 ? norm(sub(from, g.intel.pos)) : v(1, 0);
        g.rally = sim.world.findLand(this.rng, onMap(add(g.intel.pos, scale(dir, GANG_RALLY_DIST))), 0, 4);
        g.rallyFor = { ...g.intel.pos };
      }
      // Attack when the gang outnumbers them, or matches them after a long wait; regroup when it is outnumbered.
      const there = members.filter((q) => dist(q.pos, g!.rally!) < GANG_RALLY_NEAR || dist(q.pos, g!.intel!.pos) < GANG_RALLY_DIST).length;
      if (!g.attacking) {
        g.attacking = there > prey.length || (sim.time - g.since > GANG_PATIENCE && there >= prey.length);
      } else if (members.length < prey.length) {
        g.attacking = false;
        g.since = sim.time;
      }
    }
  }

  /** The herding teams of socialites. */
  readonly teams: HerdTeam[] = [];
  private teamTimer = 0;
  private readonly teamRng = new Rng(7919);

  /** Brings socialites together in teams, and tells each member what to do. */
  private organizeTeams() {
    const { sim, teams } = this;
    if (!sim.herdCount) return;
    sim.world.strips.forEach((_, k) => this.armHunter(k));
    const hunts = (b: BotBrain | undefined) => killsDeer(b?.player.carried);
    for (let i = teams.length - 1; i >= 0; i--) {
      const t = teams[i];
      for (const id of [...t.members]) if (!this.byPlayer.get(id)?.freeToHerd()) this.leaveTeam(t, id, 10);
      const waited = sim.time - t.since;
      if (t.phase === 'gather' && waited > TEAM_WAIT) for (const id of [...t.members]) if (dist(sim.player(id)!.pos, t.at) > TEAM_NEAR) this.leaveTeam(t, id, 10);
      this.recruit(t);
      this.welcome(t);
      const asking = t.phase === 'gather' && t.members.size >= TEAM_MIN - 1 && [...t.invited.values()].some((x) => sim.time - x.t < INVITE_WAIT);
      if ((asking || (t.members.size + t.guests.size >= TEAM_MIN && this.armed(t))) && (t.phase === 'gather' || waited <= TEAM_PATIENCE)) continue;
      for (const id of [...t.members]) this.leaveTeam(t, id, waited > TEAM_PATIENCE ? TEAM_REST : 10);
      teams.splice(i, 1);
    }
    // A new team, around the hunter with the most free others close by. No more teams than herds, in each strip.
    sim.world.strips.forEach((_, k) => {
      if (teams.filter((t) => t.strip === k).length >= this.herdsIn(k)) return;
      const free = this.brains.filter((b) => this.canTeam(b) && (b.home ?? 0) === k);
      if (free.length >= TEAM_MIN && free.some(hunts)) {
        const near = (b: BotBrain) => free.filter((o) => o !== b).map((o) => dist(o.player.pos, b.player.pos)).sort((x, y) => x - y)[TEAM_MIN - 2];
        const first = free.filter(hunts).reduce((a, b) => (near(b) < near(a) ? b : a));
        if (near(first) <= TEAM_RANGE) {
          this.newTeam(first);
        }
      } else {
        // One short, or nobody who can kill a deer: a human close by to ask may be just who they need.
        const host = free.find((b) => {
          const pair = free.filter((o) => dist(o.player.pos, b.player.pos) <= PAIR_RANGE);
          return pair.length >= TEAM_MIN - 1 && sim.players.some((h) => this.canInvite(b, h) && (killsDeer(h.carried) || pair.some(hunts)));
        });
        if (host) this.newTeam(host);
      }
    });
    for (const t of teams) {
      this.invite(t);
      this.leadTeam(t);
    }
  }

  /** How many herds live in this strip of the world. */
  private herdsIn(strip: number): number {
    return this.sim.herdStrips.filter((k) => k === strip).length;
  }

  private newTeam(first: BotBrain) {
    const t: HerdTeam = { strip: first.home ?? 0, members: new Set(), guests: new Set(), invited: new Map(), phase: 'gather', at: { ...first.player.pos }, since: this.sim.time, intel: null, searched: [], orders: new Map() };
    this.joinTeam(t, first);
    this.recruit(t);
    this.teams.push(t);
  }

  /** Whether someone in the team, guests included, carries a weapon that kills deer. */
  private armed(t: HerdTeam): boolean {
    return [...t.members, ...t.guests].some((id) => killsDeer(this.sim.player(id)?.carried));
  }

  /** When each human was last invited, by any team. */
  private readonly invitedAt = new Map<number, number>();

  /** Whether a bot could ask this human to play: it sees them, they have their hands free, and nobody asked them lately. */
  private canAsk(p: Player, h: Player): boolean {
    const { sim } = this;
    return (
      h.isHuman && h !== p && !h.ghost && !h.bones && !h.ride && !busy(h) &&
      sim.time - (this.invitedAt.get(h.id) ?? -Infinity) >= INVITE_EVERY && sim.canSeePlayer(p, h)
    );
  }

  /** Whether a bot can invite this human now: they are close enough, and see the bot. */
  private canInvite(b: BotBrain, h: Player, range = INVITE_RANGE): boolean {
    return this.canAsk(b.player, h) && within(b.player.pos, h.pos, range) && this.sim.canShow(b.player, h);
  }

  /** Socialites alone at a keep-up field, where it takes two to play, invite a human close by and wait for them. */
  private findPlayers() {
    const { sim } = this;
    for (const b of this.brains) {
      if (botType(b.personality) !== 'socialite') continue;
      const p = b.player;
      const f = !p.ghost && b.mode === 'ball' && b.goal?.kind === 'ball' ? b.goal.field : undefined;
      const asked = b.askedToPlay;
      if (asked) {
        const h = sim.player(asked.id);
        const came = !!h && !h.ghost && within(h.pos, asked.field.arena.center, asked.field.arena.radius);
        if (came && f === asked.field) b.show('welcome', h);
        if (!h || came || f !== asked.field || sim.time > asked.until) b.askedToPlay = null;
        continue;
      }
      if (!f || f.balls.length || !f.reserve || !within(p.pos, f.arena.center, f.arena.radius)) continue;
      if (sim.players.some((q) => q !== p && !q.ghost && b.playsAt(q, f))) continue;
      let best: Player | undefined;
      for (const h of sim.players) if (this.canInvite(b, h, BALL_INVITE_RANGE) && (!best || dist(h.pos, p.pos) < dist(best.pos, p.pos))) best = h;
      if (!best) continue;
      b.show('ball', best);
      this.invitedAt.set(best.id, sim.time);
      b.askedToPlay = { id: best.id, field: f, until: sim.time + INVITE_WAIT };
    }
  }

  /** The member closest to a human nearby asks them along, as long as there is room in the team. */
  private invite(t: HerdTeam) {
    if (t.phase === 'close' || t.members.size + t.guests.size >= TEAM_MAX) return;
    for (const h of this.sim.players) {
      if (!h.isHuman || t.guests.has(h.id)) continue;
      // Without a hunter of their own they need one, not just anyone.
      if (!killsDeer(h.carried) && !this.armed(t)) continue;
      const host = this.nearestMember(t, h, (b) => this.canInvite(b, h));
      if (!host) continue;
      host.show('deer', h);
      this.invitedAt.set(h.id, this.sim.time);
      t.invited.set(h.id, { t: this.sim.time, d: dist(host.player.pos, h.pos) });
    }
  }

  /** Whoever was invited and comes over is part of the team, until they walk off. */
  private welcome(t: HerdTeam) {
    const { sim } = this;
    for (const id of t.guests) {
      const h = sim.player(id);
      if (!h || h.ghost || busy(h) || !this.nearestMember(t, h, (b) => within(b.player.pos, h.pos, GUEST_LOST))) t.guests.delete(id);
    }
    for (const [id, { t: at, d: was }] of t.invited) {
      const h = sim.player(id);
      if (!h || h.ghost || sim.time - at > INVITE_WAIT) {
        t.invited.delete(id);
        continue;
      }
      // Time to see the invitation first; and someone who just goes on picking flowers next to them has not joined.
      if (sim.time - at < 1.5 || h.pickTarget !== null || busy(h)) continue;
      const host = this.nearestMember(t, h);
      const d = host ? dist(host.player.pos, h.pos) : Infinity;
      if (!host || d > GUEST_NEAR || (d > was - 2 && d > GUEST_NEAR / 2)) continue;
      t.invited.delete(id);
      t.guests.add(id);
      host.show('welcome', h);
    }
  }

  private nearestMember(t: HerdTeam, h: Player, ok: (b: BotBrain) => boolean = () => true): BotBrain | undefined {
    let best: BotBrain | undefined;
    for (const id of t.members) {
      const b = this.byPlayer.get(id);
      if (b && ok(b) && (!best || dist(b.player.pos, h.pos) < dist(best.player.pos, h.pos))) best = b;
    }
    return best;
  }

  /**
   * Only someone with a bow or a blade can kill a deer, and socialites mostly stay with the slingshot. When there are
   * fewer such hunters than HUNTERS a herd in a strip of the world, one there with the coins for it goes to buy a bow.
   */
  private armHunter(strip: number) {
    const { sim } = this;
    let hunters = 0;
    let first: BotBrain | undefined;
    for (const b of this.brains) {
      if (botType(b.personality) !== 'socialite' || (b.home ?? 0) !== strip) continue;
      const p = b.player;
      if (p.ghost || p.carried !== null || p.coins < weaponSpec('bow')!.price || b.joinsSurvival() || !b.freeToHerd()) b.buysForHunt = false;
      if (b.buysForHunt || (!p.ghost && killsDeer(p.carried))) hunters++;
      else if (!b.team && p.carried === null && p.coins >= weaponSpec('bow')!.price && !b.joinsSurvival() && b.freeToHerd() && (!first || p.coins > first.player.coins)) first = b;
    }
    if (first && hunters < HUNTERS * this.herdsIn(strip) && sim.shacks.some((s) => s.kind === 'ranged')) first.buysForHunt = true;
  }

  private canTeam(b: BotBrain): boolean {
    return !b.team && !b.buysForHunt && !b.askedToPlay && !b.joinsSurvival() && this.sim.time >= b.teamRestUntil && b.freeToHerd();
  }

  private recruit(t: HerdTeam) {
    if (t.members.size + t.guests.size >= TEAM_MAX) return;
    const at = t.phase === 'gather' ? t.at : this.teamMiddle(t);
    const free = this.brains.filter((b) => this.canTeam(b) && (b.home ?? 0) === t.strip && dist(b.player.pos, at) <= TEAM_RANGE).sort((a, b) => dist(a.player.pos, at) - dist(b.player.pos, at));
    for (const b of free.slice(0, TEAM_MAX - t.members.size - t.guests.size)) this.joinTeam(t, b);
  }

  private joinTeam(t: HerdTeam, b: BotBrain) {
    t.members.add(b.player.id);
    b.team = t;
    b.headsFor(b.goal, null);
    b.goal = null; // it chooses afresh afterwards
  }

  private leaveTeam(t: HerdTeam, id: number, rest: number) {
    t.members.delete(id);
    t.orders.delete(id);
    const b = this.byPlayer.get(id);
    if (b?.team !== t) return;
    b.team = null;
    b.teamRestUntil = this.sim.time + rest;
  }

  private teamMiddle(t: HerdTeam): Vec2 {
    const at = [...t.members].map((id) => this.sim.player(id)!.pos);
    if (!at.length) return t.at;
    return onMap(add(at[0], scale(at.reduce((s, p) => add(s, sub(p, at[0])), v(0, 0)), 1 / at.length)));
  }

  /** What the team does next: gather, search, make a circle around the herd, or close in on it. */
  private leadTeam(t: HerdTeam) {
    const { sim } = this;
    const team = [...t.members].map((id) => sim.player(id)!);
    if (t.phase === 'gather') {
      if (team.every((p) => dist(p.pos, t.at) <= TEAM_NEAR) && team.length + t.guests.size >= TEAM_MIN && this.armed(t)) {
        t.phase = 'search';
        t.since = sim.time;
        t.at = this.searchSpot(t);
      }
      for (const p of team) t.orders.set(p.id, { to: t.at, sprint: true });
      if (t.phase === 'gather') return;
    }
    // A kill gives the team new heart.
    for (const d of sim.deer) if (!alive(d) && d.herd === t.intel?.herd) t.since = Math.max(t.since, d.until);
    // The deer any member sees; a team stays with the herd it is after.
    // (In a challenge three are not enough to corner them.)
    const few = team.length + t.guests.size < CHALLENGE_HERD_TEAM;
    const seen = sim.deer.filter((d) => alive(d) && sim.world.stripAt(d.pos) === t.strip && !(few && sim.challenged(d.pos)) && team.some((p) => sim.canSeeDeer(p, d)));
    const middle = this.teamMiddle(t);
    let target = seen.filter((d) => d.herd === t.intel?.herd);
    if (!target.length && seen.length) {
      const near = seen.reduce((a, b) => (dist(b.pos, middle) < dist(a.pos, middle) ? b : a));
      target = seen.filter((d) => d.herd === near.herd);
    }
    if (!target.length) {
      // Nothing in sight: go to where the herd was, otherwise on to somewhere else.
      t.phase = 'search';
      if (t.intel) {
        t.at = t.intel.pos;
        t.intel = null;
      } else if (dist(middle, t.at) < 10) t.at = this.searchSpot(t);
      // Side by side, to see more of the land.
      const way = norm(sub(t.at, middle));
      team.forEach((p, i) => t.orders.set(p.id, { to: onMap(add(t.at, scale(v(way.z, -way.x), (i - (team.length - 1) / 2) * TEAM_ABREAST))), sprint: false }));
      return;
    }
    const last = t.intel?.herd === target[0].herd ? t.intel.pos : middle;
    const focus = onMap(herdMiddle(target, last)!);
    t.intel = { herd: target[0].herd, pos: focus, t: sim.time };
    this.surround(t, team, target, focus);
  }

  /** Spreads the team around the herd, and closes the circle once it has no way out. */
  private surround(t: HerdTeam, team: Player[], deer: Deer[], focus: Vec2) {
    const { sim } = this;
    const nearby = sim.players.filter((q) => !q.ghost && !t.members.has(q.id) && dist(q.pos, focus) <= DEER_AWARE);
    const human = nearby.find((q) => q.isHuman);
    const circle = [...team, ...(human ? [human] : [])].map((p) => ({ p, a: heading(sub(p.pos, focus)), d: dist(p.pos, focus) })).sort((x, y) => x.a - y.a);
    const n = circle.length;
    const step = (2 * Math.PI) / n;
    // Even places around the circle, turned so that everyone has the least to walk. A human stays where they are.
    let turn: number;
    const h = circle.findIndex((c) => c.p === human);
    if (h >= 0) turn = circle[h].a - h * step;
    else {
      const off = circle.map((c, i) => c.a - i * step);
      turn = Math.atan2(off.reduce((s, x) => s + Math.sin(x), 0), off.reduce((s, x) => s + Math.cos(x), 0));
    }
    const gap = widestGap(focus, circle.filter((c) => c.d <= DEER_AWARE).map((c) => c.p.pos));
    const cornered = deer.filter((d) => d.state === 'cornered');
    if (t.phase === 'close') {
      if (!gap || (gap.width > Math.PI && !cornered.length)) t.phase = 'ring';
    } else t.phase = gap && gap.width <= (sim.challenged(focus) ? TEAM_GAP_HARD : TEAM_GAP) && circle.every((c) => c.d <= TEAM_RING + 4 || !t.members.has(c.p.id)) ? 'close' : 'ring';

    // Around a cornered deer they draw the circle in together; once it is tight, the closest who can kill it pounces.
    let catcher: Player | undefined;
    let prey: Deer | undefined;
    if (t.phase === 'close') {
      for (const d of cornered) for (const p of team) if (killsDeer(p.item) && (!catcher || dist(p.pos, d.pos) < dist(catcher.pos, prey!.pos))) [catcher, prey] = [p, d];
    }
    if (prey && gap && gap.width <= Math.PI) {
      const at = prey.pos;
      const around = circle.map((c) => ({ p: c.p, a: heading(sub(c.p.pos, at)) })).sort((x, y) => x.a - y.a);
      const off = around.map((c, i) => c.a - i * step);
      const even = Math.atan2(off.reduce((s, x) => s + Math.sin(x), 0), off.reduce((s, x) => s + Math.cos(x), 0));
      const tight = team.every((p) => dist(p.pos, at) <= TEAM_POUNCE);
      around.forEach(({ p, a }, i) => {
        if (!t.members.has(p.id)) return;
        if (p === catcher && tight) t.orders.set(p.id, { to: at, deer: prey!.id, sprint: true });
        else t.orders.set(p.id, { to: onMap(add(at, scale(fromHeading(a + Math.max(-0.5, Math.min(0.5, angleDiff(even + i * step, a)))), Math.max(TEAM_TIGHT, dist(p.pos, at) - 3)))), sprint: false });
      });
      return;
    }
    circle.forEach(({ p, a, d }, i) => {
      if (!t.members.has(p.id)) return;
      if (p === catcher) {
        t.orders.set(p.id, { to: prey!.pos, deer: prey!.id, sprint: true });
        return;
      }
      const want = turn + i * step;
      if (t.phase === 'close') {
        t.orders.set(p.id, { to: onMap(add(focus, scale(fromHeading(a), cornered.length ? 6 : 4))), sprint: false });
        return;
      }
      // Around the herd rather than through it.
      const off = angleDiff(want, a);
      const far = d > TEAM_RING + 12;
      const at = a + Math.max(-0.7, Math.min(0.7, off));
      const r = TEAM_RING + (Math.abs(off) > 0.7 ? 4 : 0);
      t.orders.set(p.id, { to: onMap(add(focus, scale(fromHeading(at), r))), sprint: far || Math.abs(off) > 0.25 });
    });
  }

  /** Somewhere else to look for a herd: of a few places, the one furthest from where it looked before. */
  private searchSpot(t: HerdTeam): Vec2 {
    const middle = this.teamMiddle(t);
    t.searched.push(middle);
    if (t.searched.length > TEAM_REMEMBERS) t.searched.shift();
    let best = middle;
    let bestD = -1;
    for (let i = 0; i < 8; i++) {
      const c = this.sim.world.findLand(this.teamRng, middle, 50, 90, t.strip);
      const d = Math.min(...t.searched.map((s) => dist(s, c)));
      if (d > bestD) [best, bestD] = [c, d];
    }
    return best;
  }

  brainFor(playerId: number): BotBrain | undefined {
    return this.brains.find((b) => b.player.id === playerId);
  }
}

/**
 * Shares the balls of a field out among the bots playing there, the same for every bot:
 * the ball coming down first goes to the nearest bot that may touch it, the next to the
 * nearest of the rest, and so on. Worked out once per tick.
 */
const shared = new WeakMap<BallField, { time: number; map: Map<number, Ball> }>();
function shareBalls(
  f: BallField,
  sim: Sim,
  playsAt: (q: Player, f: BallField) => boolean,
  timeLeft: (b: Ball) => number,
): Map<number, Ball> {
  const cached = shared.get(f);
  if (cached && cached.time === sim.time) return cached.map;
  const map = new Map<number, Ball>();
  const bots = sim.players.filter((q) => !q.isHuman && !q.ghost && playsAt(q, f));
  for (const b of [...f.balls].sort((x, y) => timeLeft(x) - timeLeft(y))) {
    let best: Player | undefined;
    let bestD = Infinity;
    for (const q of bots) {
      if (map.has(q.id) || !sim.canTouch(q, b)) continue;
      const d = dist(q.pos, b.target);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
    if (best) map.set(best.id, b);
  }
  shared.set(f, { time: sim.time, map });
  return map;
}
