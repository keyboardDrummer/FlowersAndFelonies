import { EMOTE_SECONDS, Emote } from './emotes';
import { BOOT_LIFE, Boot, QUIET_COST, QUIET_REGEN, RUNNER_REGEN, SKATE_RAMP, SKATE_START, SKATE_STOP_LOSS, SKATE_TOP, SKATE_TURN_LOSS, PLAIN_REGEN, WINDED_SPEED, bootSpec, sprintBootRegen, staminaShare } from './boots';
import {
  BIKE_ACCEL,
  BIKE_BOARD_SPEED,
  BIKE_BRAKE,
  BIKE_COAST,
  BIKE_OFF_SECONDS,
  BIKE_ON_SECONDS,
  BIKE_PRICE,
  BIKE_REACH,
  BIKE_REVERSE_ANGLE,
  BIKE_SEAT_GAP,
  BIKE_SECONDS,
  BIKE_TOP,
  BIKE_TURN,
  Bike,
  Ride,
  Seat,
} from './bike';
import {
  HULL_RADIUS,
  HULL_UP,
  PLACES,
  ZEPPELIN_ACCEL,
  ZEPPELIN_BOARD_SPEED,
  ZEPPELIN_BRAKE,
  ZEPPELIN_CLIMB_SPEED,
  ZEPPELIN_HEIGHT,
  ZEPPELIN_HP,
  ZEPPELIN_LADDER_SECONDS,
  ZEPPELIN_LIGHTNING,
  ZEPPELIN_PRICE,
  ZEPPELIN_REACH,
  ZEPPELIN_SEATS,
  ZEPPELIN_SECONDS,
  ZEPPELIN_TOP,
  ZEPPELIN_TURN,
  Zeppelin,
  insideZeppelin,
  onDeck,
} from './zeppelin';
import {
  Rng,
  angleDiff,
  Vec2,
  add,
  along,
  clampLen,
  dist,
  dot,
  fromHeading,
  heading,
  len,
  norm,
  scale,
  setWrapPeriod,
  sub,
  v,
  within,
  wrap, wrapCoord,
  wrapDelta,
} from './math';
import {
  SEEK_ARRIVE,
  SENSE_COST,
  STAMINA_REGEN,
  SeekKind,
  Skills,
  WALK_SPEED,
  hiddenSightRange,
  pigeonSightRange,
  seekCost,
  seekDuration,
  friendSenseDuration,
  senseMax,
  senseRegen,
  sightFactor,
  sightRange,
  sprintSpeed,
  staminaMax,
  totemSightRange,
} from './skills';
import { BLIND_SPOT_ANGLE, PLAYER_RADIUS } from './constants';
import {
  COINS_PER_CROWN,
  CROWN_CLEAR,
  CROWN_CLOSE,
  CROWN_CLOSE_PAY,
  CROWN_DASH,
  CROWN_GAP,
  CROWN_GLINT_EVERY,
  CROWN_GLINT_MIN,
  CROWN_GLINT_SECONDS,
  CROWN_GLINT_SOONER,
  CROWN_HUNT,
  CROWN_LINGER,
  CROWN_PAY_SECONDS,
  CROWN_REACH,
  CROWN_ROAM,
  CROWN_ROOM,
  CROWN_SNEAK,
  CROWN_SPEED,
  CROWN_SPOTS,
  CROWN_SPOT_SECONDS,
  CROWN_STAY,
  CROWN_VEIL,
  CrownSpot,
  Crowned,
} from './crown';
import { Arena, Obstacle, World, insideArena } from './world';
import { Zone, zonePay } from './zones';
import {
  COINS_PER_DEER,
  CORNER_GAP,
  CORNER_SLACK,
  DART_MAX,
  DART_MIN,
  DART_PANIC,
  DART_PAUSE,
  DART_PRESSED,
  DART_SPEED,
  DEER_ALARM,
  DEER_AWARE,
  DEER_GONE_SECONDS,
  DEER_HEIGHT,
  DEER_HIT_RADIUS,
  DEER_LENGTH,
  HERD_TURN,
  HERD_WAY_MAX,
  HERD_WAY_MIN,
  DODGE_REACT,
  DODGE_REACT_CALM,
  calm,
  sureHit,
  POINT_BLANK_AIM,
  DEER_REACT,
  DEER_STILL,
  deerHears,
  deerWatches,
  DEER_RUN,
  DEER_SPEED,
  DEER_STARTLE,
  DODGE_HOP,
  DODGE_LAND,
  DODGE_NOTICE,
  DODGE_SPEED,
  Deer,
  HERD_COUNT,
  HERD_DELAY,
  HERD_SIZE,
  HERD_SPREAD,
  HOP_SPEED,
  VOLLEY_SECONDS,
  alive,
  deerSightRange,
  dodge,
  headingVec,
  widestGap,
} from './herding';
import { COINS_PER_MUSHROOM, MUSHROOM_COUNT, MUSHROOM_DELAY, MUSHROOM_GONE_SECONDS, MUSHROOM_PICK_TIME, MUSHROOM_SECONDS, Mushroom, mushroomSightRange, mushroomSite } from './mushrooms';
import { Outfit, Slot, Wardrobe, cosmetic, price, sanitizeWardrobe, withArticle } from './cosmetics';
import { FREE_TRACK, track } from './tracks';
import {
  DROPPED_SECONDS,
  GRAB_RANGE,
  WEAPON_LIFE, WEAPON_SURVIVAL,
  BASH_RANGE,
  BASH_DELAY,
  BLOCK_ARC,
  BLOCK_COOLDOWN,
  BLOCK_TIME,
  BOW_SHOT,
  SHIELD_SPEED,
  SLING_SHOT,
  STUN_IMMUNE,
  STUN_SECONDS,
  isMelee,
  WEAPONS,
  Weapon,
  shotStats,
  weaponClass,
  hasShield,
  isSword,
  SWORD_SHIELD_LOWER,
  weaponSpec,
  weaponWithArticle,
} from './weapons';
import {
  BUILD_CLEAR,
  BUILD_DIST,
  BUILD_SLOPE,
  BuildOrder,
  COINS_PER_SHACK,
  COINS_PER_WAYPOINT,
  ROD_GAP,
  ROD_REACH,
  SHACK_GAP,
  SHACK_RADIUS,
  SHACK_RANGE,
  TELEPORT_SECONDS,
  WAYPOINT_RADIUS,
  Shack,
  ShackKind,
  isShop,
  extraRoom,
  isWaypoint,
  shackBody,
  shackCost,
  shackEarned,
  shackFor,
  shackHeight,
  shackHp,
  shackRadius,
  seenByGhosts,
  shackSpec,
} from './shacks';
import { Donation, MONUMENT_REACH, MonumentDesign, cleanDesign, isDonation } from './monuments';
import { ROAD_SPEED, Road, RoadNet, RoadOption, roadCost, roadOptions } from './roads';
import {
  ATTACH_RANGE,
  ATTACKER_SECONDS,
  MARK_RANGE,
  CONTRACTS_EACH,
  CONTRACT_RANGE,
  Contract,
  ContractOrder,
  PROTECT_PAY_EVERY,
  PROTECT_RADIUS,
  SeenContract,
  isContractOrder,
  contractCost,
  contractEarned,
  contractFull,
} from './contracts';
import { COINS_PER_GLASS, DRY_GRIP, GLASS_REACH, GLASS_SECONDS, Glass, STORM_LEG_MAX, STORM_LEG_MIN, STORM_RADIUS, STORM_SPEED, STRIKE_AIMED, STRIKE_EVERY_MAX, STRIKE_EVERY_MIN, STRIKE_LEAD, STRIKE_RADIUS, STRIKE_WARNING, Storm, WET_GRIP, stormPos } from './storm';

export { PLAYER_RADIUS };
export const PICK_RANGE = 1.6;
export const PICK_TIME = 2;
/**
 * Flower hunt: flowers grow in blooms, areas that travel over the map. Nothing marks a bloom but its
 * flowers, so you find one by looking around, with the Sixth sense, or by noticing where others are picking.
 */
export const BLOOM_COUNT = 6;
export const BLOOM_RADIUS = 20;
/**
 * Meters per second. Flowers only grow on ground a bloom newly reaches, so it has to move on briskly to have enough of
 * them, but well below walking speed, so that pickers keep up with it.
 */
export const BLOOM_SPEED = 1.5;
/** Blooms repel each other: one that comes this close to another (between their middles) turns away from it, so they never overlap. */
export const BLOOM_GAP = 2 * BLOOM_RADIUS + 5;
/**
 * The other games (pigeon shoots, keep-up fields) push blooms away too, but softly: a bloom heads for open land,
 * as far from them as it can find, and turns away from a game it comes close to. Where the map is crowded it may
 * still pass through one. This is the room it keeps between its edge and the edge of a game.
 */
export const BLOOM_GAME_GAP = 5;
/** A game only turns a bloom that has kept its course this long, so one hemmed in by games does not dither. */
export const BLOOM_GAME_TURN_SECONDS = 20;
/**
 * As a bloom travels, one flower sprouts every this many seconds on the ground its front edge has just reached, and nowhere
 * else: what is picked or trampled does not grow back. That keeps up with four to five players, however many there are;
 * more of them share the same flowers, so each earns less (see balanceGuide.md and blooms.test.ts).
 */
export const FLOWER_GROW_SECONDS = 0.9;
/** How many flowers a bloom nobody picks in has: what sprouts in the time it takes to pass over a place. It starts with as many. */
export const BLOOM_FLOWERS = Math.round((Math.PI * BLOOM_RADIUS) / 2 / BLOOM_SPEED / FLOWER_GROW_SECONDS);
/** As the game starts; later every bush the front edge reaches hides a flower. */
export const HIDDEN_FLOWER_SHARE = 0.4;
/** How long a flower that is picked or withered, or trampled, is kept (it shrinks, or lies there flat). */
const FLOWER_GONE_SECONDS = 1;
const FLOWER_TRAMPLED_SECONDS = 20;
/** Coins for every flower picked, paid to whoever picks it. */
export const COINS_PER_FLOWER = 20;
export const ARENA_REST_SECONDS = 3;

// ---- totems, quests and combat ------------------------------------------------
export const TOTEM_RANGE = 2.5;
/** How long a devil's quest lasts, and an angel's: an angel has to find its devils first. */
export const DEVIL_QUEST_SECONDS = 60;
export const ANGEL_QUEST_SECONDS = 600;
/** Weapons are bought at shacks and lost on death. A devil's quest pays for every kill while it runs. */
export const COINS_PER_KILL = 40;
/** An angel's quest pays for killing a devil (someone on a devil's quest): fewer to find, and they fight back. */
export const COINS_PER_DEVIL = 60;
/** A devil or angel totem returns somewhere else this long after its quest was taken. */
export const QUEST_TOTEM_RESPAWN = 15;
/** A revival totem disappears when its last charge is used and appears somewhere else after this long. */
export const REVIVE_TOTEM_RESPAWN = 3;
/** Devils outnumber angels: fights should be common. The revival totems are counted from the map's area (see reviveTotemCount). */
export const TOTEM_COUNTS: Record<'devil' | 'angel' | 'survival' | 'judge', number> = { devil: 4, angel: 2, survival: 2, judge: 2 };
/**
 * How far, on average, a ghost is from the nearest revival totem. The map's area sets the number of revival
 * totems: a ghost at a random spot is about 0.44 * sqrt(area / count) from the nearest one that is there
 * (measured: on a perfect grid it would be 0.38, but a new totem takes the best of a few random spots, and
 * some are respawning). So count = 0.44² * area / distance².
 */
export const REVIVE_DISTANCE = 40;
export const reviveTotemCount = (area: number, distance = REVIVE_DISTANCE) => Math.max(1, Math.round((0.44 * 0.44 * area) / (distance * distance)));
/**
 * K: the charges a new revival totem gets, against the ghosts that walk to it during one ghost's walk. The ghosts
 * on the map divided by the revival totems is about that number (Little's law), so a new totem gets
 * ceil(K * ghosts / totems) charges, at least one. If ghosts were spread evenly, K = 1.5 would have a ghost walk
 * to 1.5 totems on average; but the ghosts of a fight all head for the same totem at once, so it takes more.
 * Tuned with `npm run tune:revive` (bot games of 10, 30 and 60 bots): K = 12 gave 1.4 to 1.7 totems walked to
 * per revival, against 1.5 to 2.2 for K = 3; with revenge and everyone armed from the start, 1.3 to 1.4 (since weapons must be bought: not retuned). Retune when ghost speed, the map or the bots' choice of totem change.
 */
export const REVIVE_CHARGE_FACTOR = 12;
/** The ghost count for the charges is averaged over about this long, so a big fight does not swing it. */
export const GHOST_AVERAGE_SECONDS = 45;
export const reviveCharges = (ghosts: number, totems: number, k = REVIVE_CHARGE_FACTOR) =>
  Math.max(1, Math.ceil((k * ghosts) / Math.max(1, totems)));
/** After reviving, a player cannot be hit for a moment. */
export const REVIVE_SAFE_SECONDS = 3;
/** Ghosts float quickly, so the walk to a revival totem does not take ages. */
export const GHOST_SPEED = 1.5;
/**
 * Shops sell clothes and accessories for coins. Only ghosts can see and use them:
 * dying is when you go shopping. Coins are also your score: buying anything lowers it.
 */

// ---- revenge --------------------------------------------------------------------
/**
 * A ghost who was killed can take revenge: at a judge totem it comes back to life
 * with a revenge quest on its killer, who is the only one it earns for. Sixth sense
 * (Q) then points to the killer for a while. Killing them pays a big reward, and
 * nobody gets revenge for a revenge kill.
 * Judge totems belong to the ghost world: only ghosts see them, they are fewer than
 * devil totems (see TOTEM_COUNTS), and they have no charges: they never run out or move.
 */
export const REVENGE_SECONDS = 300;
export const REVENGE_REWARD = 250;
/** How long the Sixth sense compass to your killer lasts. */
export const REVENGE_COMPASS_SECONDS = 8;

// ---- survival --------------------------------------------------------------------
/**
 * A survival is entered as a group: someone starts it at a survival totem, and
 * when the gathering countdown runs out everyone alive and without a quest who
 * stands within SURVIVAL_RANGE of the totem is in. For as long as they stay
 * alive the members earn coins; everyone else earns a big bounty for killing
 * one. Every so often the survivors light up for all to see, so they can be hunted.
 */
export const SURVIVAL_SECONDS = 300;
export const SURVIVAL_GATHER_SECONDS = 15;
/** The call for a survival is heard this far away. */
export const SURVIVAL_CALL_RANGE = 70;
/** Who stands this close to the totem when the countdown runs out is in the group. */
export const SURVIVAL_RANGE = 6;
/** Every member alive is paid SURVIVAL_PAY this often. */
export const SURVIVAL_PAY_INTERVAL = 10;
export const SURVIVAL_PAY = 10;
/** Killing a survivor pays this, to anyone but a member of the same group. */
export const SURVIVAL_BOUNTY = 120;
/** Survivors light up for everyone this often, for this long (and once at the start). */
export const SURVIVAL_REVEAL_INTERVAL = 45;
export const SURVIVAL_REVEAL_SECONDS = 6;
/** A survival totem comes back somewhere else this long after its survival started. */
export const SURVIVAL_TOTEM_RESPAWN = 120;

// ---- rituals and duels ------------------------------------------------------
/**
 * A ritual is performed standing still: moving, attacking, jumping or using
 * something breaks it off, and so does dying. It leaves you open while it lasts.
 */
export const DUEL_RITUAL_SECONDS = 3;
/** During a duel, a shorter ritual shows a compass to your opponent, very briefly. */
export const COMPASS_RITUAL_SECONDS = 2;
export const DUEL_COMPASS_SECONDS = 3;
/** The devil finding ritual: keep still this long, and a compass points to the nearest devil for a while. */
export const DEVIL_RITUAL_SECONDS = 3;
export const DEVIL_COMPASS_SECONDS = 10;
/** The flower finding ritual: keep still this long, and a compass leads to the nearest flower, however far, and on to the next while it lasts. */
export const FLOWER_RITUAL_SECONDS = 3;
export const FLOWER_GUIDE_SECONDS = 15;
/** Anyone but a devil is warned when a living devil is this close (seen or not). */
export const DEVIL_WARN_RANGE = 35;
/** A duel lasts this long; when it runs out nobody wins. */
export const DUEL_SECONDS = 600;
/**
 * Whoever kills the other in a duel takes this many coins from them: the loser
 * loses what the winner gains, so a duel is zero sum. (Coins are not touched.)
 */
export const DUEL_STAKE = 150;

// ---- sneaking ---------------------------------------------------------------------
/**
 * Anyone can sneak: slower, and only seen by someone who keeps looking right at you.
 * You are spotted once you have been near the middle of their view for SPOT_SECONDS in a row,
 * and they lose you SPOT_GRACE seconds after you leave it. "Near the middle" is how far
 * off their line of sight you are, in meters, so the further away, the more precisely they
 * must look. Standing still hides you better, and better still by a tree or inside a bush.
 * Attacking gives you away. These widths are for a viewer with an average Sight (rank 4); see sightFactor.
 */
export const SNEAK_SPEED = 0.8;
/** Walking or sprinting backwards (against your facing) goes at this share of the speed. */
export const BACKWARD_SPEED = 0.95;
export const SNEAK_WIDTH_MOVING = 2;
export const SNEAK_WIDTH_STILL = 1.2;
export const SNEAK_WIDTH_TREE = 0.8;
export const SNEAK_WIDTH_BUSH = 0.5;
export const SPOT_SECONDS = 3;
export const SPOT_GRACE = 1.5;
/** Nobody hidden is spotted from further than this. */
export const SPOT_RANGE = 60;
/** The cosine of how far to the side you can see: everywhere but the blind spot behind you. */
const VIEW_COS = Math.cos(Math.PI - BLIND_SPOT_ANGLE / 2);
/** Standing still counts after this long. */
export const STILL_SECONDS = 0.6;
/** Within this of a trunk's edge counts as near a tree. */
export const TREE_COVER = 1.5;
export type Cover = 'bush' | 'tree';

// ---- pickpocketing ------------------------------------------------------------------
/**
 * Sneak up behind someone who does not see you and hold E for STEAL_SECONDS to take some of
 * their coins. You have to stay close, in their blind spot and unseen by them all
 * that time (who else sees you does not matter), but you may walk along with them. They only
 * notice STEAL_NOTICE_SECONDS later, and are not told who it was.
 */
export const STEAL_RANGE = 1.9;
export const STEAL_SECONDS = 2;
export const STEAL_NOTICE_SECONDS = 2;
/** Taken of the coins: this share, within these bounds, and never more than there is. */
export const STEAL_SHARE = 0.1;
export const STEAL_MIN = 10;
export const STEAL_MAX = 50;
/** After a theft, nobody can steal from the same player again for this long. */
export const STEAL_COOLDOWN = 60;
/** What a theft takes of this much. A zone where risky games pay more multiplies the share and its bounds. */
export const loot = (have: number, times = 1) =>
  Math.max(0, Math.min(have, STEAL_MAX * times, Math.max(STEAL_MIN * times, Math.round(have * STEAL_SHARE * times))));

/**
 * Sword combo: a slash from the right, a backhand from the left, then an overhead
 * finisher with more reach. The first swing is raised longest (the telegraph); a
 * follow-up pressed soon after a strike comes faster. Each strike lunges forward.
 */
export const SWORD_WINDUP = 0.3;
export const SWORD_COMBO_WINDUP = 0.25;
export const SWORD_FINISHER_WINDUP = 0.35;
/** How long after a strike the next press continues the combo. */
export const SWORD_COMBO_WINDOW = 0.7;
export const SWORD_RANGE = 2.3;
export const SWORD_FINISHER_RANGE = 2.9;
/** Half-angle of a slash, in radians. The overhead finisher is narrower. */
export const SWORD_ARC = 1.1;
export const SWORD_FINISHER_ARC = 0.55;
export const SWORD_LUNGE = 0.7;
/** Pause after a slash before the next, and after the finisher before starting over. */
export const SWORD_RECOVER = 0.12;
export const SWORD_FINISHER_RECOVER = 1.0;
/** Drawing the bow takes a while: the archer is slow and exposed. */
export const BOW_DRAW = BOW_SHOT.draw;
export const BOW_COOLDOWN = BOW_SHOT.cooldown;
/** Arrows fly in an arc under gravity, aimed to come down at the chosen distance. (A longbow's and a crossbow's fly faster: see weapons.ts.) */
export const ARROW_SPEED = BOW_SHOT.speed;
export const ARROW_GRAVITY = 9.8;
export const ARROW_MIN_RANGE = 6;
export const ARROW_MAX_RANGE = BOW_SHOT.maxRange;
export const ARROW_DEFAULT_RANGE = 25;
/** Arrows start at this height above the archer's feet. */
export const ARROW_LAUNCH_HEIGHT = 1.3;
export const ARROW_HIT_RADIUS = 0.55;
/** Body height an arrow can hit. */
export const PLAYER_HEIGHT = 1.8;

// ---- pigeon shoots ---------------------------------------------------------------
/** How many flocks of pigeons there are at once, each at its own hunt spot. */
export const SHOOT_SPOTS = 3;
export const PIGEONS_PER_SHOOT = 48;
/** A flock stays at a spot about this long (seconds, give or take a quarter), unless wiped out. */
export const FLOCK_STAY = 180;
/** After a flock is gone, the next one comes this much later, at least this far away. */
export const FLOCK_GAP = 20;
export const FLOCK_MOVE_MIN = 120;
/** A stone or arrow that passes this close to a pigeon (a near miss) spooks it; one further off does not. */
export const NEAR_MISS = 1.8;
/** A spooked pigeon takes those sitting this close with it up into the sky (not the whole flock). */
export const SPOOK_RADIUS = 6;
/**
 * A flock sits spread over the trees within this distance of its middle, one or two pigeons a tree: wide enough next to
 * SPOOK_RADIUS that a shot sends up only part of it, and players can split it up as they like.
 */
export const FLOCK_SPREAD = 16;
/** At most this many pigeons sit in one tree. */
export const PIGEONS_PER_TREE = 2;
/** Scattered, the pigeons circle high in the sky this long, out of reach, and then land in other trees. */
export const SKY_SECONDS = 4;
export const SKY_HEIGHT = 24;
/** How long the pigeons take to rise up there: slow at first. */
export const SKY_RISE = 2;
/** Scattered pigeons land again in trees at most this far from where they sat. */
export const LAND_NEAR = 10;
/** Shots let go within this long of the one that scattered the flock can still hit the pigeons as they take off: a volley. */
export const VOLLEY_WINDOW = 0.25;
/** A volley stone hits a pigeon taking off this much further off than one sitting still. */
export const VOLLEY_REACH = 1.8;
/** A pigeon sitting in a tree is the easy shot; one in flight pays far more. */
export const COINS_PER_PIGEON = 10;
export const COINS_PER_FLYING_PIGEON = 20;
/** Pigeons fly this fast (m/s) from tree to tree. */
export const PIGEON_SPEED = 8;
export const PIGEON_HIT_RADIUS = 0.6;
/** A sprinting player flushes perched pigeons this far away. */
export const STARTLE_SPRINT = 10;
/** Walking right under a tree flushes them too; standing still or creeping does not. */
export const STARTLE_WALK = 3.5;
/** From this far off an emoji over someone's head is noticed (name tags show up to 45 m). */
export const EMOTE_RANGE = 30;
/**
 * The slingshot everyone holds when they carry nothing else: what the pigeon shoot is played with.
 * It is quick to draw, and its stones kill nobody: a hit stuns for a moment (see weapons.ts).
 */
export const SLING_DRAW = SLING_SHOT.draw;
export const SLING_COOLDOWN = SLING_SHOT.cooldown;
/** Shots aimed at something high can be close by. */
export const HIGH_SHOT_MIN_RANGE = 2;
/** A duelist with nothing of their own holds the slingshot this far out of a running shoot's area, and the lent sword further away. */
export const SLING_LEASH = 6;

// ---- keep-up ---------------------------------------------------------------------
/**
 * Keep-up: balls must be kept in the air. You touch a ball only by jumping into it, one
 * ball per jump, and it flies on where you face, too far to reach yourself, so scoring
 * always takes someone else to catch it. A post holds a reserve of balls and hands them
 * out one at a time; a crowd can keep several up at once. An empty post moves elsewhere.
 */
export const BALL_FIELDS = 6;
/** Radius of the open ground around a keep-up post. */
export const BALL_FIELD_RADIUS = 13;
/** How far a touched ball flies before it comes down to catching height. */
export const BALL_PASS_DIST = 12;
/** Seconds from a touch until the ball is back at catching height (for a ball sent the full pass distance). */
export const BALL_FLIGHT = 1.9;
export const BALL_GRAVITY = 8;
/**
 * A bounce is never quite clean: it veers up to this many radians off the facing,
 * and flies up to this share shorter or longer, so the catcher has to read it.
 */
export const BALL_SCATTER_ANGLE = 0.4;
export const BALL_SCATTER_DIST = 0.33;
/** Height above the ground where a ball comes down to be caught (by someone jumping). */
export const BALL_CATCH_HEIGHT = 1.8;
/**
 * A falling ball within this height above the feet and this horizontal distance touches a
 * player, but only one in the air (at least JUMP_MIN_HEIGHT up), and only one ball per jump.
 */
export const BALL_REACH = 2.6;
export const JUMP_MIN_HEIGHT = 0.25;
export const BALL_TOUCH_RADIUS = 0.7;
export const BALL_SERVE_RANGE = 2.4;
/**
 * Every catch pays the passer and the catcher alike. Consecutive catches multiply it,
 * capped so long rallies by good players do not run away with coins.
 */
export const COINS_PER_PASS = 10;
export const MAX_STREAK_MULTIPLIER = 3;
/** Balls a post holds. When they are all used up, the post moves somewhere else. */
export const BALL_RESERVE = 12;
/** Seconds between two balls from the same post. */
export const BALL_DISPENSE_DELAY = 1.2;
/** A tossed ball comes down this far in front of whoever asked for it, this long after. */
export const BALL_TOSS_DIST = 1.2;
export const BALL_TOSS_TIME = 1.1;
/**
 * Jumping (Space): about a meter high and 0.7 s in the air. It has nothing to do with stamina.
 * A higher jump also reaches a ball before someone else does.
 */
export const JUMP_SPEED = 5.5;
export const JUMP_GRAVITY = 16;
/** Pressing jump this long before you land still counts: you jump again on landing (seconds). */
export const JUMP_EARLY = 0.2;
/** The highest a jump gets you, in meters. */
export const JUMP_HEIGHT = (JUMP_SPEED * JUMP_SPEED) / (2 * JUMP_GRAVITY);
/** How long a jump keeps you in the air, in seconds. */
export const JUMP_AIR_TIME = (2 * JUMP_SPEED) / JUMP_GRAVITY;

/** Moves a jumping player on by dt: up, then back down under gravity until they land. */
export function stepFall(p: { jumpY: number; jumpVy: number; ghost: boolean }, dt: number) {
  if (!(p.jumpY > 0) && !(p.jumpVy > 0)) return;
  p.jumpY += p.jumpVy * dt - 0.5 * JUMP_GRAVITY * dt * dt;
  p.jumpVy -= JUMP_GRAVITY * dt;
  if (p.jumpY <= 0 || p.ghost) {
    p.jumpY = 0;
    p.jumpVy = 0;
  }
}

export type TotemKind = 'devil' | 'angel' | 'revive' | 'survival' | 'judge';
/** The ghost world's totems: revival and judge totems. Only ghosts see them, and the living walk through them. */
export const ghostOnly = (kind: TotemKind) => kind === 'revive' || kind === 'judge';
export type { Weapon };
export { BASH_RANGE, BLOCK_ARC, BLOCK_TIME, BLOCK_COOLDOWN, SHIELD_SPEED };
export type Item = Weapon | 'slingshot';
export type Sport = 'pigeons';
export type QuestKind = 'devil' | 'angel' | 'revenge' | 'survival';
/** The rituals: look for a duel, (during one) sense where your opponent is, or find the nearest devil. */
export type RitualKind = 'duel' | 'compass' | 'devil' | 'flowerGuide';

export const TRAMPLE_RADIUS = 0.6;

export interface PlayerInput {
  /** Desired move direction in world space, length 0..1. */
  move: Vec2;
  sprint: boolean;
  /** Held: start a game at a marker, take a totem's quest, revive, or pick a flower. */
  interact: boolean;
  /** Pressed this tick: use Sixth sense on the nearest flower (a ghost: on the way to a revival totem). */
  sense: boolean;
  /** Pressed this tick: cast the totem finding spell for this kind of totem. */
  seek?: SeekKind;
  /** Pressed this tick: sense which of these players (by friend tag, see friends.ts) are in the game, and where. */
  senseFriends?: string[];
  /** Pressed this tick: attack with the weapon, or raise the shield. */
  use: boolean;
  /** Held down: keep the shield raised for as long as it is held. */
  hold?: boolean;
  /** Held down: raise the shield and keep it up (the right mouse button). The only way with a sword in the other hand. */
  block?: boolean;
  /** Pressed this tick: jump. */
  jump?: boolean;
  /** Direction to attack or block in (radians); defaults to the facing. */
  aim?: number;
  /** How far away a bow or catapult shot should come down (meters). */
  aimDist?: number;
  /** The height (above sea level) the shot should be at when it gets there. Defaults to chest height. */
  aimY?: number;
  /** Held as a slingshot draw ends: lower it without shooting (the mark is gone). */
  holdFire?: boolean;
  /** Optional facing override (radians). */
  face?: number;
  /** Held: sneak (slower, and only seen up close). */
  sneak?: boolean;
  /** Pressed this tick: show this emoji over your head. Only AI players do. */
  emote?: Emote;
  /**
   * Pressed this tick: start a ritual, or stop looking for a duel. With 'duel',
   * duelFriends limits the match to these players (by friend tag): friends only.
   */
  ritual?: RitualKind | 'stop';
  duelFriends?: string[];
  /** Pressed this tick, at a shop: buy this item (and put it on). */
  buy?: string;
  /** Pressed this tick, at a shop: put on this item you own, or take it off if you wear it. */
  wear?: string;
  /** Pressed this tick, at a shack that sells it: buy this weapon (it replaces what you carry). */
  arm?: Weapon;
  /** Pressed this tick, at a cobbler: buy these boots (the same kind again: a new pair). */
  boots?: Boot;
  /** Pressed this tick, at a vehicle shop: buy a bike or a zeppelin. */
  buyVehicle?: VehicleKind;
  /** Pressed this tick: get on the bike next to you (or up the ladder of a zeppelin), or off the one you are on. */
  mount?: boolean;
  /** Pressed this tick: build this shack in front of you, turned this way. */
  build?: BuildOrder;
  /** Pressed this tick: put coins in the donation box of the monument next to you. */
  donate?: Donation;
  /** Pressed this tick: make this contract for other players (see contracts.ts), or take the one with this id. */
  contract?: ContractOrder;
  takeContract?: number;
}

/** A waypoint's place and turn, in the hundredths that guests get: a road is worked out from them, and must run the same for everyone. */
const waypointAt = (pos: Vec2, turn: number) => {
  const r = (x: number) => Math.round(x * 100) / 100;
  return { pos: { x: r(wrapCoord(pos.x)), z: r(wrapCoord(pos.z)) }, turn: r(turn) };
};

export const emptyInput = (): PlayerInput => ({
  move: v(0, 0),
  sprint: false,
  interact: false,
  sense: false,
  use: false,
});

export interface Quest {
  kind: QuestKind;
  until: number;
  /** Kills (devil), devils killed (angel) or coins earned (survival) so far. */
  count: number;
  /** A survival's group: the same for all its members. */
  group?: string;
  /** During a survival: the next payment is due at this time. */
  payAt?: number;
  /** During a survival: everyone can see where this survivor is until this time; the next time that happens. */
  revealUntil?: number;
  revealAt?: number;
  /** The killer a revenge is on (player id). */
  foe?: number;
  /** During a revenge: the compass to the killer shows until this time. */
  compassUntil?: number;
}

/**
 * A duel runs in the background: it is no quest, so during one you can still take a
 * quest, go to a pigeon shoot, a flower hunt or a keep-up field, or join a survival.
 */
export interface Duel {
  /** The opponent (player id). */
  foe: number;
  until: number;
  /** The compass to the opponent shows until this time. */
  compassUntil: number;
}

export interface Action {
  kind: 'swing' | 'draw' | 'block';
  start: number;
  end: number;
  /** For a swing: 0 slash from the right, 1 backhand from the left, 2 overhead finisher. */
  step?: number;
}

export interface Player {
  id: number;
  name: string;
  color: number;
  isHuman: boolean;
  skills: Skills;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  stamina: number;
  exhausted: boolean;
  sprinting: boolean;
  /** The Sixth sense bar: uses cost some of it, and it refills over time. */
  senseEnergy: number;
  sneaking: boolean;
  /** How long the player has been standing still. */
  stillFor: number;
  /** Cover the player is in (only counts while sneaking and standing still). */
  cover: Cover | null;
  /**
   * Hidden: others spot this player only by looking within this many meters of them (for an
   * average Sight), long enough; null: seen by everyone.
   */
  hideWidth: number | null;
  /** Hidden players near the middle of this player's view, and since when (sim time). */
  watching: Record<number, number>;
  /** Hidden players this player spotted and then looked away from: still seen until the given time. */
  spotted: Record<number, number>;
  /** Flower revealed by Sixth sense, until the given sim time. */
  /** A sensed flower (null: none found), marked until the given time. guide: found by the flower finding ritual, which moves on to the next flower when this one is gone. */
  sense: { flowerId: number | null; until: number; guide?: boolean } | null;
  /** The totem finding spell: a compass to the nearest totem of a kind (null: none there right now), until the given time. */
  seek: { kind: SeekKind; totemId: number | null; until: number } | null;
  /** A human's friend tag (a hash of their friend code), so friends can sense them; null for AI players. */
  tag: string | null;
  /** Sixth sense on your friends: the players found (empty: none in this game), with a compass to them until the given time. */
  friendSense: { ids: number[]; until: number } | null;
  /** The devil finding ritual: the devil found (null: none out right now), with a compass to them until the given time. */
  devilSense: { id: number | null; until: number } | null;
  /** The flower or mushroom being picked (they share one series of ids), and for how many seconds so far. */
  pickTarget: number | null;
  pickProgress: number;
  /** Wearing the crown (see crown.ts). */
  crown: Crowned | null;
  /** Holding E on a teleporter: for how long (seconds). Below 0: just taken, and E must be let go first. */
  warp?: number;
  /** Picking someone's pocket: whose (player id), since when, and when it succeeds. */
  steal: { victim: number; start: number; end: number } | null;
  /** The last theft from this player: when, what it took, and whether they noticed yet. Forgotten once they can be robbed again. */
  robbed: { at: number; coins: number; noticed: boolean } | null;
  /** Coins: the score, and what is spent at the shops and shacks. */
  coins: number;
  /** Clothes, accessories and songs bought, by id (see cosmetics.ts and tracks.ts). */
  owned: string[];
  /** What is worn: at most one item per slot. Only for looks. */
  outfit: Outfit;
  /** A ghost was hit by a weapon. It walks to a revival totem to come back. */
  ghost: boolean;
  /** A ghost's killer (player id), on whom it can take revenge at a judge totem. Null: no revenge to take. */
  revengeOn: number | null;
  /** Whoever killed them last (player id), also once they are back: they can put a reward on them from anywhere. */
  killedBy: number | null;
  /** On a kill contract from another player: Sixth sense points to the target until this time. */
  markSense: { id: number; until: number } | null;
  /**
   * What they carry now: a weapon bought at a shack, theirs until they die.
   * Null: nothing but the slingshot, which everyone has: they start, and come back to life, with only that.
   */
  carried: Weapon | null;
  /** When that wears out (0: never). */
  carriedUntil: number;
  /** The boots worn: plain shoes, or boots bought at a cobbler (worn out at bootsUntil, lost on death). */
  boots: Boot;
  /** When the bought boots wear out (sim time); 0 in plain shoes. */
  bootsUntil: number;
  /** On skates: the speed picked up by going straight, 0 (slower than walking) to 1 (top speed), and the way they last went. */
  glide: number;
  glideDir: number;
  /** On a bike or a zeppelin, or getting on or off one. */
  ride: Ride | null;
  /** What is in hand: what they carry, a duel's sword (lent to the empty-handed), the slingshot (carrying nothing else), or nothing (a ghost). */
  item: Item | null;
  /** The emoji over their head, until the given time. */
  emote: { kind: Emote; until: number } | null;
  /** Stunned by a slingshot stone until this time: they cannot move or act. 0: never stunned. */
  stunnedUntil: number;
  quest: Quest | null;
  /** A duel going on, next to any quest. */
  duel: Duel | null;
  /** A ritual being performed: it completes at end, if the player keeps still until then. */
  ritual: { kind: RitualKind; start: number; end: number } | null;
  /** Looking for a duel (after the duel ritual), open to anyone or to friends only, since the given time. */
  duelSeek: { friendsOnly: boolean; since: number } | null;
  action: Action | null;
  /** The weapon can be used again from this time. */
  readyAt: number;
  /** Cannot be hit until this time (just revived). */
  safeUntil: number;
  /** Height of a jump above the ground, and its vertical speed (both 0 when standing). */
  jumpY: number;
  jumpVy: number;
  /** Whether this jump already touched a ball: one ball per jump. */
  jumpTouched: boolean;
  /** The last sword strike of a combo, and until when the next press continues it. */
  combo: { step: number; until: number } | null;
  stats: { picked: number; trampled: number; kills: number; deaths: number; pigeons: number; disarms: number };
  input: PlayerInput;
}

export interface Ball {
  id: number;
  pos: Vec2;
  /** Height above sea level. */
  y: number;
  vel: Vec2;
  vy: number;
  /** Who touched it last: they cannot touch it again until someone else has. -1 for a ball just tossed out. */
  lastTouch: number;
  /** Catches in a row so far; the next catch pays ballMultiplier(streak) times. */
  streak: number;
  /** Where it comes down to catching height, worked out when it was touched. */
  target: Vec2;
  /** Coins earned in this rally, per player id. */
  earned: Record<number, number>;
}

/** A keep-up post with open ground around it, and the balls in the air there. */
export interface BallField {
  arena: Arena;
  balls: Ball[];
  /** Balls the post has left to hand out. */
  reserve: number;
  /** The post can hand out the next ball from this time. */
  freeAt: number;
}

/** ×1 for the first catch, ×2 for the second, then ×3 for every catch after that. */
export const ballMultiplier = (streak: number) => Math.min(streak + 1, MAX_STREAK_MULTIPLIER);

export type FlowerState = 'growing' | 'picked' | 'trampled' | 'withered';

export interface Flower {
  id: number;
  bloomId: number;
  pos: Vec2;
  hidden: boolean;
  color: number;
  state: FlowerState;
  by: number | null;
  /** When it was picked, trampled or withered. */
  endedAt: number | null;
}

/**
 * An area where flowers grow, traveling in a straight line from one place to the next.
 * Where it is follows from the time (see bloomPos), so guests need no updates while it moves.
 */
export interface Bloom {
  id: number;
  from: Vec2;
  to: Vec2;
  leftAt: number;
  arrivesAt: number;
  /** When the next flower sprouts at its front edge. */
  growsAt: number;
}

/** The middle of a bloom at a given time. */
export function bloomPos(b: Bloom, t: number): Vec2 {
  const k = Math.min(1, Math.max(0, (t - b.leftAt) / Math.max(1e-6, b.arrivesAt - b.leftAt)));
  return along(b.from, b.to, k);
}

/** Perched in a tree, flying (landing, or leaving), up in the sky after a scatter (out of reach), hit, or gone. */
export type PigeonState = 'perched' | 'flying' | 'sky' | 'hit' | 'fled';

export interface Perch {
  pos: Vec2;
  /** Height above sea level. */
  y: number;
}

export interface Pigeon {
  id: number;
  gameId: number;
  state: PigeonState;
  pos: Vec2;
  y: number;
  /** Index in world.trees of the tree it sits in or flies to. */
  tree: number;
  /** A flight goes from one perch to the next (or away, when leaving). */
  from: Perch;
  to: Perch;
  flyStart: number;
  flyEnd: number;
  leaving: boolean;
  /** Who hit it, and when (it tumbles down). */
  by: number | null;
  hitAt: number;
  /** Scattered in flight: the speed (m/s, flat) it had then, which it keeps for a moment as it climbs. */
  drift?: Vec2;
  /** Up in the sky: which scatter sent it there (only shots let go with that one can hit it as it takes off). */
  spook?: number;
}

/** Where a pigeon is at a given time: on its perch, or along its arcing flight. */
export function pigeonAt(pg: Pigeon, t: number): Perch {
  if (pg.state === 'sky') {
    // Off slowly at first (a volley can still catch it as it takes off), then faster, up to circle high over the spot.
    const k = Math.max(0, Math.min(1, (t - pg.flyStart) / SKY_RISE));
    const e = k * k * k;
    const a = t * 0.9 + pg.id * 2.4;
    const circle = wrap(add(pg.to.pos, v(Math.sin(a) * (6 + (pg.id % 5)), Math.cos(a) * (6 + (pg.id % 5)))));
    const along = pg.drift ? scale(pg.drift, Math.min(t - pg.flyStart, SKY_RISE) * (1 - e)) : v(0, 0);
    return {
      pos: wrap(add(add(pg.from.pos, along), scale(v(wrapDelta(circle.x - pg.from.pos.x), wrapDelta(circle.z - pg.from.pos.z)), e))),
      y: pg.from.y + (pg.to.y + (pg.id % 4) - pg.from.y) * e,
    };
  }
  if (pg.state !== 'flying') return { pos: pg.pos, y: pg.y };
  const k = Math.max(0, Math.min(1, (t - pg.flyStart) / Math.max(0.01, pg.flyEnd - pg.flyStart)));
  const e = k * k * (3 - 2 * k);
  const hop = 1.5 + 0.08 * dist(pg.from.pos, pg.to.pos);
  return {
    pos: wrap(add(pg.from.pos, scale(sub(pg.to.pos, pg.from.pos), e))),
    y: pg.from.y + (pg.to.y - pg.from.y) * e + Math.sin(Math.PI * k) * hop,
  };
}

export interface ShootGame {
  id: number;
  arenaId: number;
  startedBy: number;
  timeLeft: number;
  pigeonIds: number[];
  /** Indices in world.trees of the trees in the hunt area. */
  trees: number[];
  /** Pigeons hit from this flock, and the coins they paid, per player id. */
  hits: Record<number, number>;
  earned: Record<number, number>;
  hit: number;
  fled: number;
  /** How often the flock was scattered, and when last (the volley window starts then). */
  scatters: number;
  scatterAt: number;
  /** Flying off for good. */
  leaving: boolean;
}

/** A place where pigeon shoots are played: a patch of trees with a pigeon totem. */
export interface ShootSpot {
  arena: Arena;
  game: ShootGame | null;
  freeAt: number;
}

/** A weapon on the ground, where its carrier died (or swapped it for another). Anyone alive can pick it up. */
export interface DroppedWeapon {
  id: number;
  weapon: Weapon;
  pos: Vec2;
  /** It is gone at this time. */
  until: number;
  /** When the weapon wears out, also in new hands (0: never). */
  wearsOut: number;
}

export interface Totem {
  id: number;
  kind: TotemKind;
  pos: Vec2;
  /** The totem is there and usable from this time. Before that it is gone. */
  readyAt: number;
  /** A revival totem's uses left: it moves elsewhere when they run out. Quest totems have one use. */
  charges: number;
  /** A survival totem whose gathering countdown runs: the survival starts at this time. */
  gatherUntil?: number;
  /** Who started the gathering (player id). */
  gatherBy?: number;
}

export interface Arrow {
  id: number;
  owner: number;
  pos: Vec2;
  /** Height above sea level. */
  y: number;
  /** Horizontal direction (unit). */
  dir: Vec2;
  /** Vertical speed: arrows rise, then fall. */
  vy: number;
  traveled: number;
  /** A slingshot stone: it can hit pigeons, and stuns the players it hits. */
  stone?: boolean;
  /** The scatters it was let go together with (a volley): it can hit the pigeons they sent up as they take off. */
  volleys?: number[];
  /** When it was let go (a volley is shots let go together). */
  firedAt?: number;
  /** Speed and how far it can fly, when not a plain bow's (a longbow or crossbow shot). */
  speed?: number;
  maxRange?: number;
  /** What shot it, for the sound it makes landing. */
  weapon?: Weapon;
}

export type EndReason = 'time' | 'cleared';

export interface GameResult {
  sport: Sport;
  gameId: number;
  arenaId: number;
  center: Vec2;
  startedBy: number;
  /** Pigeons hit, per player id. */
  picks: Record<number, number>;
  /** Pigeons hit in all. */
  picked: number;
  /** Pigeons that flew off. */
  trampled: number;
  /** Coins earned per player id. */
  earned?: Record<number, number>;
  reason: EndReason;
  endedAt: number;
}

export type EventKind = 'info' | 'good' | 'bad';
export type EventType =
  | 'post'
  | 'pick'
  | 'mushroom'
  | 'crown'
  | 'crownDrop'
  | 'crownGone'
  | 'glint'
  | 'deer'
  | 'glass'
  | 'trample'
  | 'end'
  | 'arena'
  | 'join'
  | 'leave'
  | 'quest'
  | 'questEnd'
  | 'swing'
  | 'draw'
  | 'shoot'
  | 'kill'
  | 'revive'
  | 'serve'
  | 'pass'
  | 'drop'
  | 'sling'
  | 'stun'
  | 'pigeon'
  | 'flock'
  | 'flockGone'
  | 'flush'
  | 'buy'
  | 'arm'
  | 'grab'
  | 'bike'
  | 'bikeEnd'
  | 'zeppelin'
  | 'zeppelinHit'
  | 'zeppelinDown'
  | 'build'
  | 'donate'
  | 'teleport'
  | 'shackHit'
  | 'shackDown'
  | 'block'
  | 'raise'
  | 'stick'
  | 'disarm'
  | 'ritual'
  | 'duel'
  | 'duelEnd'
  | 'revenge'
  | 'gather'
  | 'survival'
  | 'reveal'
  | 'steal'
  | 'robbed'
  | 'lightning'
  | 'rodSpent'
  | 'wornOut'
  | 'contract'
  | 'contractTaken'
  | 'contractDone'
  | 'contractLost'
  | 'contractOver'
  | 'weaponWorn';
export interface SimEvent {
  /** Increases by one per event; never reused, even after old events are dropped. */
  seq: number;
  t: number;
  type: EventType;
  text: string;
  kind: EventKind;
  /** Players involved; the acting player first. */
  involves: number[];
  /** Where it happened, for sounds. */
  at?: Vec2;
  /** How high it happened (above sea level), for things up in the air like a hit pigeon. */
  y?: number;
  /** The weapon used (for a block or a kill: the one that struck), so each sounds like itself. */
  weapon?: Weapon;
}

const FLOWER_COLORS = [0xff5fa2, 0xffd23f, 0xb084ff, 0xff7b39, 0x6ad1ff, 0xffffff];
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

/** "north-east" and so on, with north toward -z (the top of the map). */
export function compassDir(from: Vec2, to: Vec2) {
  const d = sub(to, from);
  const ang = Math.atan2(d.x, -d.z);
  return DIRS[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
}

export interface NewPlayer {
  name: string;
  color: number;
  skills: Skills;
  isHuman?: boolean;
  pos?: Vec2;
  /** Coins and clothes kept from earlier games. */
  wardrobe?: Wardrobe;
  /** A human's friend tag. */
  tag?: string;
}

export interface SimCounters {
  eventSeq: number;
  nextPlayerId: number;
  nextFlowerId: number;
  nextDeerId?: number;
  nextGameId: number;
  nextArenaId: number;
  nextTotemId: number;
  nextArrowId: number;
  nextPigeonId: number;
  nextBallId: number;
  nextDropId: number;
  nextGlassId?: number;
  nextVehicleId?: number;
  nextShackId: number;
  nextContractId?: number;
  /** Not an id, but the new host needs it too: the averaged ghost count that sets revival totem charges. */
  ghostAverage?: number;
}

/** What everything pays in a zone: the base pay times the zone's multiplier for that type of game. */
export function payIn(zone: Zone) {
  const dangerous = (base: number) => zonePay(zone, 'competitiveDangerous', base);
  const solo = (base: number) => zonePay(zone, 'soloSafe', base);
  return {
    flower: solo(COINS_PER_FLOWER),
    pigeon: solo(COINS_PER_PIGEON),
    flyingPigeon: solo(COINS_PER_FLYING_PIGEON),
    pass: zonePay(zone, 'cooperativeSafe', COINS_PER_PASS),
    crown: zonePay(zone, 'competitiveSafe', COINS_PER_CROWN),
    mushroom: zonePay(zone, 'competitiveSafe', COINS_PER_MUSHROOM),
    deer: zonePay(zone, 'cooperativeSafe', COINS_PER_DEER),
    glass: zonePay(zone, 'competitiveSafe', COINS_PER_GLASS),
    kill: dangerous(COINS_PER_KILL),
    devil: dangerous(COINS_PER_DEVIL),
    revenge: dangerous(REVENGE_REWARD),
    survival: dangerous(SURVIVAL_PAY),
    bounty: dangerous(SURVIVAL_BOUNTY),
    duel: dangerous(DUEL_STAKE),
    // The same everywhere: it must stay below what a shack costs, or friends could build shacks for each other to wreck.
    shack: COINS_PER_SHACK,
  };
}

/** How much stamina a player can have: their bar, less in plain shoes (ghosts have it all). */
export const staminaCap = (p: Pick<Player, 'skills' | 'boots' | 'ghost'>) => staminaMax(p.skills) * (p.ghost ? 1 : staminaShare(p.boots));

/** What the vehicle shop sells, and for how much. */
export type VehicleKind = 'bike' | 'zeppelin';
export const VEHICLE_PRICE: Record<VehicleKind, number> = { bike: BIKE_PRICE, zeppelin: ZEPPELIN_PRICE };
export const isVehicleKind = (x: unknown): x is VehicleKind => x === 'bike' || x === 'zeppelin';

export class Sim {
  time = 0;
  /** What everything pays here (see payIn). */
  readonly pay: ReturnType<typeof payIn>;
  /** The number of ghosts, averaged over about GHOST_AVERAGE_SECONDS. */
  ghostAverage = 0;
  /** K for new revival totems' charges (a field, so the tuning script can try others). */
  reviveChargeFactor = REVIVE_CHARGE_FACTOR;
  /** The chance that a weapon drops when its carrier dies (a field, so tests can fix it). */
  weaponSurvival = WEAPON_SURVIVAL;
  readonly players: Player[] = [];
  readonly flowers: Flower[] = [];
  /** Where flowers grow. Only the host moves them; players never get to see more of them than their flowers. */
  readonly blooms: Bloom[] = [];
  /** The crowns to hide with (see crown.ts). After a while, each makes way for one somewhere else. */
  readonly crowns: CrownSpot[] = [];
  private readonly crownRng: Rng;
  /** Mushrooms: a few at a time, each one coming up where nobody is (see mushrooms.ts). */
  readonly mushrooms: Mushroom[] = [];
  /** When the next mushroom may come up (one at a time, MUSHROOM_DELAY apart). */
  private nextMushroomAt = 0;
  private readonly mushroomRng: Rng;
  /** How many mushrooms this game has at a time. */
  private readonly mushroomCount: number;
  /** The deer of all herds (see herding.ts). */
  readonly deer: Deer[] = [];
  /** When each herd that was killed comes back somewhere else, by herd number. */
  private readonly herdBackAt = new Map<number, number>();
  /** Which way each herd faces, and until when. */
  private readonly herdWays = new Map<number, { way: number; until: number }>();
  /** Whose arrows each deer dodged lately, and when: they share in the pay. */
  private readonly volleys = new Map<number, Map<number, number>>();
  private nextDeerId = 1;
  private readonly herdRng: Rng;
  /** How many herds this game has. */
  readonly herdCount: number;
  /** The pigeon shoot spots. Each moves somewhere else after its shoot. */
  readonly ranges: ShootSpot[] = [];
  readonly pigeons: Pigeon[] = [];
  readonly totems: Totem[] = [];
  /** Keep-up fields. A post moves somewhere else when its balls run out. */
  readonly fields: BallField[] = [];
  /** Weapons lying on the ground. */
  readonly dropped: DroppedWeapon[] = [];
  /** Glass left by lightning, until it crumbles or someone walks over it. */
  readonly glass: Glass[] = [];
  private nextGlassId = 1;
  /** The shacks players built, seen only by the living (but markets by ghosts too). They stand until someone brings them down. */
  readonly shacks: Shack[] = [];
  private nextShackId = 1;
  private readonly roadNet: RoadNet;
  /** The contracts players made for each other, taken or not (see contracts.ts). */
  readonly contracts: Contract[] = [];
  private nextContractId = 1;
  private readonly shackRng: Rng;
  readonly arrows: Arrow[] = [];
  /** The bikes around, ridden or parked. Who is on one is kept with the players (Player.ride). */
  readonly bikes: Bike[] = [];
  /** The zeppelins in the air. Who is aboard is kept with the players (Player.ride). */
  readonly zeppelins: Zeppelin[] = [];
  /** Storm clouds drifting over the map, striking with lightning (see storm.ts). Only the host moves them. */
  readonly storms: Storm[] = [];
  private readonly stormRng: Rng;
  readonly results: GameResult[] = [];
  readonly events: SimEvent[] = [];
  private eventSeq = 0;
  private nextPlayerId = 1;
  /** Mushrooms count along, so that Player.pickTarget is never ambiguous. */
  private nextFlowerId = 1;
  private nextGameId = 1;
  private nextArenaId = 1;
  private nextTotemId = 1;
  private nextArrowId = 1;
  private nextPigeonId = 1;
  private nextDropId = 1;
  /** Who picked up a weapon and still holds E: they must let go first, or they would swap back and forth. */
  private readonly grabbing = new Set<number>();
  /** Who picked a pocket and still holds E (by player id): that press does nothing else. */
  private readonly robbing = new Set<number>();
  private nextVehicleId = 1;
  private readonly rng: Rng;
  private readonly bloomRng: Rng;
  /**
   * The friend tags a friends-only duel seeker accepts, by player id. Only the host
   * knows them: they are not part of the player, which every guest is sent.
   */
  private readonly duelFriends = new Map<number, Set<string>>();

  constructor(
    readonly world: World,
    seed = 1,
    opts: { blooms?: number; mushrooms?: number; herds?: number; shootSpots?: number; ballFields?: number; crowns?: number; totems?: Partial<Record<TotemKind, number>>; storms?: number } = {},
  ) {
    // Another world, of another size, may have been made since this one.
    setWrapPeriod(world.size);
    this.rng = new Rng(seed);
    const zone = world.zone;
    this.pay = payIn(zone);
    // The first pigeon shoot is not far from the start; the others anywhere.
    const shoots = opts.shootSpots ?? zone.games.shootSpots ?? SHOOT_SPOTS;
    for (let i = 0; i < shoots; i++) {
      const a = (i === 0 ? this.findShootSite(world.spawnPoint, 40, 130) : null) ?? this.findShootSite(v(0, 0), 0, world.halfSize * 1.4);
      if (a) this.ranges.push({ arena: a, game: null, freeAt: 0 });
    }
    // Keep-up fields draw from their own random numbers, so shoots and totems come out as without them.
    const fieldRng = new Rng(seed * 7919 + 17);
    for (let i = 0; i < (opts.ballFields ?? zone.games.ballFields ?? BALL_FIELDS); i++) {
      // The first field is not too far from the start.
      const a = this.findFieldSite(fieldRng, i === 0 ? world.spawnPoint : undefined);
      if (a) this.fields.push({ arena: a, balls: [], reserve: BALL_RESERVE, freeAt: 0 });
    }
    const counts = { ...TOTEM_COUNTS, revive: reviveTotemCount(world.size * world.size, zone.reviveDistance), ...zone.totems, ...opts.totems };
    for (const kind of ['revive', 'devil', 'angel', 'survival'] as TotemKind[]) {
      for (let i = 0; i < counts[kind]; i++) {
        // The first quest totems are not too far from the start.
        const near = kind === 'revive' ? undefined : world.spawnPoint;
        this.totems.push({ id: this.nextTotemId++, kind, pos: this.findTotemSpot(near), readyAt: 0, charges: 1 });
      }
    }
    // Judge totems, for ghosts to swear revenge at, anywhere on the map. Their own random numbers too.
    const judgeRng = new Rng(seed * 15485863 + 47);
    for (let i = 0; i < counts.judge; i++) {
      this.totems.push({ id: this.nextTotemId++, kind: 'judge', pos: this.findTotemSpot(undefined, judgeRng), readyAt: 0, charges: 1 });
    }
    // Crowns go where there is still room. Their own random numbers too.
    this.crownRng = new Rng(seed * 32452843 + 61);
    for (let i = 0; i < (opts.crowns ?? zone.games.crowns ?? CROWN_SPOTS); i++) {
      // The first one is not too far from the start.
      const a = (i === 0 ? this.findCrownSite(world.spawnPoint, 40, 130) : null) ?? this.findCrownSite(v(0, 0), 0, world.halfSize * 1.4);
      if (a) this.crowns.push({ id: a.id, known: { pos: { ...a.center }, at: 0 }, pos: { ...a.center }, wearer: null, until: null, nextAt: null, stay: { pos: { ...a.center }, since: 0 }, hiddenAt: 0, glintAt: 0, glintNext: CROWN_GLINT_EVERY, payAt: 0, glint: null });
    }
    this.shackRng = new Rng(seed * 6700417 + 5);
    this.roadNet = new RoadNet(this.world);
    this.keepNeutralShacks();
    // Blooms start anywhere, with their flowers. Their own random numbers too.
    this.bloomRng = new Rng(seed * 49979687 + 29);
    for (let i = 0; i < (opts.blooms ?? zone.games.blooms ?? BLOOM_COUNT); i++) {
      const apart = (c: Vec2) => this.blooms.every((b) => dist(b.from, c) >= BLOOM_GAP);
      const from =
        this.bloomSite(v(0, 0), 0, world.halfSize * 1.4, (c) => apart(c) && this.gameRoom(c) >= 0) ??
        this.bloomSite(v(0, 0), 0, world.halfSize * 1.4, apart) ??
        world.findLand(this.bloomRng, v(0, 0), 0, world.halfSize);
      const b: Bloom = { id: i + 1, from, to: from, leftAt: 0, arrivesAt: 0, growsAt: FLOWER_GROW_SECONDS };
      this.blooms.push(b);
      this.sendBloom(b);
      for (let k = 0; k < BLOOM_FLOWERS; k++) this.growFlower(b, false);
    }
    this.mushroomRng = new Rng(seed * 15485863 + 41);
    this.mushroomCount = opts.mushrooms ?? zone.games.mushrooms ?? MUSHROOM_COUNT;
    this.herdRng = new Rng(seed * 122949823 + 53);
    this.herdCount = opts.herds ?? zone.games.herds ?? HERD_COUNT;
    // Storms start anywhere but near the start. Their own random numbers too.
    this.stormRng = new Rng(seed * 86028121 + 13);
    for (let i = 0; i < (opts.storms ?? zone.storms ?? 0); i++) this.addStorm(world.findLand(this.stormRng, world.spawnPoint, STORM_RADIUS + 40, world.halfSize));
  }

  /** Whether this game has totems of any of these kinds at all (they may be away for a moment). */
  hasTotem(...kinds: TotemKind[]): boolean {
    return this.totems.some((t) => kinds.includes(t.kind));
  }

  addPlayer(p: NewPlayer): Player {
    const wardrobe = sanitizeWardrobe(p.wardrobe);
    const id = this.nextPlayerId++;
    const player: Player = {
      id,
      name: p.name,
      color: p.color,
      isHuman: !!p.isHuman,
      skills: { ...p.skills },
      pos: p.pos ? { ...p.pos } : { ...this.world.spawnPoint },
      vel: v(0, 0),
      facing: Math.PI,
      stamina: staminaMax(p.skills),
      exhausted: false,
      sprinting: false,
      senseEnergy: senseMax(p.skills),
      sneaking: false,
      stillFor: 0,
      cover: null,
      hideWidth: null,
      watching: {},
      spotted: {},
      sense: null,
      seek: null,
      tag: p.tag ?? null,
      friendSense: null,
      devilSense: null,
      pickTarget: null,
      pickProgress: 0,
      crown: null,
      steal: null,
      robbed: null,
      coins: wardrobe.coins,
      owned: wardrobe.owned,
      outfit: wardrobe.outfit,
      ghost: false,
      revengeOn: null,
      killedBy: null,
      markSense: null,
      carried: null,
      carriedUntil: 0,
      boots: 'plain',
      bootsUntil: 0,
      glide: 0,
      glideDir: 0,
      ride: null,
      item: 'slingshot',
      emote: null,
      stunnedUntil: 0,
      quest: null,
      duel: null,
      ritual: null,
      duelSeek: null,
      action: null,
      readyAt: 0,
      safeUntil: 0,
      jumpY: 0,
      jumpVy: 0,
      jumpTouched: false,
      combo: null,
      stats: { picked: 0, trampled: 0, kills: 0, deaths: 0, pigeons: 0, disarms: 0 },
      input: emptyInput(),
    };
    this.players.push(player);
    return player;
  }

  /** A player leaves (for example a multiplayer guest disconnects). */
  removePlayer(id: number, announce = true) {
    const p = this.player(id);
    if (!p) return;
    const foe = this.duelFoe(p);
    if (foe) this.finishDuel(p, foe, null, `${p.name} left`);
    this.duelFriends.delete(p.id);
    this.leaveContracts(p);
    this.players.splice(this.players.indexOf(p), 1);
    if (announce) this.log('leave', `${p.name} left`, 'info', []);
  }

  player(id: number): Player | undefined {
    return this.players.find((p) => p.id === id);
  }

  /** The id counters and event number: what another browser needs, besides the game state, to take over as host. */
  counters(): SimCounters {
    return {
      eventSeq: this.eventSeq,
      nextPlayerId: this.nextPlayerId,
      nextFlowerId: this.nextFlowerId,
      nextDeerId: this.nextDeerId,
      nextGameId: this.nextGameId,
      nextArenaId: this.nextArenaId,
      nextTotemId: this.nextTotemId,
      nextArrowId: this.nextArrowId,
      nextPigeonId: this.nextPigeonId,
      nextBallId: this.nextBallId,
      nextDropId: this.nextDropId,
      nextGlassId: this.nextGlassId,
      nextVehicleId: this.nextVehicleId,
      nextShackId: this.nextShackId,
      nextContractId: this.nextContractId,
      ghostAverage: this.ghostAverage,
    };
  }

  /**
   * Continue as the host of a game this sim mirrored: take the old host's counters, and make sure no
   * new id or event number can clash with what is already in the game (the counters may be a moment old).
   */
  resumeAsHost(c: Partial<SimCounters> | undefined) {
    const above = (ids: number[]) => ids.reduce((m, x) => Math.max(m, x + 1), 1);
    const games = [...this.ranges.map((r) => r.game?.id ?? 0), ...this.results.map((r) => r.gameId)];
    const arenas = [...[...this.ranges, ...this.fields].map((h) => h.arena.id), ...this.crowns.map((c) => c.id)];
    this.eventSeq = Math.max(this.eventSeq, c?.eventSeq ?? 0, ...this.events.map((e) => e.seq));
    this.nextPlayerId = Math.max(this.nextPlayerId, c?.nextPlayerId ?? 0, above(this.players.map((p) => p.id)));
    this.nextFlowerId = Math.max(this.nextFlowerId, c?.nextFlowerId ?? 0, above(this.flowers.map((f) => f.id)), above(this.mushrooms.map((m) => m.id)));
    this.nextDeerId = Math.max(this.nextDeerId, c?.nextDeerId ?? 0, above(this.deer.map((d) => d.id)));
    this.nextGameId = Math.max(this.nextGameId, c?.nextGameId ?? 0, above(games));
    this.nextArenaId = Math.max(this.nextArenaId, c?.nextArenaId ?? 0, above(arenas));
    this.nextTotemId = Math.max(this.nextTotemId, c?.nextTotemId ?? 0, above(this.totems.map((t) => t.id)));
    this.nextArrowId = Math.max(this.nextArrowId, c?.nextArrowId ?? 0, above(this.arrows.map((a) => a.id)));
    this.nextPigeonId = Math.max(this.nextPigeonId, c?.nextPigeonId ?? 0, above(this.pigeons.map((p) => p.id)));
    const balls = this.fields.flatMap((f) => f.balls.map((b) => b.id));
    this.nextBallId = Math.max(this.nextBallId, c?.nextBallId ?? 0, above(balls));
    this.nextDropId = Math.max(this.nextDropId, c?.nextDropId ?? 0, above(this.dropped.map((d) => d.id)));
    this.nextGlassId = Math.max(this.nextGlassId, c?.nextGlassId ?? 0, above(this.glass.map((g) => g.id)));
    this.nextVehicleId = Math.max(this.nextVehicleId, c?.nextVehicleId ?? 0, above([...this.bikes, ...this.zeppelins].map((b) => b.id)));
    this.nextShackId = Math.max(this.nextShackId, c?.nextShackId ?? 0, above(this.shacks.map((s) => s.id)));
    this.nextContractId = Math.max(this.nextContractId, c?.nextContractId ?? 0, above(this.contracts.map((o) => o.id)));
    if (c?.ghostAverage !== undefined) this.ghostAverage = c.ghostAverage;
    // Who a friends-only duel seeker accepts stayed with the old host: they have to call again.
    for (const p of this.players) if (p.duelSeek?.friendsOnly && !this.duelFriends.has(p.id)) p.duelSeek = null;
  }

  flower(id: number): Flower | undefined {
    return this.flowers.find((f) => f.id === id);
  }

  growingFlowers(): Flower[] {
    return this.flowers.filter((f) => f.state === 'growing');
  }

  /** The bloom a player is in, if any. */
  bloomOf(p: Player): Bloom | undefined {
    if (p.ghost) return undefined;
    return this.blooms.find((b) => within(p.pos, bloomPos(b, this.time), BLOOM_RADIUS));
  }

  /** The hunt spot with a flock whose area a player is in, if any. */
  rangeOf(p: Player): ShootSpot | undefined {
    if (p.ghost) return undefined;
    return this.ranges.find((r) => r.game && within(p.pos, r.arena.center, r.arena.radius + 4));
  }

  /**
   * Whether a player can hunt pigeons: alive, with the slingshot (or a bow) to shoot with. A melee weapon
   * (a blade or the shield) takes the slingshot's place, so with one of those you cannot.
   */
  canShootPigeons(p: Player): boolean {
    return !p.ghost && !isMelee(p.carried);
  }

  nearestRange(pos: Vec2, filter: (r: ShootSpot) => boolean = () => true): ShootSpot | undefined {
    let best: ShootSpot | undefined;
    let bestD = Infinity;
    for (const r of this.ranges) {
      if (!filter(r)) continue;
      const d = dist(pos, r.arena.center);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  pigeon(id: number): Pigeon | undefined {
    return this.pigeons.find((pg) => pg.id === id);
  }

  /** Pigeons still in play: on a branch, up in the sky after a scatter, or flying to another tree. */
  livePigeons(): Pigeon[] {
    return this.pigeons.filter((pg) => pg.state === 'perched' || pg.state === 'sky' || (pg.state === 'flying' && !pg.leaving));
  }

  /**
   * Whether a player can see a pigeon. One sitting in a tree is hard to make out
   * among the leaves (Sight sets how far); one in flight is easy to spot.
   */
  canSeePigeon(p: Player, pg: Pigeon): boolean {
    if (p.ghost || pg.state === 'fled') return false;
    const d = dist(p.pos, pg.pos);
    return pg.state === 'perched' ? d <= pigeonSightRange(p.skills) : d <= 70;
  }

  /**
   * Whether a low shot from one point toward another passes no tree trunk or boulder
   * on the way (the last couple of meters, up in the target's own tree, do not count).
   */
  clearShot(from: Vec2, to: Vec2): boolean {
    const d = dist(from, to);
    const dir = norm(sub(to, from));
    for (let s = 0.8; s < d - 2; s += 0.5) {
      if (this.world.obstaclesNear(add(from, scale(dir, s)), 0.15).length > 0) return false;
    }
    return true;
  }

  /** The market (the shack with clothes and songs) a player stands at, if any: living or a ghost. */
  shopAt(p: Player): Shack | undefined {
    const s = this.shackAt(p);
    return s?.kind === 'fun' ? s : undefined;
  }

  /** What an item costs this player now: dearer with every item they already own. */
  priceFor(p: Player, id: string): number {
    const c = cosmetic(id) ?? (id === FREE_TRACK ? undefined : track(id));
    return c ? price(c, p.owned.length) : Infinity;
  }

  /** Whether the player can buy an item right now. */
  canBuy(p: Player, id: string): boolean {
    return !!this.shopAt(p) && !p.owned.includes(id) && p.coins >= this.priceFor(p, id);
  }

  /**
   * The nearest shack a player stands at, if any (lightning rods sell nothing). Ghosts see only the markets (see
   * seenByGhosts); riders must get off first.
   */
  shackAt(p: Player): Shack | undefined {
    if (p.ride) return undefined;
    let best: Shack | undefined;
    for (const s of this.shacks) {
      if (!isShop(s.kind)) continue;
      if (p.ghost && !seenByGhosts(s.kind)) continue;
      const d = dist(p.pos, s.pos);
      if (d <= SHACK_RANGE && (!best || d < dist(p.pos, best.pos))) best = s;
    }
    return best;
  }

  /**
   * The weapon on the ground that E picks up right now, if any: the nearest in reach that is not what
   * they carry already. Totems, markers, ball posts and flowers go first; riders must get off.
   */
  grabbable(p: Player): DroppedWeapon | undefined {
    if (p.ghost || p.ride || p.action || p.ritual || p.pickTarget !== null) return undefined;
    let best: DroppedWeapon | undefined;
    let bestD = GRAB_RANGE;
    for (const d of this.dropped) {
      const gap = dist(p.pos, d.pos);
      if (gap > bestD || d.weapon === p.carried || d.until <= this.time) continue;
      best = d;
      bestD = gap;
    }
    if (!best || this.usableTotem(p) || this.servable(p)) return undefined;
    if (this.growingFlowers().some((f) => within(p.pos, f.pos, PICK_RANGE) && this.canSee(p, f))) return undefined;
    return best;
  }

  /** Whether the player can buy this weapon right now: at a shack that sells it, with the coins, and not carrying one already. */
  canArm(p: Player, id: Weapon): boolean {
    const w = weaponSpec(id);
    return !!w && this.shackAt(p)?.kind === shackFor(id) && p.coins >= w.price;
  }

  /** Whether the player can buy these boots right now: at a cobbler, with the coins. (The same kind again: a new pair.) */
  canShoe(p: Player, id: Boot): boolean {
    const b = bootSpec(id);
    return !!b && b.price > 0 && this.shackAt(p)?.kind === 'boots' && p.coins >= b.price;
  }

  /** The monument a living player stands at, if any: the nearest whose plate they can read. */
  monumentAt(p: Player): Shack | undefined {
    if (p.ghost || p.ride) return undefined;
    let best: Shack | undefined;
    let bestD = MONUMENT_REACH;
    for (const s of this.shacks) {
      if (!s.monument) continue;
      const d = dist(p.pos, s.pos) - shackRadius(s);
      if (d <= bestD) [best, bestD] = [s, d];
    }
    return best;
  }

  /** Where a player facing this way would build: a few steps in front of them, further for a big monument. */
  buildSpot(p: Player, facing = p.facing, monument?: Pick<MonumentDesign, 'size'>): Vec2 {
    return wrap(add(p.pos, scale(fromHeading(facing), BUILD_DIST + (monument ? extraRoom({ kind: 'monument', monument }) : 0))));
  }

  /**
   * Why a player facing this way cannot build this kind now, in a few words; null when they can. Shops keep SHACK_GAP
   * apart; a lightning rod only ROD_GAP from anything, so it can stand among the shops it guards. Around a monument that much
   * more is needed as it is bigger than a shack. A waypoint comes with these roads.
   */
  buildProblem(p: Player, facing = p.facing, kind: ShackKind = 'melee', roads: readonly Road[] = [], monument?: Pick<MonumentDesign, 'size'>): string | null {
    if (p.ghost) return 'ghosts cannot build';
    if (p.ride) return 'get off first';
    const what = { kind, monument };
    const extra = extraRoom(what);
    const cost = shackCost(what) + roads.reduce((sum, r) => sum + roadCost(r.length), 0);
    if (p.coins < cost) return `it costs ${cost} coins`;
    const w = this.world;
    const c = this.buildSpot(p, facing, monument);
    if (isShop(kind) && this.shacks.some((s) => isShop(s.kind) && dist(s.pos, c) < SHACK_GAP)) return 'too close to another shack';
    if (this.shacks.some((s) => dist(s.pos, c) < ROD_GAP + extra + extraRoom(s))) return 'too close to another building';
    if (!isWaypoint(kind) && this.roads.on(c, shackRadius(what))) return 'a road is in the way';
    const markers = this.fields.map((h) => h.arena.center);
    // (Totems only ghosts can see do not count: that would give them away, and ghosts float through shacks.)
    const totems = this.totems.filter((t) => t.readyAt <= this.time && !ghostOnly(t.kind)).map((t) => t.pos);
    if ([...markers, ...totems].some((m) => dist(m, c) < SHACK_GAP / 2 + extra)) return 'too close to a totem';
    const clear = BUILD_CLEAR + extra;
    if (w.obstaclesNear(c, clear).length > 0) return 'something is in the way';
    if (this.players.some((q) => q !== p && !q.ghost && dist(q.pos, c) < shackRadius(what) + PLAYER_RADIUS)) return 'someone is in the way';
    let lo = w.groundAt(c);
    let hi = lo;
    for (let i = 0; i < 8; i++) {
      const q = add(c, scale(fromHeading((i * Math.PI) / 4), clear));
      if (w.isWater(q)) return 'too close to the water';
      lo = Math.min(lo, w.groundAt(q));
      hi = Math.max(hi, w.groundAt(q));
    }
    if (hi - lo > BUILD_SLOPE + extra * 0.3) return 'too steep';
    return roads.find((r) => r.problem)?.problem ?? null;
  }

  /** The roads there are now. */
  get roads(): RoadNet {
    return this.roadNet.update(this.shacks);
  }

  /** The waypoints that a new one here, turned this way, could get a road to, and those roads. */
  roadOptions(at: Vec2, turn: number): RoadOption[] {
    return roadOptions(this.world, waypointAt(at, turn), this.shacks);
  }

  /** The teleporter this one is linked to, if any. It has one link, made when the newer of the two was built. */
  gateOf(s: Shack): Shack | undefined {
    return s.kind !== 'teleporter' ? undefined : this.shacks.find((x) => x.kind === 'teleporter' && (x.id === s.gate || x.gate === s.id));
  }

  /** The teleporters a new one can be linked to (not linked yet, or their other end is gone): p's own first, then the nearest. */
  freeGates(p: Player): Shack[] {
    return this.shacks
      .filter((s) => s.kind === 'teleporter' && !this.gateOf(s))
      .sort((a, b) => Number(b.owner === p.id) - Number(a.owner === p.id) || dist(a.pos, p.pos) - dist(b.pos, p.pos));
  }

  /** The teleporter a player stands on, if any. Ghosts do not see them, and riders must get off first. */
  gateAt(p: Player): Shack | undefined {
    return p.ghost || p.ride ? undefined : this.shacks.find((s) => s.kind === 'teleporter' && within(s.pos, p.pos, WAYPOINT_RADIUS));
  }

  /** How far along a player is in being taken to the other teleporter, 0 to 1. */
  warpProgress(p: Player): number {
    return Math.max(0, p.warp ?? 0) / TELEPORT_SECONDS;
  }

  /** Holding E on a linked teleporter takes you to the other one. Returns whether E does this now. */
  private teleport(p: Player, held: boolean, dt: number): boolean {
    const from = held && !p.action ? this.gateAt(p) : undefined;
    const to = from && this.gateOf(from);
    if (!from || !to) {
      // (Once you arrive, E must be let go before it takes you back.)
      if (!held || !((p.warp ?? 0) < 0)) p.warp = 0;
      return false;
    }
    if ((p.warp ?? 0) < 0) return true;
    p.warp = (p.warp ?? 0) + dt;
    if (p.warp < TELEPORT_SECONDS) return true;
    p.warp = -1;
    p.pos = { ...to.pos };
    p.vel = v(0, 0);
    p.glide = 0;
    this.log('teleport', `${p.name} left by teleporter`, 'info', [p.id], from.pos);
    this.log('teleport', `${p.name} came out of a teleporter`, 'info', [p.id], to.pos);
    return true;
  }

  /** How much faster (1: not) a player is for being on a road. Ghosts do not even see them. */
  roadBoost(p: Player): number {
    return !p.ghost && !p.sneaking && this.roads.on(p.pos) ? ROAD_SPEED : 1;
  }

  /** Whether any shack stands this close to a point. */
  shackNear(c: Vec2, r: number): boolean {
    return this.shacks.some((s) => dist(s.pos, c) < r);
  }

  /** Slowed by sprint boots: since the last sprint, until the stamina bar is full again. */
  isWinded(p: Player): boolean {
    return p.boots === 'sprint' && !p.ghost && !p.sprinting && p.stamina < staminaCap(p);
  }

  /** Going faster than a walk, sprinting, on skates or driving a bike: it tramples flowers and scares pigeons. */
  isRushing(p: Player): boolean {
    if (p.ride) return p.ride.seat === 'driver' && p.ride.phase !== 'on' && len(p.vel) > WALK_SPEED + 0.3;
    return p.sprinting || (p.boots === 'skates' && !p.ghost && len(p.vel) > WALK_SPEED + 0.3);
  }

  /** Whether a raised shield is up right now. */
  isBlocking(p: Player): boolean {
    return p.action?.kind === 'block' && p.action.end > this.time;
  }

  /** Pays coins. */
  award(p: Player, coins: number) {
    p.coins += coins;
  }

  /** The totem a player can use right now, if any. A ghost with a killer to pay back can use a judge totem. */
  usableTotem(p: Player): Totem | undefined {
    if (p.ride) return undefined;
    return this.totems.find((t) => {
      if (t.readyAt > this.time || dist(p.pos, t.pos) > TOTEM_RANGE) return false;
      if (p.ghost) return t.kind === 'revive' || (t.kind === 'judge' && this.canTakeRevenge(p));
      if (t.kind === 'survival') return !p.quest && t.gatherUntil === undefined;
      return t.kind !== 'revive' && t.kind !== 'judge' && !p.quest;
    });
  }

  /** A survival totem whose gathering countdown runs, near enough to join, if any. */
  gatheringNear(p: Player): Totem | undefined {
    return this.totems.find((t) => t.gatherUntil !== undefined && within(p.pos, t.pos, SURVIVAL_RANGE));
  }

  /** The living members of a survival group. */
  survivors(group: string): Player[] {
    return this.players.filter((q) => !q.ghost && q.quest?.kind === 'survival' && q.quest.group === group);
  }

  /** The living members of p's survival group, p included; empty if p is not on a survival. */
  survivalGroup(p: Player): Player[] {
    const g = p.quest?.kind === 'survival' ? p.quest.group : undefined;
    return g === undefined ? [] : this.survivors(g);
  }

  /** Whether q is on a survival that p is not part of: killing q pays p the bounty. */
  isPrey(p: Player, q: Player): boolean {
    if (q.ghost || q.quest?.kind !== 'survival') return false;
    return !(p.quest?.kind === 'survival' && p.quest.group === q.quest.group);
  }

  /**
   * Whether p would gain coins by killing q: on a devil's quest anyone pays, on an
   * angel's quest a devil does, in a duel or a revenge the foe does, and a survivor
   * pays its bounty to anyone outside its group. So does the target of a kill contract p took, and
   * whoever endangers what p protects: that saves p's stake. Bots only attack when it does.
   */
  killPays(p: Player, q: Player): boolean {
    return this.killRewards(p, q) || (!p.ghost && !q.ghost && p !== q && this.contracts.some((o) => o.kind === 'protect' && o.takers.includes(p.id) && this.endangers(q, o)));
  }

  /** The same, leaving out what p protects. */
  private killRewards(p: Player, q: Player): boolean {
    if (p.ghost || q.ghost || p === q) return false;
    if (this.contracts.some((o) => o.kind === 'kill' && o.target === q.id && o.takers.includes(p.id))) return true;
    const k = p.quest?.kind;
    if (k === 'devil') return true;
    if (k === 'angel' && q.quest?.kind === 'devil') return true;
    if (this.duelFoe(p) === q || this.revengeFoe(p) === q) return true;
    return this.isPrey(p, q);
  }

  /** Whether everyone can see where this survivor is right now. */
  isRevealed(q: Player): boolean {
    return q.quest?.kind === 'survival' && !q.ghost && (q.quest.revealUntil ?? 0) > this.time;
  }

  /** Whether a ghost can take revenge: it was killed, and its killer is still in the game. */
  canTakeRevenge(p: Player): boolean {
    return p.ghost && p.revengeOn !== null && !!this.player(p.revengeOn);
  }

  /** Whether a player notices a totem: it is there and near enough. The same rule for humans and AI. Only ghosts see revival and judge totems. */
  canSeeTotem(p: Player, t: Totem): boolean {
    if (ghostOnly(t.kind) && !p.ghost) return false;
    // A survival being gathered draws the eye: it is seen from much further.
    const range = totemSightRange(p.skills) * (t.gatherUntil !== undefined ? 3 : 1);
    return t.readyAt <= this.time && within(p.pos, t.pos, range);
  }

  /** The totem a player's finding spell points to, if any. */
  seekTarget(p: Player): Totem | undefined {
    const id = p.seek?.totemId;
    return id === null || id === undefined ? undefined : this.totems.find((t) => t.id === id);
  }

  /** Whether a player sees a mushroom: the living do, from further than a flower. */
  canSeeMushroom(p: Player, m: Mushroom): boolean {
    return m.state === 'growing' && !p.ghost && dist(p.pos, m.pos) <= mushroomSightRange(p.skills);
  }

  /** The mushroom a player can pick right now, if any: one they see, within reach. */
  pickableMushroom(p: Player): Mushroom | undefined {
    if (p.ghost || p.ride) return undefined;
    return this.mushrooms.find((m) => m.state === 'growing' && within(p.pos, m.pos, PICK_RANGE));
  }

  /** Whether what a player is picking is a mushroom, not a flower. */
  picksMushroom(p: Player): boolean {
    return p.pickTarget !== null && this.mushrooms.some((m) => m.id === p.pickTarget);
  }

  /** How far a player is with what they are picking, 0 to 1. */
  pickFraction(p: Player): number {
    return p.pickProgress / (this.picksMushroom(p) ? MUSHROOM_PICK_TIME : PICK_TIME);
  }

  /**
   * How far away a shot aimed this way should come down: at whoever, or whichever deer, is closest to the line of aim,
   * otherwise at a shack on it.
   */
  aimDistance(me: Player, aim: number): number {
    const { maxRange } = shotStats(me.item);
    const targets = [
      ...this.players.filter((q) => q !== me && !q.ghost && !this.aloft(q) && this.canSeePlayer(me, q)),
      ...this.deer.filter((d) => alive(d) && this.canSeeDeer(me, d)),
    ];
    let best: number | undefined;
    let bestOff = 0.3;
    for (const q of targets) {
      const d = dist(me.pos, q.pos);
      const off = Math.abs(angleDiff(heading(sub(q.pos, me.pos)), aim));
      if (d > maxRange || off >= bestOff) continue;
      bestOff = off;
      best = d;
    }
    if (best !== undefined) return best;
    for (const s of this.shacks) {
      const { pos } = shackBody(s);
      const d = dist(me.pos, pos);
      if (s.owner === me.id || d > maxRange) continue;
      const off = Math.abs(angleDiff(heading(sub(pos, me.pos)), aim));
      if (off * d < 1.2 && d < (best ?? Infinity)) best = d;
    }
    return best ?? ARROW_DEFAULT_RANGE;
  }

  /** Whether a player sees a deer: the living do, from as far as a mushroom. */
  canSeeDeer(p: Player, d: Deer): boolean {
    return !p.ghost && dist(p.pos, d.pos) <= deerSightRange(p.skills);
  }

  /** What a player can perceive: the same rule for humans (rendering) and AI (decisions). */
  canSee(p: Player, f: Flower): boolean {
    if (f.state !== 'growing' || p.ghost) return false;
    if (p.sense && p.sense.flowerId === f.id && p.sense.until > this.time) return true;
    const range = f.hidden ? hiddenSightRange(p.skills) : sightRange(p.skills);
    return within(p.pos, f.pos, range);
  }

  /**
   * Whether a viewer can see another player. A hidden sneaker is seen only once the viewer has
   * kept them near the middle of its view for a while, and a little after. Ghosts and yourself
   * are always seen.
   */
  canSeePlayer(viewer: Player, q: Player): boolean {
    if (q === viewer || q.ghost) return true;
    // Whoever just took the crown is seen by nobody; when it glints, by everybody.
    if (q.crown) {
      if (this.time < q.crown.glintUntil) return true;
      if (this.time < q.crown.veilUntil) return false;
    }
    if (q.hideWidth === null) return true;
    const since = viewer.watching[q.id];
    if (since !== undefined && this.time - since >= this.spotSeconds(q)) return true;
    return this.time < (viewer.spotted[q.id] ?? -Infinity);
  }

  /**
   * Whether a hidden player is near the middle of a viewer's view: close enough to its line of
   * sight, and not in the blind spot behind it. Close by, that is anywhere in view.
   */
  inGaze(viewer: Player, q: Player): boolean {
    if (q.hideWidth === null || this.isVeiled(q)) return false;
    if (!within(q.pos, viewer.pos, SPOT_RANGE)) return false;
    const rel = sub(q.pos, viewer.pos);
    const d = len(rel);
    const f = fromHeading(viewer.facing);
    if (rel.x * f.x + rel.z * f.z < VIEW_COS * d) return false;
    return Math.abs(rel.x * f.z - rel.z * f.x) <= q.hideWidth * sightFactor(viewer.skills);
  }

  /** How long someone has to keep looking right at a hidden player to see them. */
  spotSeconds(q: Player): number {
    return q.crown ? CROWN_SPOT_SECONDS : SPOT_SECONDS;
  }

  /** Whether a player just took the crown, or it just glinted, and nobody can see them for a moment. */
  isVeiled(p: Player): boolean {
    return !!p.crown && this.time >= p.crown.glintUntil && this.time < p.crown.veilUntil;
  }

  /** Players who started hiding this step. */
  private justHid: Player[] = [];

  /** Whether a spot is in front of or beside a viewer, not in the blind spot behind it. */
  inView(viewer: Player, at: Vec2): boolean {
    const rel = sub(at, viewer.pos);
    const f = fromHeading(viewer.facing);
    return rel.x * f.x + rel.z * f.z >= VIEW_COS * len(rel);
  }

  /** Whether q would notice an emoji over p's head: p is close by, in view, and not hidden from q. */
  canShow(p: Player, q: Player): boolean {
    return within(p.pos, q.pos, EMOTE_RANGE) && this.inView(q, p.pos) && this.canSeePlayer(q, p);
  }

  /** Keeps track of who is looking at whom among the hidden. */
  private updateGaze() {
    for (const v of this.players) {
      for (const key in v.watching) {
        const id = Number(key);
        const q = this.player(id);
        if (q && this.inGaze(v, q)) continue;
        // Looked away from someone spotted: they stay seen a moment longer.
        if (q && q.hideWidth !== null && this.time - v.watching[id] >= this.spotSeconds(q)) v.spotted[id] = this.time + SPOT_GRACE;
        delete v.watching[id];
      }
      for (const key in v.spotted) {
        const id = Number(key);
        const q = this.player(id);
        if (!q || q.hideWidth === null || this.time >= v.spotted[id]) delete v.spotted[id];
      }
    }
    for (const q of this.players) {
      if (q.hideWidth === null) continue;
      const fresh = this.justHid.includes(q) && !this.isVeiled(q);
      for (const v of this.players) {
        if (v === q || v.watching[q.id] !== undefined) continue;
        if (this.inGaze(v, q)) {
          // Someone already in view who starts sneaking is not lost: they were watched all along.
          v.watching[q.id] = fresh ? this.time - this.spotSeconds(q) : this.time;
          if (fresh) delete v.spotted[q.id];
        } else if (fresh) v.spotted[q.id] = this.time + SPOT_GRACE;
      }
    }
    this.justHid = [];
  }

  /** The cover at a spot: inside a bush, or close to a tree trunk. */
  coverAt(pos: Vec2): Cover | null {
    if (this.world.bushesNear(pos, 3).some((b) => within(b.pos, pos, b.radius))) return 'bush';
    if (this.world.treesNear(pos, 5).some((t) => within(t.pos, pos, t.trunkRadius + TREE_COVER))) return 'tree';
    return null;
  }

  /** Works out from how far a player can be seen, after they moved this step. */
  private updateStealth(p: Player, dt: number) {
    const was = p.hideWidth;
    this.setStealth(p, dt);
    if (was === null && p.hideWidth !== null) this.justHid.push(p);
  }

  private setStealth(p: Player, dt: number) {
    const still = len(p.vel) < 0.3 && len(p.input.move) < 0.05;
    p.stillFor = still ? p.stillFor + dt : 0;
    // Swinging or drawing a bow gives you away.
    if (!p.sneaking || p.ghost || p.action) {
      p.cover = null;
      p.hideWidth = null;
      return;
    }
    if (p.stillFor < STILL_SECONDS) {
      p.cover = null;
      p.hideWidth = SNEAK_WIDTH_MOVING;
      return;
    }
    p.cover = this.coverAt(p.pos);
    p.hideWidth = p.cover === 'bush' ? SNEAK_WIDTH_BUSH : p.cover === 'tree' ? SNEAK_WIDTH_TREE : SNEAK_WIDTH_STILL;
  }

  canBeHit(p: Player): boolean {
    return !p.ghost && this.time >= p.safeUntil;
  }

  /** Whether a slingshot stone has a player stunned right now. */
  isStunned(p: Player): boolean {
    return !p.ghost && this.time < p.stunnedUntil;
  }

  /** Whether a stone would stun them: not again until a while after the last stun. */
  canBeStunned(p: Player): boolean {
    return this.canBeHit(p) && (p.stunnedUntil === 0 || this.time >= p.stunnedUntil + STUN_IMMUNE);
  }

  /**
   * A slingshot stone hits q: for a moment they cannot move or act. Whatever they were doing breaks off:
   * a swing, a draw or a raised shield, picking, a ritual, a theft, sneaking. It kills nobody.
   */
  private stun(q: Player, by: Player | undefined) {
    if (!this.canBeStunned(q)) return;
    q.stunnedUntil = this.time + STUN_SECONDS;
    q.action = null;
    q.combo = null;
    q.ritual = null;
    q.pickTarget = null;
    q.pickProgress = 0;
    q.warp = 0;
    q.steal = null;
    q.sprinting = false;
    q.sneaking = false;
    q.hideWidth = null;
    q.cover = null;
    q.glide = 0;
    if (!q.ride) q.vel = v(0, 0);
    this.log('stun', `${by ? by.name : 'Someone'} stunned ${q.name} with a stone`, 'info', by ? [by.id, q.id] : [q.id], q.pos);
  }

  log(type: EventType, text: string, kind: EventKind, involves: number[], at?: Vec2, y?: number, weapon?: Weapon) {
    this.events.push({
      seq: ++this.eventSeq,
      t: this.time,
      type,
      text,
      kind,
      involves,
      ...(at ? { at: { ...at } } : {}),
      ...(y !== undefined ? { y } : {}),
      ...(weapon ? { weapon } : {}),
    });
    if (this.events.length > 200) this.events.splice(0, this.events.length - 200);
  }

  step(dt: number) {
    this.time += dt;
    // The ghost count, averaged: it sets the charges of new revival totems.
    const ghosts = this.players.reduce((n, p) => n + (p.ghost ? 1 : 0), 0);
    this.ghostAverage += (ghosts - this.ghostAverage) * Math.min(1, dt / GHOST_AVERAGE_SECONDS);
    for (const p of [...this.players]) this.stepPlayer(p, dt);
    this.stepPigeons();
    this.stepHerds(dt);
    this.stepArrows(dt);
    for (const f of this.fields) this.stepField(f, dt);
    this.resolveCollisions();
    this.stepBikes(dt);
    this.stepZeppelins(dt);
    // The map wraps around: whoever walked off one edge comes back in at the other.
    for (const p of this.players) p.pos = wrap(p.pos);
    for (const a of this.arrows) a.pos = wrap(a.pos);
    this.updateGaze();
    this.trample();
    this.startlePigeons();
    this.stepBlooms();
    this.stepMushrooms();
    this.stepCrowns();
    this.stepStorms();
    for (const r of this.ranges) this.updateShoot(r, dt);
    this.duelHands();
    this.matchDuels();
    this.stepGatherings();
    this.stepContracts();
    this.keepNeutralShacks();
    for (let i = this.dropped.length - 1; i >= 0; i--) if (this.dropped[i].until <= this.time) this.dropped.splice(i, 1);
    for (const p of this.players) {
      p.input.ritual = undefined;
      p.input.duelFriends = undefined;
      p.input.sense = false;
      p.input.seek = undefined;
      p.input.senseFriends = undefined;
      p.input.use = false;
      p.input.jump = false;
      p.input.buy = undefined;
      p.input.wear = undefined;
      p.input.arm = undefined;
      p.input.boots = undefined;
      p.input.buyVehicle = undefined;
      p.input.mount = undefined;
      p.input.build = undefined;
      p.input.donate = undefined;
      p.input.contract = undefined;
      p.input.takeContract = undefined;
    }
  }

  // ---- players -------------------------------------------------------------

  private stepPlayer(p: Player, dt: number) {
    p.senseEnergy = Math.min(senseMax(p.skills), p.senseEnergy + senseRegen(p.skills) * dt);
    if (p.sense && (p.sense.until <= this.time || (p.sense.guide && p.ghost))) p.sense = null;
    if (p.sense?.guide && this.flower(p.sense.flowerId ?? -1)?.state !== 'growing') p.sense.flowerId = this.nearestFlower(p.pos)?.id ?? null;
    this.stepSeek(p);
    if (p.friendSense && p.friendSense.until <= this.time) p.friendSense = null;
    if (p.devilSense && p.devilSense.until <= this.time) p.devilSense = null;

    // Stunned: no moving, no acting, nothing picked; only what was under way runs on (a fall, a bike rolling, a zeppelin drifting).
    const input = this.isStunned(p) ? emptyInput() : p.input;

    if (p.duel) this.stepDuel(p);
    if (p.quest && this.time >= p.quest.until) this.endQuest(p);
    else if (p.quest?.kind === 'revenge' && !this.revengeFoe(p)) this.endQuest(p); // the killer left
    if (p.quest?.kind === 'survival') this.stepSurvival(p);
    if (p.ghost && p.revengeOn !== null && !this.player(p.revengeOn)) p.revengeOn = null;
    this.stepAction(p, input);
    this.stepRobbed(p);
    if (p.emote && (p.ghost || this.time >= p.emote.until)) p.emote = null;
    if (input.emote && !p.ghost) p.emote = { kind: input.emote, until: this.time + EMOTE_SECONDS };

    if (input.face !== undefined && !p.action) p.facing = input.face;
    // Q senses the way back to life for a ghost, and the killer on a revenge or the target of a kill contract. Otherwise it does nothing: the flower finding ritual finds flowers.
    if (input.sense) {
      if (p.ghost) this.castSeek(p, 'revive');
      else this.senseKiller(p);
    }
    else if (input.seek) this.castSeek(p, input.seek);
    if (input.senseFriends) this.senseFriends(p, input.senseFriends);
    if (input.block && hasShield(p.item)) this.raiseShield(p, input);
    if (input.use) this.use(p, input);
    this.stepJump(p, input, dt);
    if (input.buy) this.buy(p, input.buy);
    if (input.wear) this.wear(p, input.wear);
    if (input.arm) this.arm(p, input.arm);
    if (input.boots) this.shoe(p, input.boots);
    if (input.buyVehicle) this.buyVehicle(p, input.buyVehicle);
    if (input.mount) this.mount(p);
    if (input.build) this.build(p, input.build, input.aim);
    if (input.donate) this.donate(p, input.donate);
    if (input.contract) this.makeContract(p, input.contract);
    if (input.takeContract !== undefined) this.takeContract(p, input.takeContract);
    if (input.ritual) this.startRitual(p, input.ritual, input.duelFriends);
    this.stepRitual(p, input);

    // Interact: revive or take a quest at a totem, start a shoot, pick a pocket, otherwise pick a flower.
    const totem = input.interact ? this.usableTotem(p) : undefined;
    const field = input.interact && !totem ? this.servable(p) : undefined;
    if (!input.interact) this.grabbing.delete(p.id);
    if (!input.interact) this.robbing.delete(p.id);
    // A weapon on the ground goes first, but walking over one does not break off a theft under way.
    const crown = input.interact && !totem && !field ? this.takeableCrown(p) : undefined;
    const drop = input.interact && !crown && !p.steal && !this.robbing.has(p.id) && !this.grabbing.has(p.id) ? this.grabbable(p) : undefined;
    const stealing = input.interact && !crown && !drop && !totem && !field && p.pickTarget === null && this.steal(p);
    if (!stealing) p.steal = null;
    const warping = this.teleport(p, input.interact && !crown && !drop && !totem && !field && !stealing, dt);
    if (crown) {
      this.takeCrown(p, crown);
    } else if (drop) {
      this.grab(p, drop);
    } else if (totem) {
      this.useTotem(p, totem);
    } else if (field) {
      this.serve(field, p);
    } else if (input.interact && !p.ghost && !p.ride && !stealing && !warping) {
      const mushroom = this.pickableMushroom(p);
      if (mushroom) this.pickMushroom(p, mushroom, dt);
      else this.pick(p, dt);
    } else {
      p.pickTarget = null;
      p.pickProgress = 0;
    }

    this.wearWeapon(p, dt);
    if (p.ride) {
      this.stepRide(p, p.ride, input, dt);
      return;
    }

    // Bought boots wear out: back to plain shoes, which have no stamina.
    if (p.boots !== 'plain' && this.time >= p.bootsUntil) {
      this.log('wornOut', `${p.name}'s ${bootSpec(p.boots)!.name.toLowerCase()} wore out`, 'info', [p.id], p.pos);
      p.boots = 'plain';
      p.bootsUntil = 0;
      p.glide = 0;
    }
    // Movement with stamina-limited sprint. Ghosts drift at walking pace.
    const move = clampLen(input.move, 1);
    const moving = len(move) > 0.05;
    const max = staminaCap(p);
    p.stamina = Math.min(p.stamina, max);
    if (p.exhausted && p.stamina >= Math.min(1, max)) p.exhausted = false;
    p.sneaking = !!input.sneak && !p.ghost;
    const skating = p.boots === 'skates' && !p.ghost;
    p.sprinting = input.sprint && !skating && !p.sneaking && moving && !p.exhausted && p.stamina > 0 && !p.ghost;
    // Quiet boots: sneaking goes at walking speed, for as long as the stamina lasts.
    const quiet = p.boots === 'quiet' && p.sneaking && moving && !p.exhausted && p.stamina > 0 && p.pickTarget === null;
    if (p.sprinting || quiet) {
      p.stamina = Math.max(0, p.stamina - dt * (quiet ? QUIET_COST : 1));
      if (p.stamina === 0) p.exhausted = true;
    } else if (p.ghost) {
      p.stamina = Math.min(max, p.stamina + STAMINA_REGEN * dt);
    } else if (p.boots === 'sprint') {
      // Refills while moving too, but you are slow until it is full (see isWinded).
      p.stamina = Math.min(max, p.stamina + sprintBootRegen(sprintSpeed(p.skills)) * dt);
    } else if (p.boots === 'quiet') {
      if (!p.sneaking) p.stamina = Math.min(max, p.stamina + QUIET_REGEN * dt);
    } else if (!moving) {
      // Plain shoes, runner boots and skates: stamina comes back only while standing still.
      p.stamina = Math.min(max, p.stamina + (p.boots === 'plain' ? PLAIN_REGEN : RUNNER_REGEN) * dt);
    }
    // Picking means crouching: slow walk only. Swinging and drawing slow you too, and a raised shield more.
    const picking = p.pickTarget !== null;
    let speed = picking ? 1.2 : p.sprinting ? sprintSpeed(p.skills) : p.sneaking && !quiet && !p.crown ? WALK_SPEED * SNEAK_SPEED : WALK_SPEED;
    if (this.isWinded(p)) speed = Math.min(speed, WALK_SPEED * WINDED_SPEED);
    if (skating) {
      // Speed builds going straight, and turning (or stopping) loses it.
      if (moving && !picking && !p.sneaking) {
        const dir = heading(move);
        const turn = Math.abs(angleDiff(dir, p.glideDir));
        p.glideDir = dir;
        p.glide = Math.max(0, Math.min(1, p.glide + dt / SKATE_RAMP - turn * SKATE_TURN_LOSS));
      } else {
        p.glide = Math.max(0, p.glide - SKATE_STOP_LOSS * dt);
      }
      if (!picking && !p.sneaking) speed = WALK_SPEED * (SKATE_START + (SKATE_TOP - SKATE_START) * p.glide);
    }
    if (p.action) speed *= p.action.kind === 'block' ? SHIELD_SPEED : 0.5;
    // Walking (or sprinting) backwards, against the way you face, is a little slower.
    if (moving && Math.abs(angleDiff(heading(move), p.facing)) > Math.PI / 2) speed *= BACKWARD_SPEED;
    if (p.crown) speed *= p.sneaking ? CROWN_SNEAK : CROWN_SPEED;
    if (!picking) speed *= this.roadBoost(p);
    if (p.ghost) speed = WALK_SPEED * GHOST_SPEED;
    if (moving && !p.ghost) {
      // Uphill is slower, downhill a little faster.
      const rise = this.world.groundAt(add(p.pos, norm(move))) - this.world.groundAt(p.pos);
      speed *= rise > 0 ? 1 / (1 + rise * 0.9) : Math.min(1.15, 1 - rise * 0.1);
    }
    const desired = scale(move, speed);
    const k = Math.min(1, dt * this.grip(p));
    p.vel = add(p.vel, scale(sub(desired, p.vel), k));
    this.moveBy(p, scale(p.vel, dt));
    if (input.face === undefined && !p.action && len(p.vel) > 0.4) p.facing = heading(p.vel);
    this.updateStealth(p, dt);
  }

  /** How fast a player on foot gets to the speed they want (per second): slow on the wet ground under a storm, unless in sprint boots. */
  grip(p: Player): number {
    return p.ghost || p.boots === 'sprint' || !this.stormOver(p.pos) ? DRY_GRIP : WET_GRIP;
  }

  /** Moves a player, sliding along stream banks instead of walking into the water. */
  private moveBy(p: Player, d: Vec2) {
    const w = this.world;
    const full = add(p.pos, d);
    if (!w.blocked(full)) p.pos = full;
    else if (!w.blocked(v(p.pos.x + d.x, p.pos.z))) p.pos = v(p.pos.x + d.x, p.pos.z);
    else if (!w.blocked(v(p.pos.x, p.pos.z + d.z))) p.pos = v(p.pos.x, p.pos.z + d.z);
  }

  /** The nearest growing flower, however far, if there is one. */
  nearestFlower(at: Vec2): Flower | undefined {
    let best: Flower | undefined;
    for (const f of this.growingFlowers()) if (!best || dist(at, f.pos) < dist(at, best.pos)) best = f;
    return best;
  }

  /**
   * Sixth sense on your friends: costs a little, and finds the players in this game with one of these
   * friend tags. The compass then points to each of them for a while (also when they are out of sight).
   */
  private senseFriends(p: Player, tags: string[]) {
    if (p.senseEnergy < SENSE_COST.friends) return;
    p.senseEnergy -= SENSE_COST.friends;
    const wanted = new Set(tags);
    const ids = this.players.filter((q) => q !== p && q.tag !== null && q.tag !== p.tag && wanted.has(q.tag)).map((q) => q.id);
    p.friendSense = { ids, until: this.time + friendSenseDuration(p.skills) };
  }

  /** Your friends that the friend sense found and that are still in the game. */
  sensedFriends(p: Player): Player[] {
    if (!p.friendSense) return [];
    return p.friendSense.ids.map((id) => this.player(id)).filter((q): q is Player => !!q);
  }

  /** Which totems a finding spell for this kind leads to. */
  private seekMatches(kind: SeekKind, t: Totem) {
    return kind === 'any' ? t.kind !== 'revive' && t.kind !== 'judge' : t.kind === kind;
  }

  /** The totem finding spell: costs Sixth sense, then a compass points to the nearest totem of that kind for a while. */
  private castSeek(p: Player, kind: SeekKind) {
    // A ghost looks for a way back: a revival totem, or a judge totem to take revenge.
    // (An older client may still ask for a devil totem for that.)
    if (p.ghost) kind = (kind === 'judge' || kind === 'devil') && p.revengeOn !== null ? 'judge' : 'revive';
    else if (kind === 'revive' || kind === 'judge') return; // nothing to come back from
    const cost = seekCost(kind);
    if (p.senseEnergy < cost) return;
    p.senseEnergy -= cost;
    p.seek = { kind, totemId: null, until: this.time + seekDuration(p.skills) };
    this.stepSeek(p);
  }

  /** Keep the compass on the nearest totem of its kind (another may have been taken meanwhile); end it on arrival. */
  private stepSeek(p: Player) {
    const s = p.seek;
    if (!s) return;
    const ghostly = s.kind === 'revive' || (s.kind === 'judge' && p.revengeOn !== null);
    if (s.until <= this.time || (p.ghost ? !ghostly : s.kind === 'revive' || s.kind === 'judge')) {
      p.seek = null;
      return;
    }
    const cur = this.seekTarget(p);
    if (cur && cur.readyAt <= this.time) {
      if (within(p.pos, cur.pos, SEEK_ARRIVE)) p.seek = null;
      return;
    }
    let best: Totem | null = null;
    let bestD = Infinity;
    for (const t of this.totems) {
      if (t.readyAt > this.time || !this.seekMatches(s.kind, t)) continue;
      const d = dist(p.pos, t.pos);
      if (d < bestD) {
        best = t;
        bestD = d;
      }
    }
    s.totemId = best ? best.id : null;
  }

  private pick(p: Player, dt: number) {
    let target = p.pickTarget !== null ? this.flower(p.pickTarget) : undefined;
    if (!target || target.state !== 'growing' || dist(p.pos, target.pos) > PICK_RANGE) {
      target = undefined;
      let bestD = Infinity;
      for (const f of this.growingFlowers()) {
        const d = dist(p.pos, f.pos);
        if (d <= PICK_RANGE && d < bestD && this.canSee(p, f)) {
          target = f;
          bestD = d;
        }
      }
      p.pickProgress = 0;
    }
    if (!target) {
      p.pickTarget = null;
      return;
    }
    p.pickTarget = target.id;
    p.pickProgress += dt;
    if (p.pickProgress >= PICK_TIME) this.completePick(p, target);
  }

  // ---- pickpocketing --------------------------------------------------------------

  /** Whether p is in q's blind spot, close enough to reach their pockets. */
  private atPockets(p: Player, q: Player): boolean {
    const rel = sub(p.pos, q.pos);
    const d = len(rel);
    const f = fromHeading(q.facing);
    return d <= STEAL_RANGE && rel.x * f.x + rel.z * f.z < VIEW_COS * d;
  }

  /** Why p cannot steal from q, whose back they are at; null when they can. */
  private stealProblem(p: Player, q: Player): string | null {
    if (p.hideWidth === null) return 'you have to sneak';
    if (this.canSeePlayer(q, p)) return 'they know you are there';
    if (q.robbed) return 'they were stolen from just now';
    return loot(q.coins) > 0 ? null : 'they have nothing to steal';
  }

  /** The player whose pockets p is at, if any (one they can steal from first), and what stops them from stealing. */
  stealMark(p: Player): { victim: Player; problem: string | null } | undefined {
    if (p.ghost || p.ride || p.pickTarget !== null) return undefined;
    // What else E does here goes first.
    if (this.usableTotem(p) || this.servable(p) || this.takeableCrown(p)) return undefined;
    let best: { victim: Player; problem: string | null } | undefined;
    for (const q of this.players) {
      if (q === p || q.ghost || this.aloft(q) || !this.atPockets(p, q)) continue;
      const problem = this.stealProblem(p, q);
      if (!best || (best.problem && !problem) || (!best.problem === !problem && dist(p.pos, q.pos) < dist(p.pos, best.victim.pos)))
        best = { victim: q, problem };
    }
    return best;
  }

  canSteal(p: Player): boolean {
    const m = this.stealMark(p);
    return !!m && !m.problem;
  }

  /** How far along picking a pocket is, 0..1. */
  stealProgress(p: Player): number {
    const s = p.steal;
    return s ? Math.max(0, Math.min(1, (this.time - s.start) / Math.max(0.01, s.end - s.start))) : 0;
  }

  /** E is held: goes on picking a pocket, or starts. False when there is none to pick. */
  private steal(p: Player): boolean {
    const times = this.world.zone.multiplier.competitiveRisky;
    if (this.robbing.has(p.id)) return true;
    // Bots do not steal; they may hold E for something else with someone right in front of them.
    if (p.ghost || p.ride || !p.isHuman) return false;
    if (!p.steal) {
      const m = this.stealMark(p);
      if (!m || m.problem) return false;
      p.steal = { victim: m.victim.id, start: this.time, end: this.time + STEAL_SECONDS };
      return true;
    }
    const q = this.player(p.steal.victim);
    if (!q || q.ghost || !this.atPockets(p, q) || this.stealProblem(p, q)) return false;
    if (this.time < p.steal.end) return true;
    p.steal = null;
    this.robbing.add(p.id);
    const coins = loot(q.coins, times);
    q.coins -= coins;
    p.coins += coins;
    q.robbed = { at: this.time, coins, noticed: false };
    this.log('steal', `${p.name} stole ${coins} coins from ${q.name}`, 'good', [p.id], p.pos);
    return true;
  }

  /** Someone stolen from notices a little later, and can be stolen from again after a while. */
  private stepRobbed(p: Player) {
    const r = p.robbed;
    if (!r) return;
    if (!r.noticed && this.time >= r.at + STEAL_NOTICE_SECONDS) {
      r.noticed = true;
      this.log('robbed', `${p.name} was stolen from! −${r.coins} coins`, 'bad', [p.id], p.pos);
    }
    if (this.time >= r.at + STEAL_COOLDOWN) p.robbed = null;
  }

  // ---- shopping ----------------------------------------------------------------

  private buy(p: Player, id: string) {
    if (!this.canBuy(p, id)) return;
    const cost = this.priceFor(p, id);
    p.coins -= cost;
    p.owned.push(id);
    const c = cosmetic(id);
    if (c) p.outfit = { ...p.outfit, [c.slot]: id };
    const what = c ? withArticle(c) : `the song ${track(id)!.name}`;
    const owner = this.payBuilder(p, cost);
    const share = owner ? ` (+${owner.share} for ${owner.player.name})` : '';
    this.log('buy', `${p.name} bought ${what}${share}`, 'good', owner ? [p.id, owner.player.id] : [p.id], p.pos);
  }

  /**
   * Buys a weapon at a shack that sells it. You carry one thing: it takes the place of what you
   * carry, and it is yours until you die. The sword lent to someone empty-handed for a duel
   * stays in hand until the duel is over.
   */
  private arm(p: Player, id: Weapon) {
    if (!this.canArm(p, id)) return;
    const w = weaponSpec(id)!;
    p.coins -= w.price;
    this.carry(p, id, this.time + WEAPON_LIFE);
    this.sold(p, w.price, weaponWithArticle(id));
  }

  /** Gives p a weapon to carry, in hand at once unless something borrowed is. */
  private carry(p: Player, id: Weapon, wearsOut: number) {
    const inHand = p.item === p.carried || p.item === null || p.item === 'slingshot';
    p.carried = id;
    p.carriedUntil = wearsOut;
    if (!inHand) return;
    p.item = id;
    p.action = null;
    p.combo = null;
  }

  /** Picks a weapon up from the ground. What they carried is left in its place. */
  private grab(p: Player, d: DroppedWeapon) {
    this.grabbing.add(p.id);
    this.dropped.splice(this.dropped.indexOf(d), 1);
    if (p.carried) this.dropWeapon(p, d.pos);
    this.carry(p, d.weapon, d.wearsOut);
    this.log('grab', `${p.name} picked up ${weaponWithArticle(d.weapon)}`, 'info', [p.id], p.pos);
  }

  private dropWeapon(p: Player, pos: Vec2) {
    const until = this.time + DROPPED_SECONDS;
    this.dropped.push({ id: this.nextDropId++, weapon: p.carried!, pos: { ...pos }, until: p.carriedUntil > 0 ? Math.min(until, p.carriedUntil) : until, wearsOut: p.carriedUntil });
  }

  /** What p carries wears out: back to the slingshot. Not in the middle of a swing, a shot or a duel. */
  private wearWeapon(p: Player, dt: number) {
    if (!p.carried || !(p.carriedUntil > 0)) return;
    // Bought in a duel fought with a lent sword: it stays new until it is in hand.
    if (p.duel && p.item !== p.carried) p.carriedUntil += dt;
    if (this.time < p.carriedUntil || p.action || p.duel) return;
    this.log('weaponWorn', `${p.name}'s ${weaponSpec(p.carried)!.name.toLowerCase()} wore out`, 'info', [p.id], p.pos);
    const inHand = p.item === p.carried;
    p.carried = null;
    p.carriedUntil = 0;
    if (!inHand) return;
    p.item = this.armed(p);
    p.combo = null;
  }

  /** Buys boots at a cobbler: a new pair, with a full stamina bar. They last BOOT_LIFE seconds, or until you die. */
  private shoe(p: Player, id: Boot) {
    if (!this.canShoe(p, id)) return;
    const b = bootSpec(id)!;
    p.coins -= b.price;
    if (p.boots !== id) p.glide = 0;
    p.boots = id;
    p.bootsUntil = this.time + BOOT_LIFE;
    p.stamina = staminaCap(p);
    p.exhausted = false;
    this.sold(p, b.price, b.name.toLowerCase());
  }

  /**
   * p bought something at the shack they stand at: its builder gets their share in coins. (Nothing
   * for what they buy themselves: that would give back part of their own price.)
   */
  private sold(p: Player, price: number, what: string) {
    const owner = this.payBuilder(p, price);
    this.log('arm', `${p.name} bought ${what}${owner ? ` (+${owner.share} for ${owner.player.name})` : ''}`, 'info', owner ? [p.id, owner.player.id] : [p.id], p.pos);
  }

  /** Pays the builder of the shack p stands at their share of what p spent there. Returns who got how much, if anyone got anything. */
  private payBuilder(p: Player, price: number): { player: Player; share: number } | undefined {
    const shack = this.shackAt(p);
    const owner = !shack || shack.owner === p.id ? undefined : this.player(shack.owner);
    if (!shack || !owner) return undefined;
    const share = shackEarned(shack.kind, shack.sales + price) - shackEarned(shack.kind, shack.sales);
    shack.sales += price;
    owner.coins += share;
    return share ? { player: owner, share } : undefined;
  }

  // ---- contracts players make for each other (see contracts.ts) ------------------------------

  /** Why p cannot make this contract now, in a few words; null when they can. */
  contractProblem(p: Player, o: ContractOrder): string | null {
    if (!isContractOrder(o)) return 'that is no contract';
    if (p.ghost) return 'ghosts cannot make contracts';
    if (this.contracts.filter((x) => x.by === p.id).length >= CONTRACTS_EACH) return `you have ${CONTRACTS_EACH} contracts out already`;
    if (o.kind === 'protect' && o.shack !== undefined) {
      const s = this.shacks.find((x) => x.id === o.shack);
      if (!s) return 'it is gone';
      if (s.owner !== p.id && !within(s.pos, p.pos, ATTACH_RANGE)) return 'stand next to it';
    } else {
      const q = this.player(o.target!);
      if (!q) return 'they are gone';
      if (o.kind === 'protect') {
        if (q.ghost) return 'they are a ghost';
        if (q !== p && !(within(q.pos, p.pos, ATTACH_RANGE) && this.canSeePlayer(p, q))) return 'stand next to them';
      } else {
        if (q === p) return 'that is you';
        if (p.killedBy !== q.id && (q.ghost || !within(q.pos, p.pos, MARK_RANGE) || !this.canSeePlayer(p, q))) return 'you do not see them';
      }
    }
    const cost = contractCost(o);
    return p.coins < cost ? `it takes ${cost} coins` : null;
  }

  private makeContract(p: Player, order: ContractOrder) {
    if (this.contractProblem(p, order)) return;
    const { kind, shack, target, pay, stake, minutes, limit } = order;
    const s = shack === undefined ? undefined : this.shacks.find((x) => x.id === shack)!;
    const what = !s ? this.player(target!)!.name : `${s.owner < 0 ? 'the old' : `${s.ownerName}'s`} ${shackSpec(s.kind).name.toLowerCase()}`;
    p.coins -= contractCost(order);
    this.contracts.push({
      id: this.nextContractId++,
      kind,
      ...(s ? { shack } : { target }),
      pay,
      stake: kind === 'kill' ? 0 : stake,
      minutes,
      limit,
      by: p.id,
      byName: p.name,
      what,
      until: this.time + minutes * 60,
      takers: [],
      since: [],
      paid: [],
      held: contractCost(order),
    });
    this.log('contract', `${p.name} made a contract: ${kind} ${what}`, 'info', [p.id], p.pos);
  }

  /** Where a contract hangs: on its creator (a kill), or on what it protects. Undefined while the creator is a ghost. */
  contractAt(o: Contract): Vec2 | undefined {
    if (o.shack !== undefined) return this.shacks.find((s) => s.id === o.shack)?.pos;
    const q = this.player(o.kind === 'kill' ? o.by : o.target!);
    return q && !q.ghost ? q.pos : undefined;
  }

  /** Whether p sees that a contract is there for the taking. Not what a sneaking player holds. */
  openContract(p: Player, o: Contract): SeenContract | undefined {
    if (p.ghost || o.by === p.id || o.takers.includes(p.id) || contractFull(o)) return undefined;
    const holder = o.shack !== undefined ? undefined : this.player(o.kind === 'kill' ? o.by : o.target!);
    const at = this.contractAt(o);
    return at && !(holder && !this.canSeePlayer(p, holder)) ? { contract: o, at } : undefined;
  }

  /** The contracts p is close enough to take, or to be told why not. */
  contractsNear(p: Player): Contract[] {
    if (!this.contracts.length) return [];
    return this.contracts.filter((o) => {
      const s = this.openContract(p, o);
      return !!s && within(s.at, p.pos, CONTRACT_RANGE);
    });
  }

  /** Why p cannot take this contract, in a few words; null when they can. */
  takeProblem(p: Player, o: Contract): string | null {
    const s = this.openContract(p, o);
    if (!s || !within(s.at, p.pos, CONTRACT_RANGE)) return 'it is not here';
    if (o.target === p.id) return 'it is about you';
    return p.coins < o.stake ? `you need ${o.stake} coins to set aside` : null;
  }

  private takeContract(p: Player, id: number) {
    const o = this.contracts.find((x) => x.id === id);
    if (!o || this.takeProblem(p, o)) return;
    p.coins -= o.stake;
    o.takers.push(p.id);
    o.since.push(this.time);
    o.paid.push(0);
    this.log('contractTaken', `${p.name} took ${o.byName}'s contract: ${o.kind} ${o.what}`, 'info', [p.id, o.by], p.pos);
  }

  /** The players p is on a kill contract for. */
  marksOf(p: Player): Player[] {
    if (!this.contracts.length) return [];
    return this.contracts.filter((o) => o.kind === 'kill' && o.takers.includes(p.id)).map((o) => this.player(o.target!)).filter((q): q is Player => !!q);
  }

  /**
   * Whether q is a danger to what a contract protects: they are close to it, and would be paid for bringing it down, or
   * have just been hitting it.
   */
  endangers(q: Player, o: Contract): boolean {
    if (q.ghost || q.id === o.by || o.takers.includes(q.id)) return false;
    if (o.attacker?.id === q.id && o.attacker.until > this.time) return true;
    const at = this.contractAt(o);
    if (!at || !within(q.pos, at, PROTECT_RADIUS)) return false;
    if (o.shack !== undefined) return q.quest?.kind === 'devil' && this.shacks.find((s) => s.id === o.shack)?.owner !== q.id;
    const target = this.player(o.target!);
    return !!target && target !== q && this.killRewards(q, target);
  }

  /** Coins of p's that are set aside for contracts: theirs again if nothing has to be paid. */
  setAside(p: Player): number {
    let sum = 0;
    for (const o of this.contracts) {
      if (o.by === p.id) sum += o.held;
      if (o.takers.includes(p.id)) sum += o.stake;
    }
    return sum;
  }

  /** Pays the i-th protector what is due by now. */
  private payProtector(o: Contract, i: number) {
    const p = this.player(o.takers[i]);
    const due = Math.min(o.held, contractEarned(o, i, this.time) - o.paid[i]);
    if (!p || due <= 0) return;
    o.paid[i] += due;
    o.held -= due;
    p.coins += due;
  }

  /** Takes a contract down: the creator gets back what was not paid, and the protectors their stakes (or the creator does). */
  private closeContract(o: Contract, stakeTo: 'taker' | 'creator' = 'taker') {
    if (o.kind === 'protect') o.takers.forEach((_, i) => this.payProtector(o, i));
    this.contracts.splice(this.contracts.indexOf(o), 1);
    const creator = this.player(o.by);
    if (creator) creator.coins += o.held;
    for (const id of o.takers) {
      const to = stakeTo === 'creator' ? creator : this.player(id);
      if (to) to.coins += o.stake;
    }
  }

  /** What these contracts protect was destroyed: each protector pays. Not when the creator did it: that would be a trick. */
  private failProtection(which: (o: Contract) => boolean, by: Player | undefined, at: Vec2) {
    for (const o of this.contracts.filter(which)) {
      const lost = by?.id !== o.by;
      this.closeContract(o, lost ? 'creator' : 'taker');
      for (const id of o.takers) {
        const text = lost ? `${this.player(id)?.name} failed to protect ${o.what}: ${o.stake} coins to ${o.byName}` : `The contract to protect ${o.what} is off`;
        this.log(lost ? 'contractLost' : 'contractOver', text, 'bad', [id, o.by], at);
      }
    }
  }

  /** Someone killed q: pays the rewards on q's head that they took a contract for. */
  private payMarks(by: Player, q: Player) {
    for (const o of this.contracts.filter((x) => x.kind === 'kill' && x.target === q.id && x.takers.includes(by.id))) {
      this.contracts.splice(this.contracts.indexOf(o), 1);
      by.coins += o.pay;
      this.log('contractDone', `${by.name} killed ${q.name} for ${o.byName}: +${o.pay}`, 'good', [by.id, o.by, ...o.takers.filter((id) => id !== by.id)], q.pos);
    }
  }

  private stepContracts() {
    for (const o of [...this.contracts]) {
      const gone = o.shack !== undefined ? !this.shacks.some((s) => s.id === o.shack) : !this.player(o.target!);
      if (this.time < o.until && !gone) {
        if (o.kind === 'protect')
          o.takers.forEach((_, i) => {
            if (contractEarned(o, i, this.time) - o.paid[i] >= (o.pay * PROTECT_PAY_EVERY) / 60) this.payProtector(o, i);
          });
        continue;
      }
      this.closeContract(o);
      if (gone || o.kind === 'kill' || !o.takers.length) this.log('contractOver', `${o.byName}'s contract is over: ${o.kind} ${o.what}`, 'info', [o.by, ...o.takers]);
      else o.takers.forEach((id, i) => this.log('contractDone', `${this.player(id)?.name} protected ${o.what} for ${o.byName}: +${o.paid[i]}`, 'good', [id, o.by]));
    }
  }

  /** p leaves the game: their contracts go, and those about them; what they protected is up for someone else again. */
  private leaveContracts(p: Player) {
    for (const o of [...this.contracts]) {
      if (o.by === p.id || o.target === p.id) this.closeContract(o);
      else if (o.takers.includes(p.id)) {
        const i = o.takers.indexOf(p.id);
        if (o.kind === 'protect') this.payProtector(o, i);
        p.coins += o.stake;
        // Whoever takes their place is paid from when they do. What is still set aside is enough for that.
        for (const list of [o.takers, o.since, o.paid]) list.splice(i, 1);
      }
    }
  }

  // ---- shacks ------------------------------------------------------------------

  /** Builds a shack in front of p, if they can pay for it and the ground there is clear. */
  private build(p: Player, order: BuildOrder, facing = p.facing) {
    const monument = order.kind === 'monument' ? cleanDesign(order.monument) : undefined;
    if (order.kind === 'monument' && !monument) return;
    // The teleporter to link it to may just have come down, or been linked to another.
    const gate = order.kind === 'teleporter' && order.gate !== undefined ? this.freeGates(p).find((s) => s.id === order.gate) : undefined;
    if (order.gate !== undefined && !gate) return;
    const wanted = isWaypoint(order.kind) ? [...new Set(order.links)] : [];
    const at = this.buildSpot(p, facing, monument);
    const roads = wanted.length ? this.roadOptions(at, order.turn).filter((r) => wanted.includes(r.to.id)) : [];
    // (A waypoint it was to have a road to may just have come down.)
    if (roads.length < wanted.length || this.buildProblem(p, facing, order.kind, roads, monument)) return;
    const cost = shackCost({ kind: order.kind, monument }) + roads.reduce((sum, r) => sum + r.cost, 0);
    p.coins -= cost;
    const s = this.placeShack(order.kind, at, order.turn, p, roads.map((r) => r.to.id), monument);
    if (gate) s.gate = gate.id;
    const what = !roads.length ? '' : roads.length === 1 ? ' and a road' : ` and ${roads.length} roads`;
    this.log('build', `${p.name} built ${shackSpec(s.kind).article}${what} (−${cost})`, 'good', [p.id], s.pos);
  }

  /**
   * Of each of the zone's neutral kinds of shack that no player has standing, there is one neutral one, so it can always be found
   * somewhere. It goes once a player builds one, and a new one appears when the last of those is gone.
   */
  private keepNeutralShacks() {
    for (const kind of this.world.zone.neutralShacks) {
      const all = this.shacks.filter((s) => s.kind === kind);
      if (all.some((s) => s.owner >= 0)) {
        for (const s of all) if (s.owner < 0) this.shacks.splice(this.shacks.indexOf(s), 1);
      } else if (!all.length) {
        // As far from the other shacks as a few tries allow, and not on top of anyone.
        const spots = Array.from({ length: 8 }, () => this.findTotemSpot(undefined, this.shackRng));
        const gap = (c: Vec2) => (this.players.some((p) => dist(p.pos, c) < 6) || this.roads.on(c, 1) ? 0 : Math.min(Infinity, ...this.shacks.map((s) => dist(s.pos, c))));
        this.placeShack(kind, spots.reduce((a, b) => (gap(b) > gap(a) ? b : a)), this.shackRng.range(0, Math.PI * 2));
      }
    }
  }

  /** Puts a new shack on the map, whatever stands there. A waypoint gets roads to the ones with these ids. */
  placeShack(kind: ShackKind, pos: Vec2, turn: number, owner?: Player, links: number[] = [], design?: MonumentDesign): Shack {
    const monument = design && { ...design, outfit: { ...owner?.outfit }, donated: 0 };
    if (isWaypoint(kind)) ({ pos, turn } = waypointAt(pos, turn));
    const s: Shack = { id: this.nextShackId++, kind, pos: wrap(pos), turn, hp: shackHp({ kind, monument }), owner: owner?.id ?? -1, ownerName: owner?.name ?? 'Someone', sales: 0, ...(links.length ? { links } : {}), ...(monument ? { monument } : {}) };
    this.shacks.push(s);
    return s;
  }

  /** Why p cannot donate to this monument, in a few words; null when they can. */
  donateProblem(p: Player, s: Shack, amount = 1): string | null {
    if (s.owner === p.id) return 'it is your own';
    if (!this.player(s.owner)) return `${s.ownerName} has left the game`;
    return p.coins < amount ? 'you do not have the coins' : null;
  }

  /** Coins in a monument's donation box: they go to its builder at once, wherever they are. */
  private donate(p: Player, d: Donation) {
    const s = this.monumentAt(p);
    if (!isDonation(d) || !s?.monument || s.id !== d.to || this.donateProblem(p, s, d.amount)) return;
    p.coins -= d.amount;
    this.player(s.owner)!.coins += d.amount;
    s.monument.donated += d.amount;
    this.log('donate', `${p.name} donated ${d.amount} coins to ${s.ownerName}'s monument`, 'good', [p.id, s.owner], s.pos);
  }

  /**
   * A blow or an arrow hits a shack. At the last one it comes down, which pays a devil. Your own you cannot harm.
   * Lightning (no one, no weapon) burns it down at once: storms keep the number of shacks in check. A lightning rod,
   * and what it guards, lightning cannot harm. A monument does not burn: to it a bolt is one more hit.
   */
  private hitShack(s: Shack, by: Player | undefined, weapon?: Weapon) {
    if (by && by.id === s.owner) return;
    if (!by && !weapon && this.rodFor(s)) return;
    s.hp = by || weapon || s.monument ? s.hp - 1 : 0;
    const what = shackSpec(s.kind).name.toLowerCase();
    const name = s.owner < 0 ? `an old ${what}` : `${s.ownerName}'s ${what}`;
    // No one and no weapon: lightning.
    const who = by?.name ?? (weapon ? 'Someone' : 'Lightning');
    const involves = by ? [by.id, s.owner] : [s.owner];
    if (by) for (const o of this.contracts) if (o.shack === s.id) o.attacker = { id: by.id, until: this.time + ATTACKER_SECONDS };
    if (s.hp > 0) {
      this.log('shackHit', `${who} damaged ${name}`, 'bad', involves, s.pos, undefined, weapon);
      return;
    }
    this.shacks.splice(this.shacks.indexOf(s), 1);
    let bonus = '';
    if (by?.quest?.kind === 'devil') {
      const pay = s.kind === 'waypoint' ? COINS_PER_WAYPOINT : this.pay.shack;
      this.award(by, pay);
      bonus = ` (+${pay})`;
    }
    this.log('shackDown', `${who} ${by || weapon || s.monument ? 'brought' : 'burned'} down ${name}${bonus}`, 'bad', involves, s.pos, undefined, weapon);
    this.failProtection((o) => o.shack === s.id, by, s.pos);
  }

  /** Puts on an item you own, or takes it off if you already wear it. */
  private wear(p: Player, id: string) {
    const c = cosmetic(id);
    if (!c || !p.owned.includes(id) || !this.shopAt(p)) return;
    const slot: Slot = c.slot;
    const outfit = { ...p.outfit };
    if (outfit[slot] === id) delete outfit[slot];
    else outfit[slot] = id;
    p.outfit = outfit;
  }

  private completePick(p: Player, f: Flower) {
    p.pickTarget = null;
    p.pickProgress = 0;
    f.by = p.id;
    f.state = 'picked';
    f.endedAt = this.time;
    p.stats.picked++;
    this.award(p, this.pay.flower);
    this.log('pick', `${p.name} picked a flower (+${this.pay.flower})`, 'good', [p.id], f.pos);
  }

  private trample() {
    for (const p of this.players) {
      if (p.ghost || this.aloft(p) || !this.isRushing(p) || len(p.vel) < WALK_SPEED + 0.3) continue;
      for (const f of this.flowers) {
        if (f.state !== 'growing' || f.hidden) continue;
        if (!within(p.pos, f.pos, TRAMPLE_RADIUS)) continue;
        f.state = 'trampled';
        f.by = p.id;
        f.endedAt = this.time;
        p.stats.trampled++;
        this.log('trample', `${p.name} trampled a flower`, 'bad', [p.id], f.pos);
      }
    }
  }

  private resolveCollisions() {
    const markers: Obstacle[] = this.fields.map((h) => ({ pos: h.arena.center, radius: 0.6 }));
    const totems = this.totems.filter((t) => t.readyAt <= this.time);
    const solidFor = (all: boolean) => totems.filter((t) => all || !ghostOnly(t.kind)).map((t) => ({ pos: t.pos, radius: 0.55 }));
    // Revival and judge totems are not there for the living: they walk through them, as they cannot see them.
    const forGhosts = solidFor(true);
    const forLiving = solidFor(false);
    // A shack is solid for the living; ghosts float through it.
    const shacks = this.shacks.map(shackBody);
    const pushOut = (p: Player, solids: Obstacle[]) => {
      for (const o of solids) {
        const min = o.radius + PLAYER_RADIUS;
        if (!within(p.pos, o.pos, min)) continue;
        const d = dist(p.pos, o.pos);
        if (d >= min || d < 1e-6) continue;
        const out = add(o.pos, scale(sub(p.pos, o.pos), min / d));
        if (!this.world.blocked(out)) p.pos = out;
      }
    };
    for (const p of this.players) {
      if (this.aloft(p)) continue;
      pushOut(p, this.world.obstaclesNear(p.pos, PLAYER_RADIUS));
      pushOut(p, markers);
      pushOut(p, p.ghost ? forGhosts : forLiving);
      if (!p.ghost) pushOut(p, shacks);
    }
    // Ghosts pass through the living.
    const solid = this.players.filter((p) => !p.ghost && !this.aloft(p));
    for (let i = 0; i < solid.length; i++) {
      for (let j = i + 1; j < solid.length; j++) {
        const a = solid[i];
        const b = solid[j];
        const min = PLAYER_RADIUS * 2;
        if (!within(a.pos, b.pos, min) || this.shareRide(a, b)) continue;
        const d = dist(a.pos, b.pos);
        if (d >= min) continue;
        const n = d > 1e-6 ? scale(sub(b.pos, a.pos), 1 / d) : v(1, 0);
        const push = (min - d) / 2;
        const na = sub(a.pos, scale(n, push));
        const nb = add(b.pos, scale(n, push));
        if (!this.world.blocked(na)) a.pos = na;
        if (!this.world.blocked(nb)) b.pos = nb;
      }
    }
  }

  // ---- totems and quests ----------------------------------------------------

  private useTotem(p: Player, t: Totem) {
    p.seek = null;
    if (p.ghost) {
      const killer = t.kind === 'judge' ? this.player(p.revengeOn ?? -1) : undefined;
      this.revive(p, t);
      if (killer) {
        // Revenge: back to life, with a quest on the killer and a first glimpse of where they are.
        p.quest = { kind: 'revenge', until: this.time + REVENGE_SECONDS, count: 0, foe: killer.id, compassUntil: this.time + REVENGE_COMPASS_SECONDS };
        const gift = this.giveRevengeWeapon(p);
        this.log('revenge', `${p.name} swore revenge on ${killer.name} at a judge totem${gift}`, 'bad', [p.id, killer.id], t.pos);
        // No charges: the judge stays where it is, for the next ghost.
      } else {
        this.log('revive', `${p.name} came back to life at a revival totem`, 'info', [p.id], t.pos);
        // (A totem from an older host may have no charges: it has one.)
        t.charges = (t.charges ?? 1) - 1;
        if (t.charges <= 0) this.relocateTotem(t, REVIVE_TOTEM_RESPAWN);
      }
      return;
    }
    if (t.kind === 'survival') {
      this.startGathering(p, t);
      return;
    }
    const kind: QuestKind = t.kind === 'angel' ? 'angel' : 'devil';
    p.quest = { kind, until: this.time + (kind === 'devil' ? DEVIL_QUEST_SECONDS : ANGEL_QUEST_SECONDS), count: 0 };
    p.pickTarget = null;
    p.pickProgress = 0;
    const text =
      kind === 'devil'
        ? `${p.name} took the devil's quest: every kill pays`
        : `${p.name} took the angel's quest: every devil killed or disarmed pays`;
    this.log('quest', text, kind === 'devil' ? 'bad' : 'good', [p.id], t.pos);
    this.relocateTotem(t, QUEST_TOTEM_RESPAWN);
  }

  /**
   * Someone empty-handed who swears revenge at a judge totem is given a weapon to kill with: any but the shield,
   * at random. (Devil and angel totems give nothing: bring your own.) Returns the log's tail.
   */
  private giveRevengeWeapon(p: Player): string {
    if (p.carried !== null) return '';
    const id: Weapon = this.rng.pick(WEAPONS.filter((w) => w.id !== 'shield')).id;
    p.carried = id;
    p.carriedUntil = this.time + WEAPON_LIFE;
    p.item = id;
    p.action = null;
    p.combo = null;
    return `, and was given ${weaponWithArticle(id)}`;
  }

  /** A ghost comes back to life next to a totem with only the slingshot: a weapon must be bought again. Its chance of revenge is over. */
  private revive(p: Player, t: Totem) {
    p.ghost = false;
    p.revengeOn = null;
    p.carried = null;
    p.item = 'slingshot';
    p.stunnedUntil = 0;
    p.action = null;
    p.combo = null;
    p.readyAt = this.time + 0.3;
    p.pos = wrap(add(t.pos, scale(fromHeading(p.facing), -1.2)));
    if (this.world.blocked(p.pos)) p.pos = this.world.findLand(this.rng, t.pos, 1, 2.5);
    p.safeUntil = this.time + REVIVE_SAFE_SECONDS;
    p.stamina = staminaMax(p.skills);
    p.exhausted = false;
  }

  /** Ends p's quest; `why` goes before the tally in the log of a devil's or angel's quest. */
  private endQuest(p: Player, why = '') {
    const q = p.quest!;
    if (q.kind === 'survival') this.stepSurvival(p); // the last payment falls due at the very end
    p.quest = null;
    if (q.kind === 'survival') {
      this.log('questEnd', `${p.name} survived! ${SURVIVAL_SECONDS / 60} minutes, +${q.count} in all`, 'good', [p.id]);
      return;
    }
    if (q.kind === 'revenge') {
      const foe = q.foe !== undefined ? this.player(q.foe) : undefined;
      this.log('questEnd', `${p.name}'s revenge${foe ? ` on ${foe.name}` : ''} is over: ${foe ? "time's up" : 'they left'}`, 'info', [p.id]);
      return;
    }
    const what = q.kind === 'devil' ? `${q.count} kill${q.count === 1 ? '' : 's'}` : `${q.count} devil${q.count === 1 ? '' : 's'} killed`;
    this.log('questEnd', `${p.name}'s ${q.kind} quest is over: ${why}${what}`, 'info', [p.id]);
  }

  private relocateTotem(t: Totem, after: number) {
    if (t.kind === 'revive') {
      // Keep revival totems spread out, so a ghost anywhere has one within reach:
      // of a few candidate spots, take the one furthest from the other revival totems.
      let best = t.pos;
      let bestGap = -1;
      for (let i = 0; i < 12; i++) {
        const c = this.findTotemSpot();
        const gap = Math.min(...this.totems.filter((o) => o !== t && o.kind === 'revive').map((o) => dist(o.pos, c)), Infinity);
        if (gap > bestGap) {
          bestGap = gap;
          best = c;
        }
      }
      t.pos = best;
      const count = this.totems.filter((o) => o.kind === 'revive').length;
      t.charges = reviveCharges(this.ghostAverage, count, this.reviveChargeFactor);
    } else {
      t.pos = this.findTotemSpot();
      t.charges = 1;
    }
    t.readyAt = this.time + after;
  }

  /** Somewhere on dry, open land, away from game areas and other totems. */
  findTotemSpot(near?: Vec2, rng: Rng = this.rng): Vec2 {
    const w = this.world;
    const lim = w.halfSize;
    for (let attempt = 0; attempt < 600; attempt++) {
      const relax = attempt > 400;
      const c = near
        ? wrap(add(near, scale(fromHeading(rng.range(0, Math.PI * 2)), rng.range(20, 60))))
        : v(rng.range(-lim, lim), rng.range(-lim, lim));
      if (w.blocked(c) || w.streamDistAt(c) < 4 || w.obstaclesNear(c, 2).length > 0) continue;
      if (this.fields.some((h) => dist(c, h.arena.center) < h.arena.radius + 6)) continue;
      if (this.crowns.some((h) => dist(c, h.known.pos) < CROWN_ROOM + 6)) continue;
      if (this.ranges.some((r) => dist(c, r.arena.center) < r.arena.radius * 0.6)) continue;
      if (!relax && this.totems.some((t) => dist(c, t.pos) < 25)) continue;
      if (!relax && this.shacks.some((s) => dist(c, s.pos) < 12)) continue;
      return c;
    }
    return w.findLand(this.rng, w.spawnPoint, 6, 20);
  }

  // ---- bikes -----------------------------------------------------------------

  bike(id: number): Bike | undefined {
    return this.bikes.find((b) => b.id === id);
  }

  /** Who has a seat on a bike, also while they are still getting on. */
  rider(b: Bike, seat: Seat): Player | undefined {
    return this.players.find((p) => p.ride?.vehicle === b.id && p.ride.seat === seat);
  }

  /** Whether two players are on the same bike or zeppelin: they do not bump into or hit each other. */
  shareRide(p: Player, q: Player): boolean {
    return !!p.ride && p.ride.vehicle === q.ride?.vehicle;
  }

  /** Whether a player's hands are free to attack: not while driving a bike or steering a zeppelin, nor while getting on or off one. */
  handsFree(p: Player): boolean {
    return !p.ride || (p.ride.seat === 'passenger' && p.ride.phase === 'riding');
  }

  canBuyVehicle(p: Player, kind: VehicleKind): boolean {
    return this.shackAt(p)?.kind === 'vehicles' && p.coins >= VEHICLE_PRICE[kind];
  }

  /** The nearest bike a player can get on now, and the seat they would get: the driver's if it is free. */
  boardable(p: Player): { bike: Bike; seat: Seat } | undefined {
    if (p.ghost || p.ride || p.jumpY > 0) return undefined;
    let best: { bike: Bike; seat: Seat } | undefined;
    let bestD = BIKE_REACH;
    for (const bike of this.bikes) {
      const d = dist(p.pos, bike.pos);
      if (d > bestD || bike.speed > BIKE_BOARD_SPEED) continue;
      const seat = !this.rider(bike, 'driver') ? 'driver' : !this.rider(bike, 'passenger') ? 'passenger' : null;
      if (!seat) continue;
      best = { bike, seat };
      bestD = d;
    }
    return best;
  }

  /** Buys a bike or a zeppelin at a vehicle shop. It is right by the buyer (a zeppelin overhead), for whoever gets on it first. */
  private buyVehicle(p: Player, kind: VehicleKind) {
    if (!this.canBuyVehicle(p, kind)) return;
    p.coins -= VEHICLE_PRICE[kind];
    if (kind === 'bike') this.addBike(this.freeSpotBy(p.pos, 1.3, p.facing), p.facing, p.id);
    else this.addZeppelin(p.pos, p.facing, p);
    this.sold(p, VEHICLE_PRICE[kind], `a ${kind}`);
  }

  addBike(pos: Vec2, facing: number, owner: number): Bike {
    const b: Bike = { id: this.nextVehicleId++, owner, pos: { ...pos }, heading: facing, speed: 0, until: this.time + BIKE_SECONDS };
    this.bikes.push(b);
    return b;
  }

  /** Open ground this far from a spot, trying to the left of a heading first; the spot itself if there is none. */
  private freeSpotBy(pos: Vec2, r: number, facing: number): Vec2 {
    const solid = [...this.shacks.map((s) => ({ pos: shackBody(s).pos, r: 1.4 + extraRoom(s) })), ...this.totems.map((t) => ({ pos: t.pos, r: 1.4 }))];
    for (const turn of [0.5, -0.5, 0.75, -0.75, 0.25, -0.25, 1, 0]) {
      const c = wrap(add(pos, scale(fromHeading(facing + turn * Math.PI), r)));
      if (this.world.blocked(c) || this.world.obstaclesNear(c, PLAYER_RADIUS).length > 0) continue;
      if (solid.some((o) => dist(o.pos, c) < o.r) || this.bikes.some((b) => b.speed === 0 && dist(b.pos, c) < 0.7)) continue;
      return c;
    }
    return { ...pos };
  }

  /** Starts getting on the bike at hand (or else up a zeppelin's ladder), or off the one you are on. While still getting on, it calls that off. */
  private mount(p: Player) {
    const t = this.time;
    if (p.ride) {
      const z = this.zeppelin(p.ride.vehicle);
      if (p.ride.phase === 'on') p.ride = null;
      else if (p.ride.phase === 'riding' && (!z || this.canLeave(z))) {
        p.ride = { ...p.ride, phase: 'off', start: t, end: t + (z ? ZEPPELIN_LADDER_SECONDS : BIKE_OFF_SECONDS) };
        p.action = null;
      }
      return;
    }
    const at = this.boardable(p);
    const up = at ? undefined : this.boardableZeppelin(p);
    if (at) p.ride = { vehicle: at.bike.id, seat: at.seat, phase: 'on', start: t, end: t + BIKE_ON_SECONDS };
    else if (up) p.ride = { vehicle: up.zeppelin.id, seat: up.seat, place: up.place, phase: 'on', start: t, end: t + ZEPPELIN_LADDER_SECONDS };
    else return;
    p.action = null;
    p.combo = null;
    p.ritual = null;
    p.pickTarget = null;
    p.pickProgress = 0;
    p.sprinting = false;
    p.glide = 0;
  }

  /** A player on a bike or zeppelin, or getting on or off: the driver steers, the passenger is carried along (see stepBikes, stepZeppelins). */
  private stepRide(p: Player, r: Ride, input: PlayerInput, dt: number) {
    const bike = this.bike(r.vehicle);
    p.sprinting = false;
    p.sneaking = false;
    const move = clampLen(input.move, 1);
    const pedalling = r.seat === 'driver' && r.phase === 'riding' && len(move) > 0.05;
    // Sitting still is a rest: stamina comes back as when standing still, but not while pedalling.
    const regen = p.boots === 'sprint' ? sprintBootRegen(sprintSpeed(p.skills)) : pedalling ? 0 : p.boots === 'plain' ? PLAIN_REGEN : RUNNER_REGEN;
    p.stamina = Math.min(staminaCap(p), p.stamina + regen * dt);
    const z = this.zeppelin(r.vehicle);
    if (z) this.stepAboard(p, r, z, move, dt);
    else if (!bike) p.ride = null;
    else if (r.phase === 'on') this.getOn(p, r, bike, dt);
    else {
      if (r.seat === 'driver') this.drive(p, bike, pedalling ? move : null, r.phase === 'off', dt);
      if (r.phase === 'off' && this.time >= r.end) {
        p.ride = null;
        p.vel = v(0, 0);
        p.pos = this.freeSpotBy(bike.pos, 0.9, bike.heading);
      }
    }
    this.updateStealth(p, dt);
  }

  private getOn(p: Player, r: Ride, bike: Bike, dt: number) {
    const seat = r.seat === 'driver' ? bike.pos : this.backSeat(bike);
    p.vel = v(0, 0);
    // It rode off, or was pushed away.
    if (bike.speed > BIKE_BOARD_SPEED || dist(p.pos, seat) > BIKE_REACH + BIKE_SEAT_GAP + 0.5) {
      p.ride = null;
      return;
    }
    const left = r.end - this.time;
    if (left > 0) {
      p.pos = wrap(add(p.pos, scale(sub(seat, p.pos), Math.min(1, dt / left))));
      return;
    }
    p.pos = { ...seat };
    p.ride = { ...r, phase: 'riding' };
    const owner = bike.owner !== p.id ? this.player(bike.owner) : undefined;
    const whose = owner ? `${owner.name}'s bike` : 'a bike';
    this.log('bike', r.seat === 'driver' ? `${p.name} rides off on ${whose}` : `${p.name} got on the back of ${whose}`, 'info', [p.id], p.pos);
  }

  /** Steers and speeds up toward where the driver wants to go; a bike turns in a curve, and not on the spot at speed. */
  private drive(p: Player, b: Bike, move: Vec2 | null, stopping: boolean, dt: number) {
    let target = 0;
    let slow = stopping ? BIKE_BRAKE : BIKE_COAST;
    if (move) {
      const off = angleDiff(heading(move), b.heading);
      b.heading = angleDiff(b.heading + Math.max(-BIKE_TURN * dt, Math.min(BIKE_TURN * dt, off)), 0);
      const back = Math.abs(off) > BIKE_REVERSE_ANGLE;
      // Slower through a sharp turn; steering right back brakes before turning around.
      target = back ? BIKE_BOARD_SPEED : BIKE_TOP * this.roadBoost(p) * len(move) * Math.max(0.35, Math.cos(off));
      slow = BIKE_BRAKE;
    }
    b.speed = b.speed < target ? Math.min(target, b.speed + BIKE_ACCEL * dt) : Math.max(target, b.speed - slow * dt);
    const dir = fromHeading(b.heading);
    const rise = this.world.groundAt(add(p.pos, dir)) - this.world.groundAt(p.pos);
    const slope = rise > 0 ? 1 / (1 + rise * 0.9) : Math.min(1.15, 1 - rise * 0.1);
    p.facing = b.heading;
    p.vel = scale(dir, b.speed * slope);
    this.moveBy(p, scale(p.vel, dt));
  }

  /** Where the passenger of a bike sits. */
  private backSeat(b: Bike): Vec2 {
    return wrap(add(b.pos, scale(fromHeading(b.heading), -BIKE_SEAT_GAP)));
  }

  /** After everyone moved: bikes go where their driver went and take the passenger along, and old ones fall apart. */
  private stepBikes(dt: number) {
    for (let i = this.bikes.length - 1; i >= 0; i--) {
      const b = this.bikes[i];
      const driver = this.rider(b, 'driver');
      const passenger = this.rider(b, 'passenger');
      if (this.time >= b.until) {
        for (const p of [driver, passenger]) {
          if (!p) continue;
          p.ride = null;
          p.action = null;
        }
        this.bikes.splice(i, 1);
        this.log('bikeEnd', 'A bike fell apart', 'info', [driver, passenger].flatMap((p) => (p ? [p.id] : [])), b.pos);
        continue;
      }
      if (driver && driver.ride!.phase !== 'on') {
        // Riding into something takes the speed out.
        b.speed = Math.min(b.speed, (dist(b.pos, driver.pos) / dt) * 1.5 + BIKE_ACCEL * dt);
        b.pos = wrap(driver.pos);
      } else b.speed = 0;
      if (passenger && passenger.ride!.phase !== 'on') {
        passenger.pos = this.backSeat(b);
        passenger.vel = scale(fromHeading(b.heading), b.speed);
      }
    }
  }

  // ---- zeppelins ---------------------------------------------------------------

  zeppelin(id: number): Zeppelin | undefined {
    return this.zeppelins.find((z) => z.id === id);
  }

  /** The zeppelin a player is up in, also while they climb down. (Climbing up, they still count as on the ground.) */
  aloft(p: Player): Zeppelin | undefined {
    return p.ride && p.ride.phase !== 'on' && this.zeppelins.length ? this.zeppelin(p.ride.vehicle) : undefined;
  }

  /** Height of what a player stands on: the ground, or the deck of a zeppelin. */
  footing(p: Player): number {
    return this.aloft(p)?.y ?? this.world.groundAt(p.pos);
  }

  /** Everyone with a place aboard, the pilot too, also while they are still climbing up. */
  crew(z: Zeppelin): Player[] {
    return this.players.filter((p) => p.ride?.vehicle === z.id);
  }

  /** The nearest zeppelin whose ladder a player can climb now, and the place they would get: the pilot's if there is none. */
  boardableZeppelin(p: Player): { zeppelin: Zeppelin; seat: Seat; place: number } | undefined {
    // A survivor would be out of reach of nearly everyone up there, and be paid for it.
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
  canLeave(z: Zeppelin): boolean {
    return !this.world.blocked(z.pos);
  }

  addZeppelin(pos: Vec2, facing: number, owner: Player): Zeppelin {
    const z: Zeppelin = {
      id: this.nextVehicleId++, owner: owner.id, ownerName: owner.name, color: owner.color, pos: { ...pos }, y: this.world.groundAt(pos) + ZEPPELIN_HEIGHT,
      heading: facing, speed: 0, hp: ZEPPELIN_HP, until: this.time + ZEPPELIN_SECONDS,
    };
    this.zeppelins.push(z);
    return z;
  }

  /** The open ground closest to a spot (which may be water, or in a tree), to come down on. */
  private landing(pos: Vec2): Vec2 {
    for (let r = 0; r < 40; r += 0.7)
      for (let i = 0; i < (r ? 12 : 1); i++) {
        const c = wrap(add(pos, scale(fromHeading((i / 12) * Math.PI * 2), r)));
        if (!this.world.blocked(c) && !this.world.obstaclesNear(c, PLAYER_RADIUS).length && !this.shacks.some((s) => dist(s.pos, c) < SHACK_RADIUS + extraRoom(s) + PLAYER_RADIUS)) return c;
      }
    return { ...pos };
  }

  /** Someone aboard, or on the ladder. Where they are is up to stepZeppelins once they are up. */
  private stepAboard(p: Player, r: Ride, z: Zeppelin, move: Vec2, dt: number) {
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
  private comeDown(p: Player, z: Zeppelin) {
    p.ride = null;
    p.action = null;
    p.vel = v(0, 0);
    p.pos = this.landing(z.pos);
  }

  /** Turns and speeds up toward where the pilot wants to go, slowly. (stepZeppelins slows it down when nobody does this.) */
  private steerZeppelin(p: Player, z: Zeppelin, move: Vec2, dt: number) {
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
  private stepZeppelins(dt: number) {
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
  private shotHitsZeppelin(a: Arrow): boolean {
    if (!this.zeppelins.length) return false;
    const by = this.player(a.owner);
    const z = this.zeppelins.find((x) => insideZeppelin(x, a.pos, a.y) && by?.ride?.vehicle !== x.id);
    if (!z) return false;
    if (!a.stone) this.hitZeppelin(z, 1, by, a.y, a.weapon ?? 'bow');
    return true;
  }

  /** Harms a zeppelin; with no one and no weapon it is lightning. At the last hit it comes down. */
  private hitZeppelin(z: Zeppelin, hits: number, by: Player | undefined, y: number, weapon?: Weapon) {
    z.hp -= hits;
    const who = by?.name ?? (weapon ? 'Someone' : 'Lightning');
    const aboard = this.crew(z).map((p) => p.id);
    if (z.hp <= 0) this.downZeppelin(z, who, by);
    else this.log('zeppelinHit', `${who} hit ${z.ownerName}'s zeppelin`, 'bad', [by?.id ?? -1, z.owner, ...aboard], z.pos, y, weapon);
  }

  /** A zeppelin comes down: shot down by someone, or just old. Everyone aboard drops to the ground below, unharmed. */
  private downZeppelin(z: Zeppelin, who: string | undefined, by?: Player) {
    const crew = this.crew(z);
    this.zeppelins.splice(this.zeppelins.indexOf(z), 1);
    for (const p of crew) {
      const up = p.ride!.phase !== 'on';
      this.comeDown(p, z);
      if (up) p.jumpY = Math.max(0.01, z.y - this.world.groundAt(p.pos));
    }
    this.log('zeppelinDown', who ? `${who} brought down ${z.ownerName}'s zeppelin` : `${z.ownerName}'s zeppelin came down`, 'bad', [by?.id ?? -1, z.owner, ...crew.map((p) => p.id)], z.pos, z.y + HULL_UP);
  }

  // ---- combat ----------------------------------------------------------------

  /** The shield goes up, if the hands are free for it. A swing under way is committed, so it comes first. */
  private raiseShield(p: Player, input: PlayerInput) {
    if (p.ghost || p.action || this.time < p.readyAt || !this.handsFree(p) || this.aloft(p)) return;
    if (input.aim !== undefined) p.facing = input.aim;
    p.pickTarget = null;
    p.pickProgress = 0;
    p.combo = null;
    p.action = { kind: 'block', start: this.time, end: this.time + BLOCK_TIME };
    p.readyAt = p.action.end + this.shieldPause(p);
    this.log('raise', `${p.name} raises a shield`, 'info', [p.id], p.pos, undefined, 'shield');
  }

  /** How long after lowering the shield the hands are free again. */
  private shieldPause(p: Player): number {
    return p.item === 'shield' ? BLOCK_COOLDOWN - BLOCK_TIME : SWORD_SHIELD_LOWER;
  }

  private use(p: Player, input: PlayerInput) {
    if (p.item === 'shield') {
      this.raiseShield(p, input);
      return;
    }
    if (p.ghost || !p.item || p.action || this.time < p.readyAt || !this.handsFree(p)) return;
    // From up in a zeppelin a blade reaches nobody.
    if (this.aloft(p) && weaponClass(p.item) !== 'bow') return;
    if (input.aim !== undefined) p.facing = input.aim;
    p.pickTarget = null;
    p.pickProgress = 0;
    const t = this.time;
    const strike = weaponSpec(p.item)?.strike;
    if (isSword(p.item)) {
      const c = p.combo && t <= p.combo.until && p.combo.step < 2 ? p.combo.step + 1 : 0;
      const windup = c === 0 ? SWORD_WINDUP : c === 1 ? SWORD_COMBO_WINDUP : SWORD_FINISHER_WINDUP;
      p.action = { kind: 'swing', start: t, end: t + windup, step: c };
    } else if (strike) {
      p.action = { kind: 'swing', start: t, end: t + strike.windup, step: 0 };
    } else if (p.item === 'slingshot') {
      p.action = { kind: 'draw', start: t, end: t + SLING_DRAW };
    } else {
      p.action = { kind: 'draw', start: t, end: t + shotStats(p.item).draw };
      this.log('draw', `${p.name} draws the ${weaponSpec(p.item)!.name.toLowerCase()}`, 'info', [p.id], p.pos, undefined, p.item as Weapon);
    }
  }

  private stepAction(p: Player, input: PlayerInput) {
    const a = p.action;
    if (!a) return;
    // A drawn bow and a raised shield follow the aim; a swing is committed.
    if (a.kind !== 'swing' && input.aim !== undefined) p.facing = input.aim;
    if (a.kind === 'block') {
      if ((input.block || (input.hold && p.item === 'shield')) && hasShield(p.item)) {
        // Held: the shield stays up; the pause before raising it again starts on letting go.
        a.end = Math.max(a.end, this.time + 0.05);
        p.readyAt = Math.max(p.readyAt, a.end + this.shieldPause(p));
      }
      if (this.time >= a.end || !hasShield(p.item)) p.action = null;
      else if (p.item === 'shield' && this.time >= a.start + BASH_DELAY) this.shieldBash(p);
      return;
    }
    if (this.time < a.end) return;
    p.action = null;
    const strike = weaponSpec(p.item)?.strike;
    if (a.kind === 'swing' && strike) {
      p.readyAt = this.time + strike.recover;
      if (!p.ride) this.moveBy(p, scale(fromHeading(p.facing), strike.lunge));
      this.log('swing', `${p.name} swings ${weaponWithArticle(p.item as Weapon)}`, 'info', [p.id], p.pos, undefined, p.item as Weapon);
      this.strike(p, 0, strike);
    } else if (a.kind === 'swing') {
      const step = a.step ?? 0;
      p.readyAt = this.time + (step === 2 ? SWORD_FINISHER_RECOVER : SWORD_RECOVER);
      p.combo = step === 2 ? null : { step, until: this.time + SWORD_COMBO_WINDOW };
      // Lunge into the strike.
      if (!p.ride) this.moveBy(p, scale(fromHeading(p.facing), SWORD_LUNGE));
      this.log('swing', `${p.name} swings a sword`, 'info', [p.id], p.pos, undefined, 'sword');
      this.strike(p, step);
    } else if (p.item === 'slingshot') {
      if (input.holdFire) {
        p.readyAt = this.time + 0.2;
        return;
      }
      p.readyAt = this.time + Math.max(0.2, SLING_COOLDOWN - SLING_DRAW);
      this.shoot(p, input.aimDist, input.aimY, true);
    } else if (weaponClass(p.item) === 'bow') {
      const shot = shotStats(p.item);
      p.readyAt = this.time + Math.max(0.3, shot.cooldown - shot.draw);
      this.shoot(p, input.aimDist, input.aimY);
    }
  }

  /** Whether a raised shield faces something coming from the given point. */
  private shieldFaces(p: Player, from: Vec2): boolean {
    return this.isBlocking(p) && Math.abs(angleDiff(heading(sub(from, p.pos)), p.facing)) <= BLOCK_ARC;
  }

  /** A raised shield pushed into someone holding a weapon takes it away from them. Another shield it cannot take (with or without a sword), nor a slingshot. */
  private shieldBash(p: Player) {
    for (const q of this.players) {
      if (q === p || q.ghost || !q.item || q.item === 'slingshot' || hasShield(q.item) || this.shareRide(p, q) || this.aloft(q)) continue;
      if (dist(p.pos, q.pos) > BASH_RANGE + 2 * PLAYER_RADIUS) continue;
      if (Math.abs(angleDiff(heading(sub(q.pos, p.pos)), p.facing)) > BLOCK_ARC) continue;
      this.disarm(q, p);
    }
  }

  /**
   * Takes away what q holds. They have only the slingshot until they buy something at a shack. A duel ends with nobody winning. An angel who disarms a devil is paid
   * as for killing one. Only disarming a devil is a good deed (the disarmer hears a celebration); anyone else is just disarmed.
   * A disarmed devil is a devil no more: their quest ends. Any other quest goes on.
   */
  private disarm(q: Player, by: Player) {
    const lost = q.item!;
    const foe = this.duelFoe(q);
    if (foe) this.finishDuel(q, foe, null, `${q.name} was disarmed`);
    q.carried = null;
    q.item = 'slingshot';
    q.action = null;
    q.combo = null;
    q.readyAt = this.time + 0.3;
    by.stats.disarms++;
    let bonus = '';
    const devil = q.quest?.kind === 'devil';
    if (by.quest?.kind === 'angel' && devil) {
      by.quest.count++;
      this.award(by, this.pay.devil);
      bonus = ` (+${this.pay.devil})`;
    }
    this.log('disarm', `${by.name} knocked ${weaponWithArticle(lost as Weapon)} out of ${q.name}'s hands${bonus}!`, devil ? 'good' : 'info', [by.id, q.id], q.pos);
    if (devil) this.endQuest(q, 'disarmed, ');
  }

  /**
   * Fires an arrow (or a slingshot stone) in an arc that is at the aimed height when it
   * has flown the aimed distance: chest height by default, or up in a tree for a pigeon.
   */
  private shoot(p: Player, aimDist?: number, aimY?: number, stone = false) {
    const shot = stone ? SLING_SHOT : shotStats(p.item);
    const prey = stone ? undefined : this.pointBlank(p);
    if (prey) {
      // Right at it, wherever exactly it was aimed: at where the deer will be.
      const at = add(prey.pos, scale(prey.vel, dist(p.pos, prey.pos) / shot.speed));
      p.facing = heading(sub(at, p.pos));
      aimDist = dist(p.pos, at);
      aimY = this.world.groundAt(at) + DEER_HEIGHT / 2;
    }
    const dir = fromHeading(p.facing);
    const y = this.footing(p) + ARROW_LAUNCH_HEIGHT;
    // Up into a tree, or down from a zeppelin.
    const high = (aimY !== undefined && aimY > y + 1) || !!this.aloft(p);
    const min = prey ? PLAYER_RADIUS + 0.5 : high ? HIGH_SHOT_MIN_RANGE : ARROW_MIN_RANGE;
    const range = Math.min(shot.maxRange, Math.max(min, aimDist ?? ARROW_DEFAULT_RANGE));
    const start = add(p.pos, scale(dir, PLAYER_RADIUS + 0.2));
    // y(T) = target, with T the time to fly the rest of the way.
    const land = add(p.pos, scale(dir, range));
    const targetY = aimY ?? this.world.groundAt(land) + 1.1;
    const T = Math.max(0.05, (range - PLAYER_RADIUS - 0.2) / shot.speed);
    const vy = (targetY - y + 0.5 * ARROW_GRAVITY * T * T) / T;
    const fast = shot !== BOW_SHOT && !stone ? { speed: shot.speed, maxRange: shot.maxRange } : {};
    const weapon = stone ? {} : { weapon: p.item as Weapon };
    this.arrows.push({ id: this.nextArrowId++, owner: p.id, pos: start, y, dir, vy, traveled: 0, firedAt: this.time, ...(stone ? { stone: true } : {}), ...fast, ...weapon });
    if (stone) this.log('sling', `${p.name} slings a stone`, 'info', [p.id], p.pos);
    else this.log('shoot', `${p.name} shoots ${p.item === 'crossbow' ? 'a bolt' : 'an arrow'}`, 'info', [p.id], p.pos, undefined, p.item as Weapon);
  }

  private strike(p: Player, step = 0, stats?: { range: number; arc: number; minRange?: number }) {
    const range = stats?.range ?? (step === 2 ? SWORD_FINISHER_RANGE : SWORD_RANGE);
    const arc = stats?.arc ?? (step === 2 ? SWORD_FINISHER_ARC : SWORD_ARC);
    for (const q of this.players) {
      if (q === p || !this.canBeHit(q) || this.shareRide(p, q) || this.aloft(q)) continue;
      const d = dist(p.pos, q.pos);
      if (d > range || d < (stats?.minRange ?? 0) || Math.abs(angleDiff(heading(sub(q.pos, p.pos)), p.facing)) > arc) continue;
      if (this.shieldFaces(q, p.pos)) {
        this.log('block', `${q.name} blocked ${p.name}'s ${weaponSpec(p.item)?.name.toLowerCase() ?? 'blow'}`, 'good', [q.id, p.id], q.pos, undefined, (p.item ?? 'sword') as Weapon);
        continue;
      }
      this.kill(q, p, 'sword', (p.item ?? 'sword') as Weapon);
    }
    for (const x of this.deer) {
      if (!alive(x)) continue;
      const d = dist(p.pos, x.pos);
      if (d - DEER_LENGTH > range || d < (stats?.minRange ?? 0) || Math.abs(angleDiff(heading(sub(x.pos, p.pos)), p.facing)) > arc) continue;
      this.killDeer(p, x);
    }
    // A shack within reach takes one hit a strike. (It is too big to be inside a spear's point.)
    for (const s of [...this.shacks]) {
      const { pos, radius } = shackBody(s);
      const d = dist(p.pos, pos);
      if (d - radius > range || Math.abs(angleDiff(heading(sub(pos, p.pos)), p.facing)) > arc) continue;
      this.hitShack(s, p, (p.item ?? 'sword') as Weapon);
    }
  }

  private stepArrows(dt: number) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      let gone = false;
      // Sub-steps so a fast arrow cannot skip over a player.
      const n = 4;
      const h = dt / n;
      for (let s = 0; s < n && !gone; s++) {
        const speed = a.speed ?? ARROW_SPEED;
        a.pos = add(a.pos, scale(a.dir, speed * h));
        a.y += a.vy * h - 0.5 * ARROW_GRAVITY * h * h;
        a.vy -= ARROW_GRAVITY * h;
        a.traveled += speed * h;
        const ground = this.world.groundAt(a.pos);
        if (a.traveled > (a.maxRange ?? ARROW_MAX_RANGE) * 1.6) gone = true;
        else if (a.y < ground || (a.y < ground + 4 && this.world.obstaclesNear(a.pos, 0.1).some((o) => dist(o.pos, a.pos) < o.radius))) {
          // Stuck in the ground or a tree.
          gone = true;
          if (!a.stone) this.log('stick', 'An arrow lands', 'info', [a.owner], a.pos, Math.max(a.y, ground), a.weapon);
        }
        else if (this.shotHitsShack(a, ground)) gone = true;
        else if (this.shotHitsZeppelin(a)) gone = true;
        else if (this.shotNearPigeons(a)) gone = true;
        else if (this.shotHitsDeer(a, ground)) gone = true;
        else {
          for (const q of this.players) {
            if (q.id === a.owner || !this.canBeHit(q) || dist(q.pos, a.pos) > ARROW_HIT_RADIUS) continue;
            const shooter = this.player(a.owner);
            if (shooter && this.shareRide(shooter, q)) continue;
            const feet = this.footing(q);
            if (a.y < feet || a.y > feet + PLAYER_HEIGHT) continue; // over their head
            if (this.shieldFaces(q, sub(a.pos, a.dir))) {
              this.log('block', `${q.name} blocked ${a.stone ? 'a stone' : 'an arrow'}${shooter ? ` from ${shooter.name}` : ''}`, 'good', [q.id, a.owner], q.pos, undefined, a.stone ? undefined : (a.weapon ?? 'bow'));
            } else if (a.stone) this.stun(q, shooter);
            else this.kill(q, shooter, 'arrow', a.weapon ?? 'bow');
            gone = true;
            break;
          }
        }
      }
      if (gone) this.arrows.splice(i, 1);
    }
  }

  /** The deer an arrow from right by it goes for: the one nearest to the line of the shot. */
  private pointBlank(p: Player): Deer | undefined {
    let best: Deer | undefined;
    let off = POINT_BLANK_AIM;
    const dir = fromHeading(p.facing);
    for (const d of this.deer) {
      if (!alive(d) || !within(p.pos, d.pos, sureHit(d))) continue;
      const rel = sub(d.pos, p.pos);
      const side = Math.abs(rel.x * dir.z - rel.z * dir.x);
      if (dot(rel, dir) <= 0 || side > off) continue;
      best = d;
      off = side;
    }
    return best;
  }

  /** An arrow that hits a deer kills it. A stone only makes it run, and the herd with it, away from who slung it. */
  private shotHitsDeer(a: Arrow, ground: number): boolean {
    if (a.y > ground + DEER_HEIGHT) return false;
    const d = this.deer.find((x) => alive(x) && dist(x.pos, a.pos) <= DEER_HIT_RADIUS);
    const by = d && this.player(a.owner);
    if (!d || !by) return false;
    if (a.stone) this.startleHerd(d, heading(sub(d.pos, by.pos)));
    else this.killDeer(by, d);
    return true;
  }

  /** An arrow below a shack's roof hits it. A stone, or the builder's own arrow, just stops there. */
  private shotHitsShack(a: Arrow, ground: number): boolean {
    const s = this.shacks.find((x) => a.y < ground + shackHeight(x) && dist(shackBody(x).pos, a.pos) < shackRadius(x));
    if (!s) return false;
    if (!a.stone) this.hitShack(s, this.player(a.owner), a.weapon ?? 'bow');
    return true;
  }

  private kill(q: Player, by: Player | undefined, how: 'sword' | 'arrow' | 'lightning', weapon?: Weapon) {
    // Up in a zeppelin: they fall out of it.
    const ship = this.aloft(q);
    if (ship) this.comeDown(q, ship);
    const foe = this.duelFoe(q);
    const duelWin = !!foe && by === foe;
    // What the victim was doing counts, so read it before the death clears it.
    const wasDevil = q.quest?.kind === 'devil';
    const bounty = by && this.isPrey(by, q) ? this.pay.bounty : 0;
    const group = q.quest?.kind === 'survival' ? q.quest.group : undefined;
    const revenged = !!by && this.revengeFoe(by) === q;
    if (foe) this.finishDuel(q, foe, duelWin ? foe : null, `${q.name} was killed by someone else`);
    this.stopSeekingDuel(q);
    q.ritual = null;
    q.ghost = true;
    q.killedBy = by?.id ?? q.killedBy;
    q.markSense = null;
    q.item = null;
    q.stunnedUntil = 0;
    // The weapon is lost to them: it drops to the ground, or breaks. (Only what they carry: a lent sword goes back.)
    if (q.carried && this.rng.next() < this.weaponSurvival) this.dropWeapon(q, q.pos);
    q.carried = null;
    q.boots = 'plain';
    q.bootsUntil = 0;
    q.glide = 0;
    // Their bike or zeppelin stays where it is, with anyone else who is on it.
    q.ride = null;
    q.quest = null;
    q.duel = null;
    q.action = null;
    q.pickTarget = null;
    q.pickProgress = 0;
    q.steal = null;
    q.sense = null;
    q.seek = null;
    q.sprinting = false;
    q.sneaking = false;
    q.hideWidth = null;
    q.cover = null;
    q.stats.deaths++;
    // The victim may take revenge as a ghost; not for a duel it agreed to, and not for a revenge kill.
    q.revengeOn = by && !duelWin && !revenged ? by.id : null;
    let bonus = '';
    if (by) {
      by.stats.kills++;
      const pay = revenged ? this.pay.revenge : by.quest?.kind === 'devil' ? this.pay.kill : by.quest?.kind === 'angel' && wasDevil ? this.pay.devil : 0;
      if (pay && !revenged) by.quest!.count++;
      if (pay + bounty) {
        this.award(by, pay + bounty);
        bonus = ` (+${pay + bounty})`;
      }
    }
    const verb = how === 'sword' ? 'cut down' : how === 'arrow' ? 'shot' : 'struck';
    this.log(
      'kill',
      `${by ? by.name : how === 'lightning' ? 'Lightning' : 'Someone'} ${verb} ${q.name}${bonus}${revenged ? ': revenge!' : ''}. ${q.name} is a ghost now`,
      'bad',
      by ? [by.id, q.id] : [q.id],
      q.pos,
      undefined,
      weapon,
    );
    if (by && revenged) by.quest = null;
    if (by) this.payMarks(by, q);
    this.failProtection((o) => o.kind === 'protect' && o.target === q.id, by, q.pos);
    if (group !== undefined) {
      const left = this.survivors(group).length;
      this.log('survival', left ? `${left} survivor${left === 1 ? '' : 's'} left in ${q.name}'s group` : `${q.name}'s survival group is wiped out`, 'info', [q.id], q.pos);
    }
  }

  // ---- survival --------------------------------------------------------------------

  /** Someone starts the gathering at a survival totem: whoever stands close when it runs out is in. */
  private startGathering(p: Player, t: Totem) {
    t.gatherUntil = this.time + SURVIVAL_GATHER_SECONDS;
    t.gatherBy = p.id;
    p.pickTarget = null;
    p.pickProgress = 0;
    this.log('gather', `${p.name} calls for a survival: stand close to the totem to join, it starts in ${SURVIVAL_GATHER_SECONDS} s`, 'info', [p.id], t.pos);
  }

  /** Starts the survivals whose gathering ran out. */
  private stepGatherings() {
    for (const t of this.totems) {
      if (t.gatherUntil === undefined || this.time < t.gatherUntil) continue;
      const members = this.players.filter((q) => !q.ghost && !q.quest && !this.aloft(q) && within(q.pos, t.pos, SURVIVAL_RANGE));
      t.gatherUntil = undefined;
      t.gatherBy = undefined;
      if (!members.length) {
        this.log('gather', 'Nobody was at the survival totem when the survival started', 'info', [], t.pos);
        continue;
      }
      const group = `${t.id}@${this.time.toFixed(2)}`;
      for (const q of members) {
        q.quest = {
          kind: 'survival',
          until: this.time + SURVIVAL_SECONDS,
          count: 0,
          group,
          payAt: this.time + SURVIVAL_PAY_INTERVAL,
          revealUntil: this.time + SURVIVAL_REVEAL_SECONDS,
          revealAt: this.time + SURVIVAL_REVEAL_INTERVAL,
        };
      }
      const names = members.map((q) => q.name).join(', ');
      this.log(
        'survival',
        `Survival! ${names} must stay alive for ${SURVIVAL_SECONDS / 60} minutes: +${this.pay.bounty} to anyone who kills one`,
        'bad',
        members.map((q) => q.id),
        t.pos,
      );
      this.relocateTotem(t, SURVIVAL_TOTEM_RESPAWN);
    }
  }

  /** A survivor alive is paid now and then, and lights up for everyone now and then. */
  private stepSurvival(p: Player) {
    const q = p.quest!;
    if (q.payAt !== undefined && this.time >= q.payAt) {
      q.payAt += SURVIVAL_PAY_INTERVAL;
      q.count += this.pay.survival;
      this.award(p, this.pay.survival);
    }
    if (q.revealAt !== undefined && this.time >= q.revealAt) {
      q.revealAt += SURVIVAL_REVEAL_INTERVAL;
      q.revealUntil = this.time + SURVIVAL_REVEAL_SECONDS;
      this.log('reveal', `${p.name} lights up: a survivor is here`, 'info', [p.id], p.pos);
    }
  }

  // ---- revenge -------------------------------------------------------------------

  /** The killer a player's revenge is on, if they are on one and the killer is still in the game. */
  revengeFoe(p: Player): Player | undefined {
    return p.quest?.kind === 'revenge' && p.quest.foe !== undefined ? this.player(p.quest.foe) : undefined;
  }

  /** The players on a revenge against p right now: they swore it at a judge totem after p killed them. */
  avengersOn(p: Player): Player[] {
    return this.players.filter((q) => q.quest?.kind === 'revenge' && q.quest.foe === p.id && !q.ghost);
  }

  /** The foes whose compass shows right now: your killer on a revenge, your opponent in a duel, the target of a kill contract. */
  foeCompasses(p: Player): { foe: Player; kind: 'revenge' | 'duel' | 'devil' | 'mark' }[] {
    const out: { foe: Player; kind: 'revenge' | 'duel' | 'devil' | 'mark' }[] = [];
    const killer = (p.quest?.compassUntil ?? 0) > this.time ? this.revengeFoe(p) : undefined;
    if (killer) out.push({ foe: killer, kind: 'revenge' });
    const opponent = (p.duel?.compassUntil ?? 0) > this.time ? this.duelFoe(p) : undefined;
    if (opponent && opponent !== killer) out.push({ foe: opponent, kind: 'duel' });
    const devil = this.sensedDevil(p);
    if (devil && devil !== killer && devil !== opponent) out.push({ foe: devil, kind: 'devil' });
    const mark = p.markSense && p.markSense.until > this.time ? this.player(p.markSense.id) : undefined;
    if (mark && !out.some((c) => c.foe === mark)) out.push({ foe: mark, kind: 'mark' });
    return out;
  }

  /** The devil the devil finding ritual found, while its compass shows and they are still a devil (alive). */
  sensedDevil(p: Player): Player | undefined {
    const id = p.devilSense?.id;
    const q = id == null ? undefined : this.player(id);
    return q && !q.ghost && q.quest?.kind === 'devil' ? q : undefined;
  }

  /** Whether p (alive, not a devil) should be warned of a devil close by: the nearest one within range, if any. */
  devilNear(p: Player): Player | undefined {
    if (p.ghost || p.quest?.kind === 'devil') return undefined;
    const q = this.nearestDevil(p);
    return q && within(p.pos, q.pos, DEVIL_WARN_RANGE) ? q : undefined;
  }

  /** The nearest living devil to p, other than p. */
  private nearestDevil(p: Player): Player | undefined {
    let best: Player | undefined;
    for (const q of this.players) {
      if (q === p || q.ghost || q.quest?.kind !== 'devil') continue;
      if (!best || dist(p.pos, q.pos) < dist(p.pos, best.pos)) best = q;
    }
    return best;
  }

  /** The foe whose compass shows right now (the killer first, if both show). */
  foeCompass(p: Player): Player | undefined {
    return this.foeCompasses(p)[0]?.foe;
  }

  /**
   * On a revenge, Sixth sense points to the killer for a while, wherever they are. On a kill contract another player made,
   * to its target (the nearest living one, if there are more).
   */
  private senseKiller(p: Player) {
    const marks = p.quest?.kind === 'revenge' ? [] : this.marksOf(p).filter((q) => !q.ghost);
    if ((p.quest?.kind !== 'revenge' && !marks.length) || p.senseEnergy < SENSE_COST.revenge) return;
    p.senseEnergy -= SENSE_COST.revenge;
    if (marks.length) {
      p.markSense = { id: marks.reduce((a, b) => (dist(p.pos, b.pos) < dist(p.pos, a.pos) ? b : a)).id, until: this.time + REVENGE_COMPASS_SECONDS };
      return;
    }
    if (!p.quest) return;
    p.quest.compassUntil = this.time + REVENGE_COMPASS_SECONDS;
  }

  // ---- rituals and duels -----------------------------------------------------------

  /** Whether a player can start this ritual now. */
  canRitual(p: Player, kind: RitualKind): boolean {
    if (p.ghost || p.ride || p.ritual || p.senseEnergy < SENSE_COST[kind]) return false;
    return this.canRitualNow(p, kind);
  }

  /** How far along a ritual is, 0..1. */
  ritualProgress(p: Player): number {
    const r = p.ritual;
    return r ? Math.max(0, Math.min(1, (this.time - r.start) / Math.max(0.01, r.end - r.start))) : 0;
  }

  private startRitual(p: Player, kind: RitualKind | 'stop', friends?: string[]) {
    if (kind === 'stop') {
      p.ritual = null;
      if (p.duelSeek) {
        this.stopSeekingDuel(p);
        this.log('ritual', `${p.name} no longer looks for a duel`, 'info', [p.id], p.pos);
      }
      return;
    }
    if (!this.canRitual(p, kind)) return;
    // Rituals draw on Sixth sense, paid up front: one broken off is paid for all the same.
    p.senseEnergy -= SENSE_COST[kind];
    const t = this.time;
    const seconds = { duel: DUEL_RITUAL_SECONDS, devil: DEVIL_RITUAL_SECONDS, flowerGuide: FLOWER_RITUAL_SECONDS, compass: COMPASS_RITUAL_SECONDS }[kind];
    p.ritual = { kind, start: t, end: t + seconds };
    p.pickTarget = null;
    p.pickProgress = 0;
    if (kind === 'duel') {
      // Who a friends-only seeker accepts is kept on the host only.
      if (friends) this.duelFriends.set(p.id, new Set(friends));
      else this.duelFriends.delete(p.id);
    }
  }

  /** A ritual completes if the player kept still until its end; anything else breaks it off. */
  private stepRitual(p: Player, input: PlayerInput) {
    const r = p.ritual;
    if (!r || this.time === r.start) return;
    const broken =
      p.ghost || len(input.move) > 0.05 || input.use || input.block || input.jump || input.interact || !!p.action || !this.canRitualNow(p, r.kind);
    if (broken) {
      p.ritual = null;
      return;
    }
    if (this.time < r.end) return;
    p.ritual = null;
    if (r.kind === 'duel') {
      const friends = this.duelFriends.get(p.id);
      const friendsOnly = !!friends;
      p.duelSeek = { friendsOnly, since: this.time };
      // A call to friends involves the friends in the game, so it stands out in their feed.
      const called = friends ? this.players.filter((q) => q !== p && q.tag !== null && q.tag !== p.tag && friends.has(q.tag)).map((q) => q.id) : [];
      this.log('ritual', `${p.name} looks for a duel${friendsOnly ? ' with a friend' : ''}`, 'info', [p.id, ...called], p.pos);
    } else if (r.kind === 'devil') {
      const devil = this.nearestDevil(p);
      p.devilSense = { id: devil ? devil.id : null, until: this.time + DEVIL_COMPASS_SECONDS };
      this.log('ritual', `${p.name} senses where the nearest devil is`, 'info', [p.id], p.pos);
    } else if (r.kind === 'flowerGuide') {
      p.sense = { flowerId: this.nearestFlower(p.pos)?.id ?? null, until: this.time + FLOWER_GUIDE_SECONDS, guide: true };
      this.log('ritual', `${p.name} senses the way to a flower`, 'info', [p.id], p.pos);
    } else if (p.duel) {
      p.duel.compassUntil = this.time + DUEL_COMPASS_SECONDS;
      this.log('ritual', `${p.name} senses where their opponent is`, 'info', [p.id], p.pos);
    }
  }

  /**
   * Whether a ritual under way can still complete (a duel may have begun or ended meanwhile):
   * calling for a duel when in none (a quest is no matter), sensing the opponent during one. Finding a devil works any time.
   */
  private canRitualNow(p: Player, kind: RitualKind) {
    return kind === 'devil' || kind === 'flowerGuide' ? true : kind === 'duel' ? !p.duel : !!this.duelFoe(p);
  }

  private stopSeekingDuel(p: Player) {
    p.duelSeek = null;
    this.duelFriends.delete(p.id);
  }

  /** Whether a duel seeker accepts this opponent: anyone, or with friends only, a friend. */
  private acceptsDuel(p: Player, q: Player): boolean {
    if (!p.duelSeek!.friendsOnly) return true;
    const tags = this.duelFriends.get(p.id);
    return !!tags && q.tag !== null && q.tag !== p.tag && tags.has(q.tag);
  }

  /** Pairs up players who look for a duel, longest waiting first, wherever they are. */
  private matchDuels() {
    const seekers = this.players.filter((p) => p.duelSeek);
    if (seekers.length < 2) return;
    seekers.sort((a, b) => a.duelSeek!.since - b.duelSeek!.since);
    const matched = new Set<Player>();
    for (let i = 0; i < seekers.length; i++) {
      const a = seekers[i];
      if (matched.has(a)) continue;
      for (let j = i + 1; j < seekers.length; j++) {
        const b = seekers[j];
        if (matched.has(b) || !this.acceptsDuel(a, b) || !this.acceptsDuel(b, a)) continue;
        matched.add(a);
        matched.add(b);
        this.startDuel(a, b);
        break;
      }
    }
  }

  private startDuel(a: Player, b: Player) {
    const until = this.time + DUEL_SECONDS;
    for (const [p, foe] of [
      [a, b],
      [b, a],
    ] as const) {
      this.stopSeekingDuel(p);
      if (p.ritual?.kind === 'duel') p.ritual = null;
      // A first glimpse of where the opponent is; after that it takes the compass ritual.
      p.duel = { foe: foe.id, until, compassUntil: this.time + DUEL_COMPASS_SECONDS };
      // You duel with what you carry; with only the slingshot, you are lent a sword (but keep the slingshot in a pigeon shoot).
      if (p.item !== this.armed(p)) {
        p.item = this.armed(p);
        p.action = null;
        p.combo = null;
        p.readyAt = this.time + 0.3;
      }
    }
    this.log('duel', `${a.name} and ${b.name} meet in a duel: ${this.pay.duel} coins at stake`, 'bad', [a.id, b.id]);
  }

  /** A player's duel opponent, if they are in a duel and the opponent is still in it too. */
  duelFoe(p: Player): Player | undefined {
    if (!p.duel) return undefined;
    const foe = this.player(p.duel.foe);
    return foe && foe.duel?.foe === p.id ? foe : undefined;
  }

  /**
   * What is in hand: what you carry, or else the slingshot; in a duel, the slingshot is swapped for a lent sword,
   * except in (or close to) a running pigeon shoot, which is played with the slingshot.
   */
  armed(p: Player): Item {
    return p.carried ?? (p.duel && !this.nearShoot(p) ? 'sword' : 'slingshot');
  }

  /** Whether a player is in, or close to, the area of a running pigeon shoot. */
  private nearShoot(p: Player): boolean {
    return this.ranges.some((r) => r.game && within(p.pos, r.arena.center, r.arena.radius + SLING_LEASH));
  }

  /** A duelist with only the slingshot: the lent sword in hand, but the slingshot back while at a pigeon shoot. */
  private duelHands() {
    for (const p of this.players) {
      if (p.ghost || !p.duel || p.carried !== null || (p.item !== 'sword' && p.item !== 'slingshot')) continue;
      const want = this.armed(p);
      if (p.item === want) continue;
      p.item = want;
      p.action = null;
      p.combo = null;
    }
  }

  /** A duel ends when its time is up, or when the opponent left the game. */
  private stepDuel(p: Player) {
    const foe = this.duelFoe(p);
    if (!foe) this.clearDuel(p, 'your opponent left');
    else if (this.time >= p.duel!.until) this.finishDuel(p, foe, null, "time's up");
  }

  /** Ends a duel for one player: a lent sword goes back. */
  private endDuelFor(p: Player) {
    p.duel = null;
    if (p.ghost) return;
    p.item = this.armed(p);
    p.action = null;
    p.combo = null;
    if (p.ritual?.kind === 'compass') p.ritual = null;
  }

  private clearDuel(p: Player, why: string) {
    if (!p.duel) return;
    this.endDuelFor(p);
    this.log('duelEnd', `${p.name}'s duel is over: ${why}`, 'info', [p.id]);
  }

  /**
   * Ends a duel for both. The winner takes the stake from the loser; without a
   * winner (time ran out, someone else killed one of them) nobody pays.
   */
  private finishDuel(a: Player, b: Player, winner: Player | null, why: string) {
    for (const p of [a, b]) this.endDuelFor(p);
    if (winner) {
      const loser = winner === a ? b : a;
      winner.coins += this.pay.duel;
      loser.coins -= this.pay.duel;
      this.log('duelEnd', `${winner.name} won the duel against ${loser.name} (+${this.pay.duel}, ${loser.name} −${this.pay.duel})`, 'good', [winner.id, loser.id], loser.pos);
    } else {
      this.log('duelEnd', `The duel between ${a.name} and ${b.name} is over, ${why}: nobody wins`, 'info', [a.id, b.id]);
    }
  }

  // ---- keep-up ------------------------------------------------------------------

  /** The keep-up field whose post the player stands at, if it can hand out a ball now. */
  servable(p: Player): BallField | undefined {
    if (p.ghost || p.ride) return undefined;
    return this.fields.find(
      (f) => f.reserve > 0 && this.time >= f.freeAt && dist(p.pos, f.arena.center) <= BALL_SERVE_RANGE,
    );
  }

  /** The keep-up field a player is on (with some margin), if any. */
  fieldOf(p: Player): BallField | undefined {
    if (p.ghost) return undefined;
    return this.fields.find((f) => within(p.pos, f.arena.center, f.arena.radius + 4));
  }

  /** Until when each player's press of jump still counts, for those who pressed it just before landing. */
  private readonly jumpAsked = new Map<number, number>();

  /** A jump: up from the ground, back down under gravity. Only from the ground; pressed just before landing, it starts on landing. */
  private stepJump(p: Player, input: PlayerInput, dt: number) {
    if (p.ghost || p.ride || this.isStunned(p)) this.jumpAsked.delete(p.id);
    else if (input.jump) this.jumpAsked.set(p.id, this.time + JUMP_EARLY);
    const asked = this.jumpAsked.get(p.id);
    if (asked !== undefined && asked < this.time) this.jumpAsked.delete(p.id);
    else if (asked !== undefined && p.jumpY === 0 && p.jumpVy === 0) {
      this.jumpAsked.delete(p.id);
      p.jumpVy = JUMP_SPEED;
      p.jumpTouched = false;
      p.pickTarget = null;
      p.pickProgress = 0;
    }
    stepFall(p, dt);
  }

  /** Whether a player may touch the ball now: alive, and not the one who touched it last. */
  canTouch(p: Player, b: Ball): boolean {
    return !p.ghost && p.id !== b.lastTouch;
  }

  /**
   * The post tosses a ball up, to come down just in front of whoever asked for it:
   * they jump into it to send it on. Its first touch pays nothing; the catch after it does.
   */
  private serve(f: BallField, p: Player) {
    const c = f.arena.center;
    const from = { ...c };
    const y = this.world.groundAt(c) + 2.2;
    const target = wrap(add(p.pos, scale(fromHeading(p.facing), BALL_TOSS_DIST)));
    const ty = this.world.groundAt(target) + BALL_CATCH_HEIGHT;
    const T = BALL_TOSS_TIME;
    const ball: Ball = {
      id: this.nextBallId++,
      pos: from,
      y,
      vel: scale(sub(target, from), 1 / T),
      vy: (ty - y + 0.5 * BALL_GRAVITY * T * T) / T,
      lastTouch: -1,
      streak: 0,
      target,
      earned: {},
    };
    f.balls.push(ball);
    f.reserve--;
    f.freeAt = this.time + BALL_DISPENSE_DELAY;
    p.pickTarget = null;
    p.pickProgress = 0;
    this.log('serve', `${p.name} got a keep-up ball (${f.reserve} left)`, 'info', [p.id], c);
  }
  private nextBallId = 1;

  /**
   * Sends the ball from a point toward a heading, to come down about BALL_PASS_DIST away.
   * The bounce scatters a little in direction and distance; the horizontal speed stays
   * the same, so a longer bounce also stays in the air longer.
   */
  private launch(b: Ball, from: Vec2, facing: number) {
    const dir = fromHeading(facing + this.rng.range(-BALL_SCATTER_ANGLE, BALL_SCATTER_ANGLE));
    const d = BALL_PASS_DIST * (1 + this.rng.range(-BALL_SCATTER_DIST, BALL_SCATTER_DIST));
    const target = wrap(add(from, scale(dir, d)));
    const ty = this.world.groundAt(target) + BALL_CATCH_HEIGHT;
    const T = BALL_FLIGHT * (d / BALL_PASS_DIST);
    b.pos = { ...from };
    b.vel = scale(dir, d / T);
    b.vy = (ty - b.y + 0.5 * BALL_GRAVITY * T * T) / T;
    b.target = target;
  }

  private stepField(f: BallField, dt: number) {
    for (const b of [...f.balls]) this.stepBall(f, b, dt);
    // An empty post moves somewhere else, with a full reserve.
    if (f.reserve <= 0 && f.balls.length === 0) {
      const a = this.findFieldSite(this.rng);
      if (!a) return;
      const from = f.arena.center;
      f.arena = a;
      f.reserve = BALL_RESERVE;
      f.freeAt = this.time + BALL_DISPENSE_DELAY;
      this.log('post', `A keep-up post ran out of balls and moved ${Math.round(dist(from, a.center))} m`, 'info', [], a.center);
    }
  }

  private stepBall(f: BallField, b: Ball, dt: number) {
    b.pos = wrap(add(b.pos, scale(b.vel, dt)));
    b.y += b.vy * dt - 0.5 * BALL_GRAVITY * dt * dt;
    b.vy -= BALL_GRAVITY * dt;
    // A falling ball touches the nearest player who may touch it and can reach it.
    if (b.vy < 0) {
      let best: Player | undefined;
      let bestD = PLAYER_RADIUS + BALL_TOUCH_RADIUS;
      for (const p of this.players) {
        // Only in the air, and one ball per jump.
        if (!this.canTouch(p, b) || p.jumpY < JUMP_MIN_HEIGHT || p.jumpTouched) continue;
        const d = dist(p.pos, b.pos);
        if (d > bestD) continue;
        const above = b.y - this.world.groundAt(p.pos) - p.jumpY;
        if (above < 0.2 || above > BALL_REACH) continue;
        best = p;
        bestD = d;
      }
      if (best) {
        best.jumpTouched = true;
        this.catchBall(b, best);
        return;
      }
    }
    if (b.y <= this.world.groundAt(b.pos) + 0.15) this.dropBall(f, b);
  }

  /** A catch pays the passer and the catcher the same, then the ball flies on where the catcher faces. */
  private catchBall(b: Ball, p: Player) {
    // A ball fresh from the post: the first touch sends it on, and pays nothing yet.
    if (b.lastTouch < 0) {
      b.lastTouch = p.id;
      this.launch(b, p.pos, p.facing);
      this.log('serve', `${p.name} served a keep-up ball`, 'info', [p.id], b.pos);
      return;
    }
    const passer = this.player(b.lastTouch);
    const mult = ballMultiplier(b.streak);
    const pts = this.pay.pass * mult;
    b.streak++;
    p.coins += pts;
    b.earned[p.id] = (b.earned[p.id] ?? 0) + pts;
    if (passer) {
      passer.coins += pts;
      b.earned[passer.id] = (b.earned[passer.id] ?? 0) + pts;
    }
    const x = mult > 1 ? ` ×${mult}` : '';
    this.log(
      'pass',
      passer ? `${passer.name} → ${p.name}: +${pts} each${x}` : `${p.name} caught the ball (+${pts})`,
      'good',
      passer ? [p.id, passer.id] : [p.id],
      b.pos,
    );
    b.lastTouch = p.id;
    this.launch(b, p.pos, p.facing);
  }

  private dropBall(f: BallField, b: Ball) {
    f.balls.splice(f.balls.indexOf(b), 1);
    const n = b.streak;
    const others = Object.keys(b.earned).map(Number).filter((id) => id !== b.lastTouch);
    this.log(
      'drop',
      n === 0 ? 'A keep-up ball dropped before anyone caught it' : `A keep-up ball dropped after ${n} catch${n === 1 ? '' : 'es'}`,
      'info',
      [b.lastTouch, ...others],
      b.pos,
    );
  }

  /** Open, dry and fairly flat ground with no trees near the post, away from other fields. */
  private findFieldSite(rng: Rng, near?: Vec2): Arena | null {
    const w = this.world;
    const r = BALL_FIELD_RADIUS;
    const lim = w.halfSize - r - 8;
    for (let attempt = 0; attempt < 1500; attempt++) {
      const relax = attempt > 1000;
      const c =
        near && attempt < 500
          ? wrap(add(near, scale(fromHeading(rng.range(0, Math.PI * 2)), rng.range(25, 70))))
          : v(rng.range(-lim, lim), rng.range(-lim, lim));
      if (Math.abs(c.x) > lim || Math.abs(c.z) > lim) continue;
      if (w.blocked(c) || w.streamDistAt(c) < r * 0.6 || this.shackNear(c, SHACK_GAP)) continue;
      if (w.obstaclesNear(c, relax ? 3 : 6).length > 0) continue;
      // A field is open grass: few bushes to run around.
      if (w.bushesNear(c, r * 0.8).length > (relax ? 8 : 2)) continue;
      let lo = Infinity;
      let hi = -Infinity;
      let wet = false;
      for (let k = 0; k < 12; k++) {
        const q = add(c, scale(fromHeading((k / 12) * Math.PI * 2), r * 0.8));
        if (w.isWater(q)) wet = true;
        const h = w.terrainAt(q.x, q.z);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
      if (wet || hi - lo > (relax ? 6 : 3.5)) continue;
      if (this.ranges.some((s) => dist(c, s.arena.center) < s.arena.radius + r + 8)) continue;
      if (this.fields.some((f) => dist(c, f.arena.center) < r * 2 + 30)) continue;
      if (this.crowns.some((h) => dist(c, h.known.pos) < CROWN_ROOM + r)) continue;
      return { id: this.nextArenaId++, center: c, radius: r };
    }
    return null;
  }

  // ---- herding ----------------------------------------------------------------

  /** Moves the deer, clears away dead ones, and brings a new herd some time after the last of one died. */
  private stepHerds(dt: number) {
    const { deer, time } = this;
    for (let i = deer.length - 1; i >= 0; i--) {
      const d = deer[i];
      if (alive(d) || time - d.until <= DEER_GONE_SECONDS) continue;
      deer.splice(i, 1);
      this.volleys.delete(d.id);
    }
    for (let herd = 1; herd <= this.herdCount; herd++) {
      if (deer.some((d) => d.herd === herd && alive(d))) this.herdBackAt.delete(herd);
      else if (!this.herdBackAt.has(herd)) this.herdBackAt.set(herd, time + (this.nextDeerId > (herd - 1) * HERD_SIZE + 1 ? HERD_DELAY : 0)); // (the first herds come at once)
      if (time >= (this.herdBackAt.get(herd) ?? Infinity)) this.addHerd(herd);
    }
    if (!deer.length) return;
    const living = this.players.filter((p) => !p.ghost);
    // A stone does them no harm: they do not dodge it.
    const shots = this.arrows.filter((a) => !a.stone).map((a) => ({ ...a, speed: a.speed ?? ARROW_SPEED }));
    for (const d of deer) if (alive(d)) this.stepDeer(d, dt, living, shots);
  }

  /** A new herd, where nobody is (or at a given place). */
  addHerd(herd: number, at?: Vec2) {
    const w = this.world;
    const rng = this.herdRng;
    const living = this.players.filter((p) => !p.ghost).map((p) => p.pos);
    const others = this.deer.filter(alive).map((d) => d.pos);
    const c = at ?? mushroomSite(rng, w.halfSize, (r, c, a, b) => w.findLand(r, c, a, b), (p) => !this.nearInteraction(p) && !this.inArena(p), living, others);
    if (!c) return;
    this.herdBackAt.delete(herd);
    for (let i = 0; i < HERD_SIZE; i++) {
      this.deer.push({ id: this.nextDeerId++, herd, pos: w.findLand(rng, c, 0, HERD_SPREAD), vel: v(0, 0), facing: this.herdWay(herd) + rng.range(-HERD_TURN, HERD_TURN), state: 'graze', until: this.time + rng.range(0, 4), ran: 0, wary: 0 });
    }
  }

  private stepDeer(d: Deer, dt: number, living: Player[], shots: (Arrow & { speed: number })[]) {
    const { time, herdRng: rng } = this;
    // An arrow about to hit: hop aside, unless it is still in the last hop or just landed.
    if (d.state === 'dodge') {
      if (time >= d.until - DODGE_LAND) d.vel = v(0, 0);
      this.moveDeer(d, dt);
      if (time < d.until) return;
      this.startle(d);
    }
    const near = shots.filter((a) => {
      if (dist(a.pos, d.pos) > a.speed * DODGE_NOTICE + 1) return false;
      const t = dist(a.pos, d.pos) / a.speed;
      const y = a.y + a.vy * t - 0.5 * ARROW_GRAVITY * t * t - this.world.groundAt(d.pos);
      return y > -0.5 && y < DEER_HEIGHT + 0.5;
    });
    const hop = near.length ? dodge(d.pos, near, calm(d) ? DODGE_REACT_CALM : DODGE_REACT) : undefined;
    if (hop) {
      if (!this.volleys.has(d.id)) this.volleys.set(d.id, new Map());
      for (const a of near) this.volleys.get(d.id)!.set(a.owner, time);
      d.state = 'dodge';
      d.until = time + DODGE_HOP + DODGE_LAND;
      d.vel = scale(hop.way, DODGE_SPEED);
      // Afterwards it runs on the way the arrow went: away from the archer.
      d.facing = heading(hop.shot.dir);
      return;
    }

    const around = living.filter((p) => within(p.pos, d.pos, DEER_AWARE)).map((p) => p.pos);
    const close = around.some((p) => dist(p, d.pos) <= DEER_ALARM);
    if (calm(d)) {
      const seen = living.filter((p) => deerWatches(d, p));
      if (!seen.length) d.wary = 0;
      else if (seen.some((p) => len(p.vel) > DEER_STILL || p.jumpY > 0)) d.wary += dt;
      const gap = widestGap(d.pos, around);
      // Surrounded, it has nowhere to go: it stays until someone comes close.
      if (gap && (living.some((p) => deerHears(d, p)) || (d.wary >= DEER_REACT && gap.width >= CORNER_GAP))) this.startleHerd(d, gap.way);
    }
    if (d.state === 'flee' || d.state === 'cornered') {
      const gap = widestGap(d.pos, around);
      if (gap && gap.width < CORNER_GAP + (d.state === 'cornered' ? CORNER_SLACK : 0)) {
        // No way out: it darts about, unless they stopped short of it.
        if (close) this.dart(d, around);
        else this.calm(d);
      } else {
        if (d.state === 'cornered') this.startle(d);
        if (gap) d.facing = gap.way;
        if (d.ran >= DEER_RUN && !close && !this.world.blocked(d.pos)) this.calm(d);
        else {
          d.vel = headingVec(d.facing, DEER_SPEED);
          d.ran += DEER_SPEED * dt;
        }
      }
    } else if (time >= d.until) {
      const way = this.herdWay(d.herd) + rng.range(-HERD_TURN, HERD_TURN);
      if (d.state === 'hop') {
        this.calm(d);
        d.facing = way;
      } else {
        // A hop: the way the herd faces, but back to the others when it strays.
        const mates = this.deer.filter((m) => m.herd === d.herd && m !== d && alive(m));
        const mate = mates.length ? mates[rng.int(0, mates.length)] : undefined;
        const stray = mate && dist(mate.pos, d.pos) > HERD_SPREAD * 1.5;
        d.facing = stray ? heading(sub(mate.pos, d.pos)) + rng.range(-0.4, 0.4) : way;
        d.state = 'hop';
        d.until = time + (stray ? rng.range(1, 2) : rng.range(0.4, 0.9));
        d.vel = headingVec(d.facing, HOP_SPEED);
      }
    }
    this.moveDeer(d, dt);
  }

  /** A cornered deer keeps darting to where it has the most room, stopping for a moment in between if nobody is right there. */
  private dart(d: Deer, around: Vec2[]) {
    const { time, herdRng: rng } = this;
    const fresh = d.state !== 'cornered';
    d.state = 'cornered';
    if (!fresh && time < d.until) return;
    const pressed = around.some((p) => dist(p, d.pos) < DART_PRESSED);
    if (!fresh && !pressed && (d.vel.x || d.vel.z)) {
      d.vel = v(0, 0);
      d.until = time + rng.range(0, DART_PAUSE);
      return;
    }
    let best = -Infinity;
    for (let i = 0; i < 10; i++) {
      const way = rng.range(-Math.PI, Math.PI);
      const far = rng.range(DART_MIN, DART_MAX);
      const to = wrap(add(d.pos, headingVec(way, far)));
      if (this.world.blocked(to)) continue;
      const room = Math.min(...around.map((p) => dist(p, to))) + rng.range(0, DART_PANIC);
      if (room <= best) continue;
      best = room;
      d.facing = way;
      d.vel = headingVec(way, DART_SPEED);
      d.until = time + far / DART_SPEED;
    }
  }

  /** Which way a herd faces while it grazes. */
  private herdWay(herd: number): number {
    let w = this.herdWays.get(herd);
    if (!w || this.time >= w.until) {
      w = { way: this.herdRng.range(-Math.PI, Math.PI), until: this.time + this.herdRng.range(HERD_WAY_MIN, HERD_WAY_MAX) };
      this.herdWays.set(herd, w);
    }
    return w.way;
  }

  /** A startled deer takes along those around it. */
  private startleHerd(d: Deer, way: number) {
    for (const m of this.deer) if (m.herd === d.herd && (m === d || ((m.state === 'graze' || m.state === 'hop') && within(m.pos, d.pos, DEER_STARTLE)))) this.startle(m, way);
  }

  private startle(d: Deer, way = d.facing) {
    this.herdWays.delete(d.herd);
    d.state = 'flee';
    d.facing = way;
    d.ran = 0;
    d.wary = 0;
  }

  private calm(d: Deer) {
    d.state = 'graze';
    d.vel = v(0, 0);
    d.ran = 0;
    d.until = this.time + this.herdRng.range(1, 5);
  }

  /** Deer leap over streams when they run, but go around trees, boulders and shacks. */
  private moveDeer(d: Deer, dt: number) {
    if (!d.vel.x && !d.vel.z) return;
    const to = wrap(add(d.pos, scale(d.vel, dt)));
    if (d.state === 'hop' && this.world.blocked(to)) {
      this.calm(d);
      return;
    }
    d.pos = to;
    const solid = [...this.world.obstaclesNear(to, 0.5), ...this.shacks.map(shackBody)];
    for (const o of solid) {
      const r = o.radius + 0.45;
      const off = sub(d.pos, o.pos);
      if (len(off) >= r) continue;
      // Pushed out, and a little sideways, so it does not run on the spot against a trunk.
      const out = norm(add(off, scale(norm(v(-d.vel.z, d.vel.x)), dot(off, v(-d.vel.z, d.vel.x)) >= 0 ? 0.2 : -0.2)));
      d.pos = wrap(add(o.pos, scale(out, r)));
    }
  }

  /** A deer is killed: everyone close by gets the pay, and so do the archers whose arrows it just dodged. */
  private killDeer(by: Player, d: Deer) {
    const shots = this.volleys.get(d.id);
    const helpers = this.players.filter(
      (p) => !p.ghost && (p === by || dist(p.pos, d.pos) <= DEER_AWARE || this.time - (shots?.get(p.id) ?? -Infinity) <= VOLLEY_SECONDS),
    );
    d.state = 'dead';
    d.vel = v(0, 0);
    d.until = this.time;
    by.pickTarget = null;
    by.pickProgress = 0;
    for (const p of helpers) this.award(p, this.pay.deer);
    const others = helpers.length - 1;
    this.log('deer', `${by.name} killed a deer${others ? ` with ${others} other${others === 1 ? '' : 's'}` : ''} (+${this.pay.deer} each)`, 'good', [by.id, ...helpers.filter((p) => p !== by).map((p) => p.id)], d.pos);
  }

  // ---- the hidden crown -------------------------------------------------------
  // (The rules in short are at the top of crown.ts.)

  /** Whether it is there now: between two crowns there is none for a moment. */
  hasCrown(c: CrownSpot): boolean {
    return c.nextAt === null;
  }

  /** The crown a player has something to do with, if any: the one they wear, or the nearest one last known to be around here. */
  crownNear(p: Player): CrownSpot | undefined {
    if (p.ghost) return undefined;
    if (p.crown) return this.crowns.find((c) => c.wearer === p.id);
    let best: CrownSpot | undefined;
    for (const c of this.crowns)
      if (this.hasCrown(c) && within(p.pos, c.known.pos, CROWN_HUNT) && (!best || dist(p.pos, c.known.pos) < dist(p.pos, best.known.pos))) best = c;
    return best;
  }

  /** Who may be looking for the crown: everyone alive around its wearer, wherever that is. */
  crownSeekers(c: CrownSpot): Player[] {
    return this.players.filter((p) => !p.ghost && p.id !== c.wearer && within(p.pos, c.pos, CROWN_HUNT));
  }

  /** The crown a player can take right now, if any: from the ground, or off the head of someone they see. */
  takeableCrown(p: Player): CrownSpot | undefined {
    if (p.ghost || p.ride || p.crown || p.action) return undefined;
    return this.crowns.find((c) => {
      if (!this.hasCrown(c) || !within(p.pos, c.pos, CROWN_REACH)) return false;
      const wearer = c.wearer === null ? undefined : this.player(c.wearer);
      return !wearer || (wearer !== p && this.canSeePlayer(p, wearer));
    });
  }

  private takeCrown(p: Player, c: CrownSpot) {
    const from = c.wearer === null ? undefined : this.player(c.wearer);
    if (from) from.crown = null;
    p.crown = { veilUntil: this.time + CROWN_VEIL, glintUntil: 0 };
    p.pickTarget = null;
    p.pickProgress = 0;
    c.wearer = p.id;
    c.pos = { ...p.pos };
    c.known = { pos: { ...p.pos }, at: this.time };
    c.until ??= this.time + CROWN_STAY;
    c.glint = null;
    c.stay = { pos: { ...p.pos }, since: this.time + CROWN_VEIL };
    c.hiddenAt = this.time + CROWN_VEIL;
    c.glintAt = c.hiddenAt + CROWN_GLINT_EVERY;
    c.glintNext = CROWN_GLINT_EVERY - CROWN_GLINT_SOONER;
    c.payAt = this.time + CROWN_VEIL + CROWN_PAY_SECONDS;
    // Whoever was looking at them loses them.
    for (const q of this.players) {
      delete q.watching[p.id];
      delete q.spotted[p.id];
    }
    this.log('crown', from ? `${p.name} took the crown from ${from.name}` : `${p.name} took the crown`, 'good', from ? [p.id, from.id] : [p.id], p.pos);
  }

  private stepCrowns() {
    for (const c of this.crowns) {
      if (c.nextAt !== null) {
        if (this.time >= c.nextAt) this.placeCrown(c);
        continue;
      }
      const p = c.wearer === null ? undefined : this.player(c.wearer);
      if (c.until !== null && this.time >= c.until) {
        this.endCrown(c, p);
        continue;
      }
      if (c.wearer === null) continue;
      if (!p || p.ghost || p.ride) {
        this.dropCrown(c, p);
        continue;
      }
      c.pos = { ...p.pos };
      if (!within(p.pos, c.stay.pos, CROWN_ROAM)) c.stay = { pos: { ...p.pos }, since: this.time };
      if (this.time >= c.glintAt) {
        c.glint = { pos: { ...p.pos }, at: this.time };
        c.known = c.glint;
        c.glintAt = this.time + c.glintNext;
        c.glintNext = Math.max(CROWN_GLINT_MIN, c.glintNext - CROWN_GLINT_SOONER);
        p.crown!.glintUntil = this.time + CROWN_GLINT_SECONDS;
        p.crown!.veilUntil = p.crown!.glintUntil + CROWN_DASH;
        this.log('glint', `The crown glints on ${p.name}'s head`, 'info', [p.id], p.pos);
      }
      if (this.time >= c.payAt) {
        c.payAt = this.time + CROWN_PAY_SECONDS;
        this.award(p, this.crownPay(c));
      }
    }
  }

  /** Whether its wearer has been in one place for too long to be paid. */
  crownLingers(c: CrownSpot): boolean {
    return this.time - c.stay.since > CROWN_LINGER;
  }

  /** What its wearer earns at every pay: nothing with nobody looking for them or while they sit still, more with someone close by. */
  crownPay(c: CrownSpot): number {
    const seekers = this.crownSeekers(c);
    if (!seekers.length || this.crownLingers(c)) return 0;
    return this.pay.crown * (seekers.some((q) => within(q.pos, c.pos, CROWN_CLOSE)) ? CROWN_CLOSE_PAY : 1);
  }

  /** The crown falls: its wearer died, left the game or got on a bike. */
  private dropCrown(c: CrownSpot, p: Player | undefined) {
    if (p) {
      p.crown = null;
      c.pos = { ...p.pos };
    }
    c.wearer = null;
    c.glint = null;
    // Never out of reach: on dry land.
    if (this.world.blocked(c.pos)) c.pos = this.world.findLand(this.crownRng, c.pos, 0, 6);
    c.known = { pos: { ...c.pos }, at: this.time };
    this.log('crownDrop', p ? `${p.name} lost the crown` : 'The crown lies on the ground', 'info', p ? [p.id] : [], c.pos);
  }

  /** This crown is gone: a new one comes up somewhere else. */
  private endCrown(c: CrownSpot, p: Player | undefined) {
    if (p) p.crown = null;
    this.log('crownGone', 'The crown disappeared', 'info', p ? [p.id] : [], c.pos);
    Object.assign(c, { wearer: null, until: null, glint: null, nextAt: this.time + CROWN_GAP });
  }

  /** A new crown comes up, away from everyone: nobody gets it just because they happened to stand there. */
  private placeCrown(c: CrownSpot) {
    const living = this.players.filter((p) => !p.ghost);
    let best: Arena | null = null;
    let bestRoom = -1;
    for (let k = 0; k < 16 && bestRoom < CROWN_CLEAR; k++) {
      const a = this.findCrownSite(c.known.pos, 55, this.world.halfSize * 1.4, c);
      if (!a) break;
      const room = Math.min(CROWN_CLEAR, ...living.map((p) => dist(p.pos, a.center)));
      if (room > bestRoom) {
        bestRoom = room;
        best = a;
      }
    }
    best ??= this.findCrownSite(c.known.pos, 30, this.world.halfSize * 1.4, c);
    c.id = best?.id ?? this.nextArenaId++;
    c.pos = { ...(best?.center ?? c.known.pos) };
    c.known = { pos: { ...c.pos }, at: this.time };
    c.stay = { pos: { ...c.pos }, since: this.time };
    c.nextAt = null;
  }

  /** A place for a crown to come up: with places to hide around it, and apart from the other games. */
  private findCrownSite(near: Vec2, minDist: number, maxDist: number, self?: CrownSpot): Arena | null {
    for (let attempt = 0; attempt < 150; attempt++) {
      const a = this.world.findCrownSite(this.crownRng, near, minDist, maxDist, this.nextArenaId);
      if (!a) return null;
      if (this.crowns.some((h) => h !== self && dist(h.known.pos, a.center) < 2 * CROWN_ROOM + 15)) continue;
      if (this.fields.some((h) => dist(h.arena.center, a.center) < h.arena.radius + a.radius)) continue;
      if (this.ranges.some((r) => dist(r.arena.center, a.center) < (r.arena.radius + a.radius) * 0.65)) continue;
      // No totems where the game starts: a devil there would spoil a safe game.
      if (this.totems.some((t) => dist(t.pos, a.center) < a.radius + 6)) continue;
      if (this.shacks.some((t) => dist(t.pos, a.center) < 8)) continue;
      this.nextArenaId++;
      return a;
    }
    return null;
  }

  // ---- mushrooms --------------------------------------------------------------

  /** Rots the mushrooms nobody picked in time, clears away old ones, and lets a new one come up where nobody is. */
  private stepMushrooms() {
    const { time, mushrooms } = this;
    for (let i = mushrooms.length - 1; i >= 0; i--) {
      const m = mushrooms[i];
      if (m.state === 'growing' && time - m.grewAt >= MUSHROOM_SECONDS) {
        m.state = 'rotten';
        m.endedAt = time;
        this.nextMushroomAt = Math.max(this.nextMushroomAt, time + MUSHROOM_DELAY);
      } else if (m.state !== 'growing' && time - (m.endedAt ?? 0) > MUSHROOM_GONE_SECONDS) mushrooms.splice(i, 1);
    }
    if (time < this.nextMushroomAt || mushrooms.filter((m) => m.state === 'growing').length >= this.mushroomCount) return;
    const w = this.world;
    const living = this.players.filter((p) => !p.ghost).map((p) => p.pos);
    const avoid = mushrooms.filter((m) => m.state === 'growing').map((m) => m.pos);
    const pos = mushroomSite(this.mushroomRng, w.halfSize, (r, c, a, b) => w.findLand(r, c, a, b), (p) => !this.nearInteraction(p) && !this.inArena(p), living, avoid);
    if (!pos) return;
    mushrooms.push({ id: this.nextFlowerId++, pos, state: 'growing', grewAt: time, by: null, endedAt: null });
    // The next one waits a little, so they do not all come up together.
    this.nextMushroomAt = time + MUSHROOM_DELAY;
  }

  /** Several can be at the same mushroom: whoever finishes first has it. */
  private pickMushroom(p: Player, m: Mushroom, dt: number) {
    if (p.pickTarget !== m.id) p.pickProgress = 0;
    p.pickTarget = m.id;
    p.pickProgress += dt;
    if (p.pickProgress < MUSHROOM_PICK_TIME) return;
    m.state = 'picked';
    m.by = p.id;
    m.endedAt = this.time;
    p.pickTarget = null;
    p.pickProgress = 0;
    this.nextMushroomAt = Math.max(this.nextMushroomAt, this.time + MUSHROOM_DELAY);
    this.award(p, this.pay.mushroom);
    this.log('mushroom', `${p.name} found a mushroom (+${this.pay.mushroom})`, 'good', [p.id], m.pos);
  }

  // ---- the blooms ------------------------------------------------------------

  /** Moves the blooms on, withers the flowers they leave behind, and grows new ones on the ground they reach. */
  private stepBlooms() {
    const { time, flowers } = this;
    for (let i = flowers.length - 1; i >= 0; i--) {
      const f = flowers[i];
      if (f.state === 'growing') {
        const b = this.blooms.find((x) => x.id === f.bloomId);
        if (b && within(f.pos, bloomPos(b, time), BLOOM_RADIUS)) continue;
        f.state = 'withered';
        f.endedAt = time;
      } else if (time - (f.endedAt ?? 0) > (f.state === 'trampled' ? FLOWER_TRAMPLED_SECONDS : FLOWER_GONE_SECONDS)) flowers.splice(i, 1);
    }
    for (const b of this.blooms) {
      const toward = (away: Vec2) => dot(sub(b.to, b.from), away) < 0;
      if (
        time >= b.arrivesAt ||
        this.bloomsNear(b).some(toward) ||
        (time - b.leftAt >= BLOOM_GAME_TURN_SECONDS && this.gamesNear(b).some(toward))
      )
        this.sendBloom(b);
      // (Counting on from growsAt, not from now, keeps the pace the same at any step length.)
      // Where the front edge has no room (water, a boulder), nothing grows.
      for (; time >= b.growsAt; b.growsAt += FLOWER_GROW_SECONDS) this.growFlower(b, true);
    }
  }

  // ---- storms ----------------------------------------------------------------------

  /** A new storm here; it heads for `to`, if given, and wanders off from there. */
  addStorm(at: Vec2, to?: Vec2): Storm {
    const s: Storm = { id: this.storms.length + 1, from: { ...at }, to: { ...at }, leftAt: this.time, arrivesAt: this.time, nextAt: this.time + this.stormRng.range(STRIKE_EVERY_MIN, STRIKE_EVERY_MAX), strike: null };
    this.storms.push(s);
    if (to) {
      s.to = wrap(to);
      s.arrivesAt = this.time + dist(s.from, s.to) / STORM_SPEED;
    } else this.sendStorm(s);
    return s;
  }

  /** Under which storm a spot is, if any. */
  stormOver(pos: Vec2): Storm | undefined {
    return this.storms.find((s) => within(pos, stormPos(s, this.time), STORM_RADIUS));
  }

  /** The bolt about to land closest to a spot, if one lands within this distance of it. */
  strikeNear(pos: Vec2, within: number): { pos: Vec2; at: number } | undefined {
    let best: { pos: Vec2; at: number } | undefined;
    for (const s of this.storms) if (s.strike && dist(s.strike.pos, pos) <= within && (!best || dist(s.strike.pos, pos) < dist(best.pos, pos))) best = s.strike;
    return best;
  }

  /** The lightning rod that guards a building (a rod guards itself), if any: the nearest. */
  rodFor(x: Shack): Shack | undefined {
    let best: Shack | undefined;
    for (const r of this.shacks) if (r.kind === 'rod' && within(r.pos, x.pos, ROD_REACH) && (!best || dist(r.pos, x.pos) < dist(best.pos, x.pos))) best = r;
    return best;
  }

  /** Whether a storm reaches a lightning rod or anything it guards: then the storm is coming by it. */
  private stormAtRod(r: Shack): boolean {
    return this.storms.some((s) => dist(r.pos, stormPos(s, this.time)) <= STORM_RADIUS + ROD_REACH);
  }

  /**
   * A lightning rod is good for one storm: once one comes by, it is spent, and when that storm has gone it is gone too.
   * (Guests see a spent rod, but only the host takes it away.)
   */
  private stepRods() {
    for (const r of [...this.shacks]) {
      if (r.kind !== 'rod') continue;
      if (this.stormAtRod(r)) r.spent = true;
      else if (r.spent) {
        this.shacks.splice(this.shacks.indexOf(r), 1);
        const name = r.owner < 0 ? 'A lightning rod' : `${r.ownerName}'s lightning rod`;
        this.log('rodSpent', `${name} has had its storm`, 'info', [r.owner], r.pos);
      }
    }
  }

  private stepStorms() {
    const rng = this.stormRng;
    this.stepRods();
    this.stepGlass();
    for (const s of this.storms) {
      if (this.time >= s.arrivesAt) this.sendStorm(s);
      if (s.strike && this.time >= s.strike.at) {
        this.lightning(s.strike.pos);
        s.strike = null;
        s.nextAt = this.time + rng.range(STRIKE_EVERY_MIN, STRIKE_EVERY_MAX);
      }
      if (!s.strike && this.time >= s.nextAt) {
        const c = stormPos(s, this.time);
        // Mostly at someone or a shack under the cloud: the bolt lands where they will be if they keep going, so they
        // have to turn or stop to get away (which on the wet ground only sprint boots do quickly).
        const people = this.players.filter((p) => !p.ghost && within(p.pos, c, STORM_RADIUS)).map((p) => wrap(add(p.pos, scale(p.vel, STRIKE_WARNING * STRIKE_LEAD))));
        const under = this.shacks.filter((x) => within(x.pos, c, STORM_RADIUS));
        const waypoints = under.filter((x) => x.kind === 'waypoint');
        const marks = [...people, ...under.filter((x) => x.kind !== 'waypoint').map((x) => x.pos)];
        // All waypoints together count as one mark: otherwise a handful of them would keep the bolts off the shops for
        // far less than a lightning rod costs.
        if (waypoints.length) marks.push(rng.pick(waypoints).pos);
        let pos =
          marks.length && rng.next() < STRIKE_AIMED ? { ...marks[rng.int(0, marks.length)] } : wrap(add(c, scale(fromHeading(rng.range(0, Math.PI * 2)), STORM_RADIUS * Math.sqrt(rng.next()))));
        // A bolt that would hit a guarded building goes to its lightning rod instead: woe to whoever stands by the rod.
        const guarded = this.shacks.find((x) => within(x.pos, pos, STRIKE_RADIUS + shackRadius(x)) && this.rodFor(x));
        if (guarded) pos = { ...this.rodFor(guarded)!.pos };
        s.strike = { pos, at: this.time + STRIKE_WARNING };
      }
    }
  }

  /** A bolt lands: it kills the living close by (also the just revived), burns down the shacks it hits, and harms a zeppelin above. */
  private lightning(pos: Vec2) {
    this.log('lightning', 'Lightning struck', 'info', [], pos);
    for (const p of [...this.players]) if (!p.ghost && !this.aloft(p) && within(p.pos, pos, STRIKE_RADIUS)) this.kill(p, undefined, 'lightning');
    // (It protects whoever is aboard.)
    for (const z of [...this.zeppelins]) if (within(z.pos, pos, STRIKE_RADIUS + HULL_RADIUS)) this.hitZeppelin(z, ZEPPELIN_LIGHTNING, undefined, z.y + HULL_UP);
    for (const x of [...this.shacks]) if (within(x.pos, pos, STRIKE_RADIUS + shackRadius(x))) this.hitShack(x, undefined);
    if (!this.world.blocked(pos)) this.glass.push({ id: this.nextGlassId++, pos: { ...pos }, until: this.time + GLASS_SECONDS });
  }

  /** Crumbles old glass, and gives glass to the living who walk over it (on foot). */
  private stepGlass() {
    const { glass } = this;
    for (let i = glass.length - 1; i >= 0; i--) {
      const g = glass[i];
      if (g.until <= this.time) {
        glass.splice(i, 1);
        continue;
      }
      const p = this.players.find((q) => !q.ghost && !q.ride && within(q.pos, g.pos, GLASS_REACH));
      if (!p) continue;
      glass.splice(i, 1);
      this.award(p, this.pay.glass);
      this.log('glass', `${p.name} picked up lightning glass (+${this.pay.glass})`, 'good', [p.id], g.pos);
    }
  }

  /** Sends a storm from where it is to somewhere else, anywhere on the map. */
  private sendStorm(s: Storm) {
    const rng = this.stormRng;
    const from = stormPos(s, this.time);
    s.to = wrap(add(from, scale(fromHeading(rng.range(0, Math.PI * 2)), rng.range(STORM_LEG_MIN, STORM_LEG_MAX))));
    s.from = from;
    s.leftAt = this.time;
    s.arrivesAt = this.time + dist(s.from, s.to) / STORM_SPEED;
  }

  /** For each other bloom that is too close to this one: the direction away from it. */
  private bloomsNear(b: Bloom): Vec2[] {
    const at = bloomPos(b, this.time);
    return this.blooms
      .filter((o) => o !== b)
      .map((o) => sub(at, bloomPos(o, this.time)))
      .filter((d) => len(d) < BLOOM_GAP)
      .map(norm);
  }

  /** The games of the map that blooms keep away from. (Not the crowns: those go anywhere.) */
  private gameArenas(): Arena[] {
    return [...this.ranges, ...this.fields].map((g) => g.arena);
  }

  /** How much room a bloom with its middle here keeps from the nearest game (below 0: closer than BLOOM_GAME_GAP). */
  private gameRoom(c: Vec2): number {
    return this.gameArenas().reduce((m, a) => Math.min(m, dist(c, a.center) - a.radius - BLOOM_RADIUS - BLOOM_GAME_GAP), Infinity);
  }

  /** For each game too close to this bloom: the direction away from it. */
  private gamesNear(b: Bloom): Vec2[] {
    const at = bloomPos(b, this.time);
    return this.gameArenas()
      .filter((a) => dist(at, a.center) < a.radius + BLOOM_RADIUS + BLOOM_GAME_GAP)
      .map((a) => norm(sub(at, a.center)));
  }

  /** How far a trip goes through games: the room lacking, summed over points along the way. */
  private tripCrowding(from: Vec2, to: Vec2): number {
    let sum = 0;
    for (let k = 1; k <= 10; k++) sum += Math.max(0, -this.gameRoom(wrap(add(from, scale(sub(to, from), k / 10)))));
    return sum;
  }

  /**
   * Sends a bloom from where it is to its next place: away from blooms and games close by, not where another bloom
   * is headed, and of a few such places the one whose way there passes the fewest games.
   */
  private sendBloom(b: Bloom) {
    const from = bloomPos(b, this.time);
    const blooms = this.bloomsNear(b);
    const near = [...blooms, ...this.gamesNear(b)];
    const others = this.blooms.filter((o) => o !== b);
    const away = (dirs: Vec2[]) => (c: Vec2) => dirs.every((d) => dot(norm(sub(c, from)), d) > 0.2);
    const clear = away(near);
    const best = (minDist: number, ok: (c: Vec2) => boolean): Vec2 | undefined => {
      let pick: Vec2 | undefined;
      let worst = Infinity;
      for (let i = 0; i < 8 && worst > 0; i++) {
        const c = this.bloomSite(from, minDist, 140, ok);
        if (!c) break;
        const crowd = this.tripCrowding(from, c);
        if (crowd < worst) [pick, worst] = [c, crowd];
      }
      return pick;
    };
    b.to =
      best(60, (c) => clear(c) && others.every((o) => dist(o.to, c) >= BLOOM_GAP)) ??
      best(30, clear) ??
      // Hemmed in by games: at least away from the blooms.
      best(30, away(blooms)) ??
      // No good place that way: just move off.
      wrap(add(from, scale(norm((blooms.length ? blooms : near).reduce(add, v(0, 0))), 40)));
    b.from = from;
    b.leftAt = this.time;
    b.arrivesAt = this.time + Math.max(1, dist(b.from, b.to) / BLOOM_SPEED);
  }

  /** A good place for a bloom that also passes this test, if one is found. */
  private bloomSite(near: Vec2, minDist: number, maxDist: number, ok: (c: Vec2) => boolean): Vec2 | undefined {
    for (let attempt = 0; attempt < 40; attempt++) {
      const a = this.world.findArenaSite(this.bloomRng, near, minDist, maxDist, 0);
      if (!a) return undefined;
      if (ok(a.center)) return a.center;
    }
    return undefined;
  }

  /**
   * Grows one flower, hidden in a bush or in the open, if there is room: on the ground the front edge of the bloom reached
   * since the last one sprouted, or (as the game starts) anywhere in the bloom.
   */
  private growFlower(b: Bloom, atFront: boolean) {
    const rng = this.bloomRng;
    const c = bloomPos(b, this.time);
    const ahead = norm(sub(b.to, b.from));
    const step = BLOOM_SPEED * FLOWER_GROW_SECONDS;
    const others = this.growingFlowers();
    let pos: Vec2 | undefined;
    let hidden = false;
    // A bush counts as reached once its middle is a meter inside.
    const before = sub(c, scale(ahead, step));
    const bushes = this.world
      .bushesNear(c, BLOOM_RADIUS - 1)
      .filter((x) => !(atFront && within(x.pos, before, BLOOM_RADIUS - 1)) && !others.some((f) => dist(f.pos, x.pos) < x.radius));
    // (The front reaches a bush only now and then, so it hides a flower in each one it can.)
    if (bushes.length && (atFront || rng.next() < HIDDEN_FLOWER_SHARE)) {
      const bush = rng.pick(bushes);
      const at = wrap(add(bush.pos, scale(fromHeading(rng.range(0, Math.PI * 2)), rng.range(0, bush.radius * 0.4))));
      if (!this.world.blocked(at) && !this.nearInteraction(at)) {
        pos = at;
        hidden = true;
      }
    }
    const spot = () => {
      if (!atFront) return add(c, scale(fromHeading(rng.range(0, Math.PI * 2)), Math.sqrt(rng.next()) * (BLOOM_RADIUS - 1)));
      const side = rng.range(-1, 1) * (BLOOM_RADIUS - 1);
      const front = Math.sqrt(BLOOM_RADIUS ** 2 - side ** 2) - rng.next() * step;
      return add(c, add(scale(ahead, front), scale(v(-ahead.z, ahead.x), side)));
    };
    pos ??= this.openSpot(spot, others);
    if (!pos) return;
    this.flowers.push({ id: this.nextFlowerId++, bloomId: b.id, pos, hidden, color: rng.pick(FLOWER_COLORS), state: 'growing', by: null, endedAt: null });
  }

  /** Open ground among the spots it is given, if there is any (a bloom may be crossing a stream). */
  private openSpot(spot: () => Vec2, flowers: Flower[]): Vec2 | undefined {
    const w = this.world;
    for (let attempt = 0; attempt < 40; attempt++) {
      const p = wrap(spot());
      if (w.blocked(p) || w.obstaclesNear(p, 0.8).length > 0) continue;
      if (w.bushesNear(p, 2).some((b) => dist(b.pos, p) < b.radius + 0.6)) continue;
      if (flowers.some((f) => dist(f.pos, p) < 2.5) || this.nearInteraction(p)) continue;
      return p;
    }
    return undefined;
  }

  /** Whether E does something else here: no flowers grow right at a totem, a game's marker or a shack. */
  private nearInteraction(p: Vec2): boolean {
    const markers = this.fields.map((h) => h.arena.center);
    const totems = this.totems.filter((t) => !ghostOnly(t.kind)).map((t) => t.pos);
    return [...markers, ...totems, ...this.shacks.map((x) => x.pos)].some((m) => dist(m, p) < 4.5);
  }

  /** Whether a position is in any shoot area, or close to where a crown is. */
  inArena(p: Vec2) {
    return this.ranges.some((r) => insideArena(r.arena, p)) || this.crowns.some((c) => within(p, c.known.pos, CROWN_ROOM));
  }

  // ---- the pigeon shoots --------------------------------------------------------
  // A flock of pigeons sits in the trees of a hunt spot: no totem, no start. A hit, or a shot that only just misses,
  // scatters the pigeons around it (within SPOOK_RADIUS) up into the sky for a while; only shots let go right with it (a volley) can still hit. Pigeons in the sky cannot
  // be hit. Then they land in other trees close by. After a few minutes the flock flies off; then (or once it is
  // wiped out) a new flock comes to another spot, far away.

  /** A new flock settles in the trees of a hunt spot. */
  spawnFlock(spot: ShootSpot) {
    const id = this.nextGameId++;
    const w = this.world;
    const trees = w.treesNear(spot.arena.center, spot.arena.radius - 2).map((t) => w.trees.indexOf(t));
    const pigeonIds: number[] = [];
    if (trees.length) {
      // Spread over the trees around a middle one, a pigeon or two a tree.
      const perches = this.flockPerches(trees, this.flockMiddle(trees), PIGEONS_PER_SHOOT);
      for (const { tree, perch } of perches) {
        const c: Pigeon = {
          id: this.nextPigeonId++,
          gameId: id,
          state: 'perched',
          pos: perch.pos,
          y: perch.y,
          tree,
          from: perch,
          to: perch,
          flyStart: 0,
          flyEnd: 0,
          leaving: false,
          by: null,
          hitAt: 0,
        };
        this.pigeons.push(c);
        pigeonIds.push(c.id);
      }
    }
    spot.game = {
      id,
      arenaId: spot.arena.id,
      startedBy: -1,
      timeLeft: FLOCK_STAY * this.rng.range(0.75, 1.25),
      pigeonIds,
      trees,
      hits: {},
      earned: {},
      hit: 0,
      fled: 0,
      scatters: 0,
      scatterAt: -Infinity,
      leaving: false,
    };
    this.log('flock', 'A flock of pigeons landed in the trees', 'info', [], spot.arena.center);
  }

  /** The middle tree of a new flock: of a few picked at random, the one with the most trees around it. */
  private flockMiddle(trees: number[]): number {
    const w = this.world;
    let best = this.rng.pick(trees);
    let most = -1;
    for (let k = 0; k < 8; k++) {
      const t = this.rng.pick(trees);
      const n = trees.filter((o) => dist(w.trees[o].pos, w.trees[t].pos) <= FLOCK_SPREAD).length;
      if (n > most) [best, most] = [t, n];
    }
    return best;
  }

  /**
   * Perches for a flock: spread at random over the trees within FLOCK_SPREAD of a middle one, one pigeon a tree, then a
   * second (more only when there are too few trees; then the nearest trees beyond the spread too).
   */
  private flockPerches(trees: number[], middle: number, n: number): { tree: number; perch: Perch }[] {
    const w = this.world;
    const at = w.trees[middle].pos;
    const near = [...trees].sort((a, b) => dist(w.trees[a].pos, at) - dist(w.trees[b].pos, at));
    const within = near.filter((t) => dist(w.trees[t].pos, at) <= FLOCK_SPREAD);
    const pool = within.length * PIGEONS_PER_TREE >= n ? within : near.slice(0, Math.max(within.length, Math.ceil(n / PIGEONS_PER_TREE)));
    const order = [...pool];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.range(0, i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const out: { tree: number; perch: Perch }[] = [];
    for (let i = 0; out.length < n && order.length; i++) {
      const tree = order[i % order.length];
      out.push({ tree, perch: w.perchSpot(w.trees[tree], this.rng.range(0, Math.PI * 2)) });
    }
    return out;
  }

  private shootById(gameId: number): ShootGame | undefined {
    return this.ranges.find((r) => r.game?.id === gameId)?.game ?? undefined;
  }

  /** Whether a flock is in the sky right now (scattered, not yet landed). */
  inSky(g: ShootGame): boolean {
    return g.pigeonIds.some((id) => this.pigeon(id)?.state === 'sky');
  }


  /** The pigeons within SPOOK_RADIUS of a point fly up into the sky, from wherever each is: perched, or landing. Returns the id of this scatter (0: none went up). */
  private scatter(r: ShootSpot, cause: Player | undefined, near: Vec2): number {
    const g = r.game!;
    const spook = g.id * 1000 + g.scatters + 1;
    let n = 0;
    for (const id of g.pigeonIds) {
      const c = this.pigeon(id);
      if (!c || (c.state !== 'perched' && c.state !== 'flying') || c.leaving) continue;
      const here = pigeonAt(c, this.time);
      if (dist(here.pos, near) > SPOOK_RADIUS) continue;
      n++;
      if (c.state === 'flying') {
        const next = pigeonAt(c, this.time + 0.05).pos;
        c.drift = v(wrapDelta(next.x - here.pos.x) / 0.05, wrapDelta(next.z - here.pos.z) / 0.05);
      } else c.drift = undefined;
      c.state = 'sky';
      c.spook = spook;
      c.from = here;
      c.pos = here.pos;
      c.y = here.y;
      c.to = { pos: { ...r.arena.center }, y: this.world.groundAt(r.arena.center) + SKY_HEIGHT };
      c.flyStart = this.time;
      c.flyEnd = this.time + SKY_SECONDS;
    }
    if (n === 0) return 0;
    g.scatters++;
    g.scatterAt = this.time;
    this.log('flush', `${n} pigeon${n === 1 ? '' : 's'} flew up`, 'info', cause ? [cause.id] : [], near);
    return spook;
  }

  /** A pigeon in the sky lands again in a tree of its spot (the flock lands together, near one tree). */
  private land(g: ShootGame, pigeons: Pigeon[]) {
    if (!g.trees.length) return;
    // Each lands not far from where it sat, in a tree with room (so the flock stays spread out, not in one clump).
    const w = this.world;
    const taken = new Map<number, number>();
    for (const id of g.pigeonIds) {
      const o = this.pigeon(id);
      if (o && (o.state === 'perched' || (o.state === 'flying' && !o.leaving)) && o.tree >= 0) taken.set(o.tree, (taken.get(o.tree) ?? 0) + 1);
    }
    pigeons.forEach((c) => {
      const from = c.from.pos;
      const room = (t: number) => (taken.get(t) ?? 0) < PIGEONS_PER_TREE;
      const near = g.trees.filter((t) => room(t) && dist(w.trees[t].pos, from) <= LAND_NEAR);
      const tree = near.length
        ? this.rng.pick(near)
        : [...g.trees].sort((a, b) => (room(b) ? 1 : 0) - (room(a) ? 1 : 0) || dist(w.trees[a].pos, from) - dist(w.trees[b].pos, from))[0];
      taken.set(tree, (taken.get(tree) ?? 0) + 1);
      const perch = w.perchSpot(w.trees[tree], this.rng.range(0, Math.PI * 2));
      const here = pigeonAt(c, this.time);
      c.state = 'flying';
      c.tree = tree;
      c.from = here;
      c.to = perch;
      c.flyStart = this.time;
      c.flyEnd = this.time + Math.max(1.2, Math.hypot(dist(here.pos, perch.pos), here.y - perch.y) / PIGEON_SPEED);
    });
  }

  /** The flock flies off for good, every pigeon from where it is. */
  private flyOff(g: ShootGame) {
    g.leaving = true;
    const r = this.ranges.find((x) => x.game === g);
    const away = fromHeading(this.rng.range(0, Math.PI * 2));
    for (const id of g.pigeonIds) {
      const c = this.pigeon(id);
      if (!c || c.state === 'hit' || c.state === 'fled') continue;
      const here = pigeonAt(c, this.time);
      c.state = 'flying';
      c.leaving = true;
      c.from = here;
      c.to = { pos: wrap(add(r ? r.arena.center : here.pos, scale(away, 90))), y: here.y + 25 };
      c.flyStart = this.time;
      c.flyEnd = this.time + 6;
    }
    this.log('flockGone', 'A flock of pigeons flew off', 'info', [], r?.arena.center);
  }

  /** Moves pigeons along: flights land or leave, and a flock whose time in the sky is up lands (or flies off). */
  private stepPigeons() {
    const landing = new Map<ShootGame, Pigeon[]>();
    for (const c of this.pigeons) {
      if (c.state === 'sky') {
        if (this.time < c.flyEnd) {
          const at = pigeonAt(c, this.time);
          c.pos = at.pos;
          c.y = at.y;
          continue;
        }
        const g = this.shootById(c.gameId);
        if (g) landing.set(g, [...(landing.get(g) ?? []), c]);
        continue;
      }
      if (c.state !== 'flying') continue;
      if (this.time < c.flyEnd) {
        const at = pigeonAt(c, this.time);
        c.pos = at.pos;
        c.y = at.y;
        continue;
      }
      if (c.leaving) {
        c.state = 'fled';
        const g = this.shootById(c.gameId);
        if (g) g.fled++;
      } else {
        c.state = 'perched';
        c.pos = { ...c.to.pos };
        c.y = c.to.y;
      }
    }
    for (const [g, pigeons] of landing) {
      if (this.flockDone(g)) this.flyOff(g);
      else this.land(g, pigeons);
    }
  }

  /** Whether a flock's time at this spot is up. */
  private flockDone(g: ShootGame): boolean {
    return g.timeLeft <= 0;
  }

  /** Sprinting near the flock, or walking right under its tree, scatters it (with no volley to go with it). */
  private startlePigeons() {
    for (const r of this.ranges) {
      const g = r.game;
      if (!g || g.leaving) continue;
      for (const p of this.players) {
        if (p.ghost || dist(p.pos, r.arena.center) > r.arena.radius + STARTLE_SPRINT) continue;
        const reach = this.isRushing(p) ? STARTLE_SPRINT : len(p.vel) > 1.5 ? STARTLE_WALK : 1.2;
        const startled = g.pigeonIds.map((id) => this.pigeon(id)).find((c) => c?.state === 'perched' && dist(c.pos, p.pos) <= reach);
        // The one it startled, and those sitting near it.
        if (startled && this.scatter(r, p, startled.pos) > 0) this.log('flush', `${p.name} startled the pigeons`, 'info', [p.id], p.pos);
      }
    }
  }

  /**
   * A shot hit a pigeon of this flock, or only just missed one: the pigeons around it go up. Every other shot still in the air
   * that was let go within the volley window of this one (shooters who let go together) may still hit a pigeon as it
   * takes off.
   */
  private shotScatters(a: Arrow, gameId: number) {
    const r = this.ranges.find((x) => x.game?.id === gameId);
    const g = r?.game;
    if (!r || !g || g.leaving) return;
    const spook = this.scatter(r, this.player(a.owner), a.pos);
    if (!spook) return;
    const at = a.firedAt ?? this.time;
    // (This shot too: brushing past one pigeon, it may still hit the next as it takes off.)
    for (const b of this.arrows) {
      if (Math.abs((b.firedAt ?? -Infinity) - at) <= VOLLEY_WINDOW + 1e-6) b.volleys = [...(b.volleys ?? []), spook];
    }
  }

  /**
   * A shot in flight: hits a pigeon it touches (in the sky only a volley shot can, as it takes off), and scatters the
   * flock with a hit or a near miss. A shot further off leaves them be.
   */
  private shotNearPigeons(a: Arrow): boolean {
    let near: number | undefined;
    for (const c of this.pigeons) {
      // In the sky only a volley shot can hit it, while it takes off.
      if (c.state !== 'perched' && c.state !== 'flying' && !(c.state === 'sky' && c.spook !== undefined && !!a.volleys?.includes(c.spook))) continue;
      if (Math.abs(wrapDelta(c.pos.x - a.pos.x)) > NEAR_MISS || Math.abs(wrapDelta(c.pos.z - a.pos.z)) > NEAR_MISS) continue;
      const d = Math.hypot(dist(c.pos, a.pos), c.y - a.y);
      // (Taking off, it is a little off where it sat when the stone was aimed: a volley stone close by still counts.)
      const radius = c.state === 'sky' ? PIGEON_HIT_RADIUS * VOLLEY_REACH : PIGEON_HIT_RADIUS;
      if (d <= radius) {
        const gameId = c.gameId;
        this.hitPigeon(c, this.player(a.owner));
        this.shotScatters(a, gameId);
        return true;
      }
      if (d <= NEAR_MISS && c.state !== 'sky' && !c.leaving) near = c.gameId;
    }
    if (near !== undefined) this.shotScatters(a, near);
    return false;
  }

  private hitPigeon(c: Pigeon, by: Player | undefined) {
    const flying = c.state === 'flying';
    c.state = 'hit';
    c.hitAt = this.time;
    c.by = by?.id ?? null;
    const g = this.shootById(c.gameId);
    let bonus = '';
    if (by) {
      const pay = flying ? this.pay.flyingPigeon : this.pay.pigeon;
      this.award(by, pay);
      by.stats.pigeons++;
      bonus = ` (+${pay})`;
      if (g) {
        g.hits[by.id] = (g.hits[by.id] ?? 0) + 1;
        g.earned[by.id] = (g.earned[by.id] ?? 0) + pay;
      }
    }
    if (g) g.hit++;
    this.log('pigeon', `${by ? by.name : 'Someone'} hit a ${flying ? 'flying ' : ''}pigeon${bonus}`, 'good', by ? [by.id] : [], c.pos, c.y);
  }

  /** A hunt spot: a new flock comes when it is time; a flock that is done flies off; an empty one is over. */
  private updateShoot(r: ShootSpot, dt: number) {
    const g = r.game;
    if (!g) {
      if (this.time >= r.freeAt) this.spawnFlock(r);
      return;
    }
    g.timeLeft -= dt;
    const remaining = g.pigeonIds.some((id) => {
      const c = this.pigeon(id);
      return !!c && c.state !== 'hit' && c.state !== 'fled';
    });
    if (!remaining) this.endShoot(r, g.leaving ? 'time' : 'cleared');
    else if (!g.leaving && !this.inSky(g) && this.flockDone(g)) this.flyOff(g);
  }

  /** A flock is gone (wiped out, or flown off): a new one comes to another spot, far away, a little later. */
  endShoot(r: ShootSpot, reason: EndReason) {
    const g = r.game;
    if (!g) return;
    this.results.push({
      sport: 'pigeons',
      gameId: g.id,
      arenaId: r.arena.id,
      center: { ...r.arena.center },
      startedBy: g.startedBy,
      picks: { ...g.hits },
      earned: { ...g.earned },
      picked: g.hit,
      trampled: g.fled,
      reason,
      endedAt: this.time,
    });
    r.game = null;
    r.freeAt = this.time + FLOCK_GAP;
    for (let i = this.pigeons.length - 1; i >= 0; i--) {
      if (this.pigeons[i].gameId === g.id) this.pigeons.splice(i, 1);
    }
    const best = Object.entries(g.hits).sort((a, b) => b[1] - a[1])[0];
    const top = best ? this.player(Number(best[0])) : undefined;
    this.log(
      'end',
      `${reason === 'cleared' ? 'A flock of pigeons was wiped out' : 'A flock of pigeons is gone'}: ${g.hit} hit` + (top ? `. Best shot: ${top.name} (${best[1]})` : ''),
      'info',
      Object.keys(g.hits).map(Number),
      r.arena.center,
    );
    this.duelHands();
    this.moveRange(r);
  }

  /** A hunt spot moves to another patch of trees, far away, for the next flock. */
  moveRange(r: ShootSpot) {
    const from = r.arena;
    // (The map wraps around: further than half of it across would come back closer.)
    const far = this.world.halfSize * Math.SQRT2;
    const next = this.findShootSite(from.center, FLOCK_MOVE_MIN, far, r) ?? this.findShootSite(from.center, 40, far, r);
    if (!next) return;
    r.arena = next;
    for (const t of this.totems) {
      if (dist(t.pos, next.center) < next.radius * 0.6) t.pos = this.findTotemSpot();
    }
  }

  /**
   * A site for a hunt spot that keeps its distance from other game spots: of a few that would do, the one furthest
   * from the blooms (blooms keep away from games; a flock moving on should not settle on top of one either).
   */
  private findShootSite(near: Vec2, minDist: number, maxDist: number, self?: ShootSpot): Arena | null {
    let best: Arena | null = null;
    let bestRoom = -Infinity;
    let found = 0;
    for (let attempt = 0; attempt < 240 && found < 30; attempt++) {
      const a = this.world.findShootSite(this.rng, near, minDist, maxDist, this.nextArenaId);
      if (!a) break;
      if (dist(a.center, near) < minDist) continue;
      if (this.shackNear(a.center, SHACK_GAP)) continue;
      if (this.ranges.some((r) => r !== self && dist(r.arena.center, a.center) < r.arena.radius + a.radius + 15)) continue;
      // A hunt needs trees and a keep-up field is open grass, so they barely overlap; keep the markers apart.
      if (this.fields.some((f) => dist(f.arena.center, a.center) < 15)) continue;
      if (this.crowns.some((h) => dist(h.known.pos, a.center) < (CROWN_ROOM + a.radius) * 0.65)) continue;
      found++;
      const room = Math.min(Infinity, ...this.blooms.map((b) => dist(bloomPos(b, this.time), a.center) - a.radius));
      if (room > bestRoom) {
        bestRoom = room;
        best = a;
      }
      if (!this.blooms.length) break;
    }
    if (best) this.nextArenaId++;
    return best;
  }
}


/**
 * The totems someone has found: seen with their own eyes or reached with the finding
 * spell. A remembered totem is forgotten when you come back and it is no longer there.
 * The map (for humans) and the bots' choices both use this, so nobody knows more than
 * they found.
 */
export class TotemMemory {
  readonly known = new Map<number, { kind: TotemKind; pos: Vec2 }>();

  /** Looks around; returns the totems found just now. */
  update(sim: Sim, p: Player): Totem[] {
    const found: Totem[] = [];
    for (const t of sim.totems) {
      if (!sim.canSeeTotem(p, t)) continue;
      const k = this.known.get(t.id);
      if (!k || dist(k.pos, t.pos) > 0.5) {
        found.push(t);
        this.known.set(t.id, { kind: t.kind, pos: { ...t.pos } });
      }
    }
    const look = totemSightRange(p.skills) * 0.8;
    for (const [id, k] of this.known) {
      if (dist(p.pos, k.pos) > look) continue;
      const t = sim.totems.find((x) => x.id === id);
      if (!t || t.readyAt > sim.time || dist(t.pos, k.pos) > 0.5) this.known.delete(id);
    }
    return found;
  }
}
