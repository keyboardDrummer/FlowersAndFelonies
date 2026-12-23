/**
 * The game manual: abilities, keys, the games and the scoring. Numbers come
 * straight from the rules, so the manual stays right when they are tuned.
 */
import { REBUILD_WAIT } from './sim/ai';
import { ZEPPELIN_HP, ZEPPELIN_LADDER_SECONDS, ZEPPELIN_LIGHTNING, ZEPPELIN_PRICE, ZEPPELIN_SEATS, ZEPPELIN_SECONDS, ZEPPELIN_TOP } from './sim/zeppelin';
import { BIKE_OFF_SECONDS, BIKE_ON_SECONDS, BIKE_PRICE, BIKE_SECONDS, BIKE_TOP } from './sim/bike';
import { BOOT_LIFE, BOOT_WORN_SECONDS, PLAIN_REGEN, PLAIN_STAMINA, QUIET_COST, QUIET_REGEN, RUNNER_REGEN, SKATE_RAMP, SKATE_START, SKATE_TOP, WINDED_SPEED, bootSpec } from './sim/boots';
import { PRICE_BASE, PRICE_OWNED_GROWTH, PRICE_TIER_GROWTH } from './sim/cosmetics';
import { BASH_DELAY, BLOCK_COOLDOWN, BLOCK_TIME, DROPPED_SECONDS, SHIELD_SPEED, SWORD_SHIELD_LOWER, STUN_IMMUNE, STUN_SECONDS, WEAPONS, WEAPON_LIFE, WEAPON_SURVIVAL } from './sim/weapons';
import { FINISHES, MONUMENT_HITS, MONUMENT_MAX, MONUMENT_MIN, MONUMENT_TEXT_MAX, POSES, monumentCost, monumentHp } from './sim/monuments';
import { CONTRACTS_EACH, CONTRACT_MAX_LIMIT, CONTRACT_MAX_MINUTES, CONTRACT_RANGE, MARK_RANGE } from './sim/contracts';
import { ROAD_MAX, ROAD_METER_COST, ROAD_SPEED } from './sim/roads';
import { COINS_PER_SHACK, COINS_PER_WAYPOINT, ROD_COST, ROD_GAP, ROD_REACH, SHACKS, SHACK_COST, SHACK_GAP, SHACK_HP, SHACK_SHARE, TELEPORTER_COST, TELEPORT_SECONDS, WAYPOINT_COST, WEAPON_SHARE, shackFor } from './sim/shacks';
import {
  BALL_DISPENSE_DELAY,
  BALL_PASS_DIST,
  BALL_RESERVE,
  BOW_DRAW,
  SLING_DRAW,
  FLOWER_GUIDE_SECONDS,
  FLOWER_GROW_SECONDS,
  FLOWER_RITUAL_SECONDS,
  COMPASS_RITUAL_SECONDS,
  DEVIL_COMPASS_SECONDS,
  DEVIL_RITUAL_SECONDS,
  DEVIL_WARN_RANGE,
  DUEL_COMPASS_SECONDS,
  DUEL_RITUAL_SECONDS,
  DUEL_SECONDS,
  DUEL_STAKE,
  SURVIVAL_BOUNTY,
  SURVIVAL_GATHER_SECONDS,
  SURVIVAL_PAY,
  SURVIVAL_PAY_INTERVAL,
  SURVIVAL_RANGE,
  SURVIVAL_REVEAL_INTERVAL,
  SURVIVAL_REVEAL_SECONDS,
  SURVIVAL_SECONDS,
  BLOOM_RADIUS,
  BLOOM_SPEED,
  JUMP_HEIGHT,
  MAX_STREAK_MULTIPLIER,
  PICK_TIME,
  PIGEONS_PER_SHOOT,
  COINS_PER_DEVIL,
  COINS_PER_FLOWER,
  COINS_PER_FLYING_PIGEON,
  COINS_PER_KILL,
  COINS_PER_PASS,
  COINS_PER_PIGEON,
  ANGEL_QUEST_SECONDS,
  DEVIL_QUEST_SECONDS,
  QUEST_TOTEM_RESPAWN,
  REVENGE_COMPASS_SECONDS,
  REVENGE_REWARD,
  REVENGE_SECONDS,
  REVIVE_SAFE_SECONDS,
  SNEAK_WIDTH_BUSH,
  SNEAK_WIDTH_MOVING,
  SNEAK_WIDTH_STILL,
  SNEAK_WIDTH_TREE,
  SPOT_GRACE,
  SPOT_RANGE,
  SPOT_SECONDS,
  SNEAK_SPEED,
  FLOCK_GAP,
  FLOCK_MOVE_MIN,
  FLOCK_STAY,
  SKY_SECONDS,
  VOLLEY_WINDOW,
  NEAR_MISS,
  SPOOK_RADIUS,
  FLOCK_SPREAD,
  STEAL_COOLDOWN,
  STEAL_MAX,
  STEAL_MIN,
  STEAL_NOTICE_SECONDS,
  STEAL_SECONDS,
  STEAL_SHARE,
  STARTLE_SPRINT,
  STARTLE_WALK,
  SWORD_WINDUP,
} from './sim/sim';
import {
  MAX_RANK,
  SENSE_COST,
  SKILL_BUDGET,
  SEEK_ARRIVE,
  Skills,
  WALK_SPEED,
  hiddenSightRange,
  pigeonSightRange,
  seekDuration,
  friendSenseDuration,
  senseMax,
  senseRegen,
  sightFactor,
  sightRange,
  sprintSpeed,
  staminaMax,
  totemSightRange,
} from './sim/skills';

import { releaseNotesHtml } from './version';
import { GameType, ZONES } from './sim/zones';
import { EMOTES } from './sim/emotes';
import { COINS_PER_DEER, DEER_ALARM, DEER_AWARE, DEER_BLIND, DEER_RUN, DEER_SIGHT, DEER_TOUCH, HERD_DELAY, HERD_SIZE, POINT_BLANK, POINT_BLANK_CALM, deerSightRange } from './sim/herding';
import { COINS_PER_CROWN, CROWN_CLOSE, CROWN_CLOSE_PAY, CROWN_DASH, CROWN_GLINT_EVERY, CROWN_GLINT_MIN, CROWN_HUNT, CROWN_LINGER, CROWN_PAY_SECONDS, CROWN_SPOT_SECONDS, CROWN_STAY, CROWN_VEIL } from './sim/crown';
import { COINS_PER_MUSHROOM, MUSHROOM_DELAY, MUSHROOM_PICK_TIME, MUSHROOM_SECONDS, mushroomSightRange } from './sim/mushrooms';
import { BLIND_SPOT_ANGLE } from './sim/constants';
import { COINS_PER_GLASS, DRY_GRIP, GLASS_SECONDS, STRIKE_RADIUS, STRIKE_WARNING, WET_GRIP } from './sim/storm';

const r1 = (n: number) => (Math.round(n * 10) / 10).toString();
const r2 = (n: number) => (Math.round(n * 100) / 100).toString();
const pct = (f: number) => `${Math.round(f * 100)}%`;
const at = (rank: number): Skills => ({ sight: rank, sixthSense: rank, running: rank });
/** A table row with a skill's effect at rank 0, 4 and the maximum rank. */
const rankRow = (what: string, f: (s: Skills) => number, unit: string, round = r1) =>
  `<tr><td>${what}</td>${[0, 4, MAX_RANK].map((r) => `<td>${round(f(at(r)))} ${unit}</td>`).join('')}</tr>`;
const dot = (kind: string) => `<span class="mc ${kind}"></span>`;

const degrees = (rad: number) => {
  const d = (rad * 180) / Math.PI;
  return d >= 10 ? Math.round(d).toString() : r1(d);
};

/** The four ways of hiding, widest band first, with their colours in the pictures. */
const SNEAK_BANDS = [
  { label: 'Moving', width: SNEAK_WIDTH_MOVING, color: '#f2c14e' },
  { label: 'Lying still', width: SNEAK_WIDTH_STILL, color: '#9bc46a' },
  { label: 'By a tree', width: SNEAK_WIDTH_TREE, color: '#5e9a48' },
  { label: 'In a bush', width: SNEAK_WIDTH_BUSH, color: '#2f6b35' },
];

/** Seen from above: the watcher, the middle of its view, and the band for each way of hiding. */
function sneakBands(): string {
  const m = 24; // pixels per meter
  const x0 = 46;
  const y0 = 120;
  const len = 24; // meters shown
  const x = (d: number) => x0 + d * m;
  const bands = SNEAK_BANDS.map(
    (b) => `<rect x="${x0}" y="${y0 - b.width * m}" width="${len * m}" height="${2 * b.width * m}" fill="${b.color}" opacity="0.55"/>`,
  ).join('');
  const ticks = [5, 10, 15, 20]
    .map((d) => `<line x1="${x(d)}" y1="${y0 + 66}" x2="${x(d)}" y2="${y0 + 72}" stroke="#776"/><text x="${x(d)}" y="${y0 + 86}" text-anchor="middle">${d} m</text>`)
    .join('');
  // A sneaker lying still, inside its band far off (found), and one moving, outside its band close by (not found).
  const found = { d: 18, off: SNEAK_WIDTH_STILL * 0.5 };
  const missed = { d: 7.5, off: SNEAK_WIDTH_MOVING + 0.4 };
  // The angle of the widest band, near and far.
  const ray = (d: number) => `<line x1="${x0}" y1="${y0}" x2="${x(d)}" y2="${y0 - SNEAK_WIDTH_MOVING * m}" stroke="#555" stroke-dasharray="3 3"/>`;
  const legend = SNEAK_BANDS.map(
    (b, i) => `<rect x="${x0 + i * 132}" y="8" width="12" height="12" fill="${b.color}" opacity="0.8"/><text x="${x0 + i * 132 + 17}" y="18">${b.label}: ${b.width} m</text>`,
  ).join('');
  return `<svg class="manual-figure" viewBox="0 0 640 220" role="img" aria-label="The band along the middle of someone's view, for each way of hiding">
    ${legend}
    ${bands}
    <line x1="${x0}" y1="${y0}" x2="${x(len)}" y2="${y0}" stroke="#333" stroke-width="1.5"/>
    <text x="${x(len) - 2}" y="${y0 - 4}" text-anchor="end" font-style="italic">middle of their view</text>
    ${ray(3)}${ray(20)}
    <text x="${x(3) + 4}" y="${y0 - SNEAK_WIDTH_MOVING * m - 4}">±${degrees(Math.atan(SNEAK_WIDTH_MOVING / 3))}° at 3 m</text>
    <text x="${x(20) - 4}" y="${y0 - SNEAK_WIDTH_MOVING * m - 4}" text-anchor="end">±${degrees(Math.atan(SNEAK_WIDTH_MOVING / 20))}° at 20 m</text>
    <circle cx="${x0}" cy="${y0}" r="9" fill="#b43c78"/><polygon points="${x0 + 9},${y0 - 5} ${x0 + 17},${y0} ${x0 + 9},${y0 + 5}" fill="#b43c78"/>
    <text x="${x0}" y="${y0 + 26}" text-anchor="middle">watcher</text>
    <circle cx="${x(found.d)}" cy="${y0 - found.off * m}" r="6" fill="#fff" stroke="#b43c78" stroke-width="2.5"/>
    <text x="${x(found.d)}" y="${y0 + 58}" text-anchor="middle">lying still, inside its band: found</text>
    <line x1="${x(found.d)}" y1="${y0 - found.off * m + 7}" x2="${x(found.d)}" y2="${y0 + 46}" stroke="#b43c78" stroke-dasharray="2 2"/>
    <circle cx="${x(missed.d)}" cy="${y0 + missed.off * m}" r="6" fill="#fff" stroke="#999" stroke-width="2.5" stroke-dasharray="3 2"/>
    <text x="${x(missed.d) + 10}" y="${y0 + missed.off * m + 4}">moving, but outside: not found</text>
    ${ticks}
  </svg>`;
}

/** What the watcher sees of a sneaker over time, while looking at them and after looking away. */
function sneakTimeline(): string {
  const s = 70; // pixels per second
  const x0 = 20;
  const look = SPOT_SECONDS + 2; // keeps looking a while after spotting
  const xSpot = x0 + SPOT_SECONDS * s;
  const xAway = x0 + look * s;
  const xGone = xAway + SPOT_GRACE * s;
  return `<svg class="manual-figure" viewBox="0 0 640 96" role="img" aria-label="Fading in while looked at, spotted after ${SPOT_SECONDS} seconds">
    <defs><linearGradient id="fade-in" x1="0" x2="1"><stop offset="0" stop-color="#b43c78" stop-opacity="0"/><stop offset="1" stop-color="#b43c78" stop-opacity="0.45"/></linearGradient></defs>
    <rect x="${x0}" y="24" width="${xSpot - x0}" height="22" fill="url(#fade-in)" stroke="#b43c78"/>
    <rect x="${xSpot}" y="24" width="${xGone - xSpot}" height="22" fill="#b43c78" opacity="0.8"/>
    <text x="${(x0 + xSpot) / 2}" y="16" text-anchor="middle">looking: fades in</text>
    <text x="${(xSpot + xAway) / 2}" y="16" text-anchor="middle">spotted</text>
    <text x="${(xAway + xGone) / 2}" y="16" text-anchor="middle">${SPOT_GRACE} s more</text>
    <line x1="${xSpot}" y1="20" x2="${xSpot}" y2="62" stroke="#333"/>
    <line x1="${xAway}" y1="20" x2="${xAway}" y2="62" stroke="#333" stroke-dasharray="3 3"/>
    <text x="${x0}" y="78">starts looking</text>
    <text x="${xSpot}" y="78" text-anchor="middle">${SPOT_SECONDS} s</text>
    <text x="${xAway}" y="78" text-anchor="middle">looks away</text>
    <text x="${xGone + 6}" y="40">gone</text>
  </svg>`;
}

/** The types of games, and the ones there are of each. */
const GAME_TYPES: [GameType, string, string][] = [
  ['soloSafe', 'Solo, safe', 'flower hunt, pigeon shoot'],
  ['cooperativeSafe', 'Cooperative, safe', 'keep-up, herding'],
  ['competitiveSafe', 'Competitive, safe', 'hidden crown, mushrooms'],
  ['competitiveRisky', 'Competitive, risky', 'pickpocketing: what a thief takes'],
  ['competitiveDangerous', 'Competitive, dangerous', 'devil, angel and survival quests, duels'],
];

export const MANUAL_SECTIONS: { id: string; title: string; html: () => string }[] = [
  {
    id: 'basics',
    title: 'Basics',
    html: () => `
      <p>Flowers &amp; Felonies is one big landscape full of small games that everyone plays at the same time. You walk from
      game to game: <b>flower hunts</b>, <b>pigeon shoots</b>, <b>hidden crowns</b> and <b>keep-up fields</b>, chase <b>mushrooms</b>, herd <b>deer</b>, plus <b>totems</b> that hand out
      quests to fight or to stop fights. AI players play by the same rules as you and fill the free places.
      They only attack when a kill pays them coins: on a devil's or angel's quest, in a duel or a revenge, or for a survivor's bounty. One exception: an armed lone wolf kills you when you crowd it (see <i>Flower hunt</i>).</p>
      <p>There are no teams: everyone plays for themselves. Your goal is to earn <b>coins</b> (◉). They are your score: they show on your
      name tag and on the leaderboard, and whatever you buy comes off them.</p>
      <h4>Public or private</h4>
      <ul>
        <li><b>Public game</b>: everyone who picks it plays together, with AI players filling the places humans do not take.</li>
        <li><b>Private game</b>: alone, with as many AI players as you like, or with friends: click <b>Invite friends</b>
        (bottom right) and send them the link.</li>
      </ul>
      <h4>Finding your way</h4>
      <ul>
        <li>Game spots are on your map. Totems are not: they are hidden around the land, and you have to find them
        (or sense them, see <i>Quests</i>). Once found, a totem stays on your map until you come back and it has moved.</li>
        <li>After a game ends, its spot moves somewhere else.</li>
        <li>Streams, of water or lava, can only be crossed at bridges, and hills slow you down.</li>
        <li>The world has no edge: walk off one side and you come back in on the other.</li>
      </ul>
      <h4>Reading the screen</h4>
      <ul>
        <li><b>Top middle</b>: what you are doing, the time left, and where to go next.</li>
        <li><b>Top right</b>: the leaderboard, by coins.</li>
        <li><b>Bottom left</b>: your stamina and Sixth sense bars, and your coins.</li>
        <li><b>Bottom right</b>: the minimap, north up. Hold <kbd>Tab</kbd> for the whole map.</li>
      </ul>
      <h4>Map colours</h4>
      <ul class="legend">
        <li>${dot('running')}Flowers: only the ones you can see right now, as small dots. Their blooms are not on the map</li>
        <li>${dot('mushroom')}Mushroom: only while you can see it</li>
        <li>${dot('deer')}Deer: only while you can see them</li>
        <li>${dot('shooting')}Pigeon shoot: where a flock of pigeons is now</li>
        <li>${dot('crown')}Hidden crown: where it lies, or where it was taken or last glinted, fading as that gets older</li>
        <li>${dot('keepup')}Keep-up field: violet post with a ball on top</li>
        <li>${dot('devil')}Devil totem ${dot('angel')}Angel totem ${dot('survival')}Survival totem ${dot('revive')}Revival totem (ghosts only) ${dot('judge')}Judge totem (ghosts only)</li>
        <li>Shacks, as little houses: ${dot('smithy')}smithy ${dot('bowyer')}bowyer ${dot('cobbler')}cobbler ${dot('vehicles')}vehicle shop (the living only) ${dot('shop')}market (with a gold coin; ghosts see it too); a white rim means you built it</li>
        <li>Zeppelins, as little airships in their owner's colour, wherever they are; a white rim means it is yours</li>
        <li>${dot('monument')}Monuments, as little statues in the colour of what they are made of (the living only)</li>
        <li>An orange ring: a survivor (your own group always, others while they light up)</li>
      </ul>`,
  },
  {
    id: 'zones',
    title: 'Zones',
    html: () => `
      <p>There are three zones. Each is a world of its own: you choose one on the start screen, for a public and for a private game.
      More risk, more reward: the further you dare to go, the more the same game pays.</p>
      ${ZONES.map((z) => `<h4>${z.name}</h4><p>${z.blurb} <b>${z.danger}.</b></p>`).join('')}
      <h4>What games pay</h4>
      <table class="ranks-table">
        <tr><th></th>${ZONES.map((z) => `<th>${z.name}</th>`).join('')}</tr>
        ${GAME_TYPES.map(
          ([type, label, games]) =>
            `<tr><td>${label} <small>(${games})</small></td>${ZONES.map((z) => `<td>×${z.multiplier[type]}</td>`).join('')}</tr>`,
        ).join('')}
      </table>
      <p>This manual gives the pay at ×1. Bringing down a shack pays the same everywhere. The start zone has no devil, angel or survival totems. It is a smaller map (260 × 260 m instead of 320 × 320 m), with three blooms, three pigeon shoots, three keep-up fields, two hidden crowns and two herds of deer.</p>
      <h4>No zone is a safe zone</h4>
      <p>Anyone can attack anyone, in every zone. What differs is whether it is worth it, and how well you can see it coming.</p>
      <ul>
        <li><b>Coming back</b>: a revival totem is about ${ZONES.map((z) => `${z.reviveDistance} m (${z.name})`).join(', ')} away.</li>
        <li><b>Shacks</b>: as long as no player has a shack of some kind, a neutral one stands somewhere. It goes once a player builds one.</li>
        <li><b>Storms</b>: gray clouds drift over the land, slower than you walk: two in the start zone, one in the average zone, none in Frozen Hell. Every few seconds a glowing
        circle marks where a cloud's next bolt lands, often on someone or a shack under it: aimed at someone, it lands where they would be if they kept going.
        ${r1(STRIKE_WARNING)} s later the bolt kills whoever is still within ${r1(STRIKE_RADIUS)} m of the mark (not ghosts), and burns down a shack in one go.
        Under the cloud the ground is wet: you slide, and speed up, stop and turn ${r1(DRY_GRIP / WET_GRIP)} times slower than on dry ground.
        Only <b>sprint boots</b> keep their grip, so only they let you dart out of a circle in time. Each bolt leaves a piece of
        <b>lightning glass</b> where it lands: walk over it for ◉ ${COINS_PER_GLASS}, before it crumbles ${r1(GLASS_SECONDS)} s later.
        A <b>lightning rod</b> saves the shacks around it from one storm (see <i>Shacks</i>).</li>
        <li><b>The land</b>: open and gentle at the start; steep, densely wooded and with few bridges in Frozen Hell, where the streams are lava.</li>
      </ul>`,
  },
  {
    id: 'keys',
    title: 'Keys',
    html: () => `
      <table class="keys">
        <tr><td><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></td><td>Move, relative to the camera. You always face where the camera looks, so <kbd>S</kbd> walks backwards (a little slower). The arrow keys also move forward and back, and turn the camera.</td></tr>
        <tr><td>Mouse</td><td>Look around. Click the game to lock the mouse, or drag to look. The wheel zooms.</td></tr>
        <tr><td>Mouse up, <kbd>R</kbd> / <kbd>V</kbd></td><td>Look and aim up or down, for example into the trees at a pigeon shoot.</td></tr>
        <tr><td><kbd>Shift</kbd></td><td>Sprint. Uses stamina.</td></tr>
        <tr><td><kbd>C</kbd></td><td>Sneak: move slower and stay hidden. Press again, or sprint, to stop.</td></tr>
        <tr><td><kbd>Space</kbd></td><td>Jump, about ${r1(JUMP_HEIGHT)} m high. Costs a little stamina. The only way to touch a keep-up ball.</td></tr>
        <tr><td><kbd>E</kbd> (hold)</td><td>Interact: start a game at its totem or post, pick a flower, take a crown, get a keep-up ball, pick a pocket while sneaking,
        take a totem's quest, come back to life at a revival totem (or for revenge at a judge totem), open a shack (a market also as a ghost), or read a monument and donate.</td></tr>
        <tr><td><kbd>X</kbd></td><td>Get on the bike next to you (or on its back, if someone drives it), or up the ladder of a zeppelin; or off the one you are on.</td></tr>
        <tr><td><kbd>F</kbd> or left click</td><td>Use what you hold, toward where you look: swing a blade, shoot a bow, raise the shield (hold to keep it up), or sling a stone.
        A click only does this while the mouse is locked.</td></tr>
        <tr><td>Right mouse button (hold)</td><td>Hold up the shield, if you carry one. With a sword and shield, this is the only way to raise it. Works while the mouse is locked.</td></tr>
        <tr><td><kbd>Q</kbd></td><td>Sixth sense: on a revenge, where your killer is; on a player's kill contract, where the target is; as a ghost, the way to a revival totem. (To find a flower, use the flower finding ritual: <kbd>B</kbd>.)</td></tr>
        <tr><td><kbd>T</kbd>, then <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td><td>Totem finding spell: any totem, a devil totem or an angel totem. As a ghost who can take revenge: the way to a judge totem.</td></tr>
        <tr><td><kbd>G</kbd> (or <kbd>T</kbd>, then <kbd>4</kbd>)</td><td>Sense your friends: are they in this game, and which way.</td></tr>
        <tr><td><kbd>B</kbd>, then a number</td><td>Rituals: call for a duel with anyone or with a friend, stop looking for one,
        during a duel sense where your opponent is, or find the nearest devil or the way to a flower. Keep still while it lasts.</td></tr>
        <tr><td><kbd>Z</kbd>, then <kbd>1</kbd>–<kbd>9</kbd></td><td>Build: a market, a smithy, a bowyer, a cobbler, a lightning rod, a vehicle shop, a waypoint (for roads), a teleporter or a monument of yourself. Then <kbd>F</kbd> or click places it,
        the mouse wheel or <kbd>Z</kbd> turns it (<kbd>Shift</kbd>+<kbd>Z</kbd>: the other way), and <kbd>X</kbd> cancels.</td></tr>
        <tr><td><kbd>J</kbd></td><td>Contracts: take one that hangs here, make one, or see how yours are going (see <i>Contracts</i>). Everything in it has a number key.</td></tr>
        <tr><td><kbd>Tab</kbd> (hold)</td><td>The whole map.</td></tr>
        <tr><td><kbd>X</kbd></td><td>Close a game's result card.</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>Close a menu, a shack or market, or this manual.</td></tr>
        <tr><td><kbd>M</kbd></td><td>Music on or off.</td></tr>
        <tr><td><kbd>N</kbd></td><td>Radio: the next song you own (<kbd>Shift</kbd>+<kbd>N</kbd>: the one before). Buy more at a market.</td></tr>
        <tr><td><kbd>L</kbd></td><td>How sharp the picture is: automatic (as sharp as your graphics card keeps up with), sharp, normal or fast. Less sharp runs smoother on big screens.</td></tr>
        <tr><td><kbd>H</kbd></td><td>Open or close this manual.</td></tr>
        <tr><td><kbd>P</kbd></td><td>Pause, only when you play alone: a shared game cannot be paused.</td></tr>
      </table>`,
  },
  {
    id: 'skills',
    title: 'Skills',
    html: () => `
      <p>Before you play you spend <b>${SKILL_BUDGET} skill points</b> over three skills, at most ${MAX_RANK} in one. Everyone has
      the same budget, so every build is a trade-off. The table shows each skill at rank 0, 4 and ${MAX_RANK}.</p>
      <table class="ranks-table">
        <tr><th></th><th>Rank 0</th><th>Rank 4</th><th>Rank ${MAX_RANK}</th></tr>
        <tr><th colspan="4" class="skill-name">Sight</th></tr>
        ${rankRow('See flowers in the open', sightRange, 'm')}
        ${rankRow('See mushrooms', mushroomSightRange, 'm')}
        ${rankRow('See deer', deerSightRange, 'm')}
        ${rankRow('See flowers hidden in bushes', hiddenSightRange, 'm')}
        ${rankRow('Make out a pigeon among the leaves', pigeonSightRange, 'm')}
        ${rankRow('Notice a totem', totemSightRange, 'm')}
        ${rankRow('Spot a moving sneaker this far off your line of sight', (s) => SNEAK_WIDTH_MOVING * sightFactor(s), 'm', r2)}
        <tr><th colspan="4" class="skill-name">Sixth sense</th></tr>
        ${rankRow('Size of the bar', senseMax, '')}
        ${rankRow('Refills per second', senseRegen, '', r2)}
        ${rankRow('Totem compass lasts', seekDuration, 's')}
        <tr><th colspan="4" class="skill-name">Running</th></tr>
        ${rankRow(`Sprint speed (walking: ${r1(WALK_SPEED)} m/s)`, sprintSpeed, 'm/s')}
        ${rankRow('Stamina: seconds of sprint', staminaMax, 's')}
      </table>
      <h4>Sight</h4>
      <p>You can only see, and so only pick, flowers within range. Flowers hidden in bushes sparkle only when you are
      close. At a pigeon shoot, Sight sets how far away you spot a pigeon sitting in a tree; one in flight is always easy to see.
      Sight also lets you spot sneaking players without looking quite so precisely at them.</p>
      <h4>Sixth sense</h4>
      <p>A bar, like stamina, that refills over time. Each use costs some of it:</p>
      <ul>
        <li><kbd>B</kbd> <b>Find a flower</b> (${SENSE_COST.flowerGuide}): the flower finding ritual, see the flower hunt.</li>
        <li><kbd>T</kbd> <b>Find a totem</b>: any quest totem (${SENSE_COST.any}), or a devil, angel or survival totem (${SENSE_COST.kind}, keys <kbd>2</kbd>, <kbd>3</kbd> and <kbd>5</kbd>). A compass leads to the
        nearest one; it ends when you are within ${SEEK_ARRIVE} m, and moves on to the next if someone takes yours first.</li>
        <li><b>As a ghost</b>, <kbd>Q</kbd> senses the way to a revival totem (${SENSE_COST.revive}). If you can take revenge, <kbd>T</kbd>
        senses the way to a judge totem (${SENSE_COST.kind}).</li>
        <li><b>On a revenge</b>, <kbd>Q</kbd> senses your killer (${SENSE_COST.revenge}): a compass points to them for ${REVENGE_COMPASS_SECONDS} s.</li>
        <li><kbd>G</kbd> <b>Sense your friends</b> (${SENSE_COST.friends}): tells you which of your friends are in this game, and for
        ${friendSenseDuration(at(4))} s at rank 4 (${friendSenseDuration(at(0))} s at 0, ${friendSenseDuration(at(8))} s at 8) a compass points to
        each of them, with a green ring on your map, wherever they are. Add friends under <i>Friends</i> on the start screen: give
        them your friend code and add theirs.</li>
      </ul>
      <h4>Running</h4>
      <p>Sprinting drains stamina. How much you have and how it comes back depends on your <b>boots</b>. Everyone has plain shoes; all
      boots are sold at cobblers, and they <b>wear out ${BOOT_LIFE / 60} minutes</b> after you buy them (the time left shows over the stamina bar,
      and turns red in the last ${BOOT_WORN_SECONDS} s). You also lose them when you die. Then you are back in plain shoes. Buy the same boots
      again for a new pair.</p>
      <ul>
        <li><b>Plain shoes</b>, what everyone has: only ${pct(PLAIN_STAMINA)} of your stamina bar, coming back at ${r1(PLAIN_REGEN)} s per second, and
        only while you stand still. Enough for a short dash now and then.</li>
        <li><b>Runner boots</b> (◉ ${bootSpec('runner')!.price}): your whole bar, coming back at ${r1(RUNNER_REGEN)} s per second, but <b>only while you stand still</b>.</li>
        <li><b>Sprint boots</b> (◉ ${bootSpec('sprint')!.price}): stamina comes back while you move too, but until the bar is full you are
        <b>slowed</b> to ${pct(WINDED_SPEED)} of walking speed (the bar turns orange). The slowness pays the sprint back exactly: a sprint gets you
        somewhere sooner, never further than walking would. Everyone can see it: red cheeks and sweat mean someone is (nearly) spent.
        They are the only boots that grip on the wet ground under the storm, where you dart out of a lightning circle and pick up its glass.</li>
        <li><b>Skates</b> (◉ ${bootSpec('skates')!.price}): no sprinting, and you start at ${pct(SKATE_START)} of walking speed. Keep going in a straight line and you pick up speed, up to
        ${r1(WALK_SPEED * SKATE_TOP)} m/s after ${r1(SKATE_RAMP)} s. Turning costs it: a right angle, and you are back to slower than walking.
        Stamina comes back as with runner boots. Going fast on skates tramples flowers and scares pigeons, just like sprinting.</li>
        <li><b>Quiet boots</b> (◉ ${bootSpec('quiet')!.price}): you sneak at full walking speed, at ${r1(QUIET_COST)} s of stamina per second (${r1(staminaMax(at(4)) / QUIET_COST)} s on a full bar at Running 4).
        When it runs out you sneak at the usual pace. It comes back at ${r1(QUIET_REGEN)} s per second, moving or not, but <b>never while you sneak</b>.</li>
      </ul>
      <p>Run the bar dry and it turns red: you are exhausted until it recovers. Careful: sprinting over a flower in the open <b>tramples</b> it,
      and sprinting near trees scares pigeons off.</p>`,
  },
  {
    id: 'sports',
    title: 'Sports',
    html: () => `
      <p>Sports are open to everyone: anyone can walk in and play, also after someone else started. Starting a game gives
      no special role or reward. Everyone carries a weapon, so a devil may still come by.</p>
      <h4>${dot('running')}Flower hunt</h4>
      <p>Flowers grow in <b>blooms</b>: patches about ${2 * BLOOM_RADIUS} m across that travel over the land (${BLOOM_SPEED} m/s). Nothing marks a
      bloom, on the map or on the ground: you only see its flowers. There is nothing to start, and no time limit.</p>
      <ol>
        <li>Find a bloom. Look around, or watch the others: where someone is picking, there are flowers. No ritual finds a
        bloom, but the <b>flower finding ritual</b> (<kbd>B</kbd>, then the last number, ${SENSE_COST.flowerGuide} Sixth sense) does find a flower: keep still for
        ${FLOWER_RITUAL_SECONDS} s, and for ${FLOWER_GUIDE_SECONDS} s a compass and a beam of light lead you to the nearest flower however far away, and on to the next one when it is picked.</li>
        <li>Walk up to a flower you can see and hold <kbd>E</kbd> for ${r1(PICK_TIME)} s to pick it. Some are hidden in bushes.</li>
        <li>Stay with the bloom. New flowers only grow at its front, on the ground it has just reached, and those it leaves behind wither. So walk along, and look ahead.</li>
      </ol>
      <ul>
        <li>Picked and trampled flowers do not grow back. At the front a new one grows every ${FLOWER_GROW_SECONDS} s, which is enough for four to five
        players. With more, you share the same flowers and each earn less, so look for a quieter bloom.</li>
        <li>Walk into a bloom, or any other game, that is full already, and the aggressive AI players in it let you know: <b>pack hunters</b> show
        ${EMOTES.angry}, <b>lone wolves</b> shoot their slingshot at you, and one that carries a
        blade or a bow comes to <b>kill</b> you. They stop when you leave, or when it gets quieter.</li>
        <li>Sprinting over a flower in the open tramples it, whoever it was meant for.</li>
      </ul>
      <h4>${dot('mushroom')}Mushrooms</h4>
      <p>A red mushroom with white spots is worth ${COINS_PER_MUSHROOM} coins (×1). There are only a few at a time, and each one comes up
      <b>where nobody is</b>: the place furthest from every living player. Their bright caps glow, so you see them from twice as far as a
      flower, but rarely from where the crowd is.</p>
      <ul>
        <li>Hold <kbd>E</kbd> for ${MUSHROOM_PICK_TIME} s to pick it, longer than a flower. Letting go, walking off or being stunned means starting over.</li>
        <li>Several players can pick the same one: whoever finishes first has it. You cannot pick one from a bike.</li>
        <li>One that nobody picks rots after ${MUSHROOM_SECONDS} s. After a mushroom is picked or rots, the next comes up ${MUSHROOM_DELAY} s later.</li>
        <li>To find them, roam the empty parts of the land, and be fast once you see one: skates are good for that, straight across the open.</li>
        <li>AI players let most mushrooms they see be, soloists less so than team players. The others they race for, unless they are on a quest or keeping a ball up.</li>
      </ul>
      <h4>${dot('deer')}Herding</h4>
      <p>Herds of ${HERD_SIZE} deer hop and graze on the land. There is no totem and no clock: find a herd and hunt it. Every deer killed pays
      ${COINS_PER_DEER} coins (×1) to <b>each</b> player within ${DEER_AWARE} m of it, so bring friends. It takes a <b>bow or a blade</b> to kill one: a shield will not do, and a stone from your slingshot only makes the herd run, away from you.</p>
      <ul>
        <li>A deer hears anyone who does not sneak within ${DEER_ALARM} m, and sees anyone <b>move</b> within ${DEER_SIGHT} m. Then it runs, at least ${DEER_RUN} m far and faster than any player or bike. The deer around it run along.</li>
        <li>It hops aside for a single arrow it sees coming, but an arrow from within ${POINT_BLANK} m, or ${POINT_BLANK_CALM} m when the deer did not notice anyone yet, <b>always hits</b>, unless something stands in between.</li>
        <li><b>Alone, sneak up on it.</b> It looks your way unless its back is turned to you (a wedge of ${Math.round((DEER_BLIND * 360) / Math.PI)}° behind it). Creep closer while they all have their backs to you, and
        <b>keep still</b> as soon as one looks your way: its head goes up. One deer that notices you warns the others. A herd faces about the same way and turns now and then. At ${DEER_TOUCH} m they notice you anyhow. That is close enough for a bow, or for the long thrust of a <b>spear</b>. A sword or an axe needs a cornered deer.</li>
        <li>It runs for the middle of the <b>widest gap</b> between the players around it. From one player that is straight away, and two
        always leave a way out. With <b>three or more</b> spread evenly around it, it is cornered: it darts about inside the circle, away from whoever is nearest, and slips out if it gets between two of you.</li>
        <li>So make a wide circle first, a little over ${DEER_SIGHT} m off, and then close in from all sides. Keep the circle even while you draw it tight, and
        shoot from close by or strike. Mind who stands behind the deer: arrows and blades kill your friends too.</li>
        <li>From afar, shoot <b>together</b>: a deer cannot turn in mid-hop. Shoot from different sides, or one at the deer and one just to each side of it. The archers whose shots it had just dodged are paid too.</li>
        <li>When a whole herd is dead, a new one comes ${HERD_DELAY} s later, where nobody is.</li>
        <li><b>Socialites</b>, the cooperative AI players, form teams of three to five to herd deer, with at least one bow or blade among them. If you are near their herd, they take you as part of the circle.
        One that shows you ${EMOTES.deer} asks you along: walk up to them within 20 s to join, and you get a ${EMOTES.welcome}. Just two of them will set off with you as the third, if one of you has a bow or a blade.</li>
      </ul>
      <h4>${dot('shoot')}Pigeon shoot</h4>
      <ol>
        <li>A <b>flock of ${PIGEONS_PER_SHOOT} pigeons</b> sits on top of the tree crowns in a wooded area, <b>spread out</b> over the trees
        within ${FLOCK_SPREAD} m, a pigeon or two a tree: while the pigeons around one shot are up in the sky, shoot at others. There is no totem and
        nothing to start: walk in with your <b>slingshot</b>, look up (mouse up, or <kbd>R</kbd>) and shoot with <kbd>F</kbd> or click.
        The crosshair shows where your shot goes, and a shot aimed close to a pigeon goes to its height.</li>
        <li><b>A hit, or a shot that only just misses</b> (within ${NEAR_MISS} m of a pigeon), <b>scatters the pigeons around it</b> (within ${SPOOK_RADIUS} m) up into the
        sky for ${SKY_SECONDS} s, where nothing can hit them. Then each lands again in a tree close to where it sat. A shot that goes wide
        leaves them be.</li>
        <li>Shots let go within <b>${r2(VOLLEY_WINDOW)} s</b> of the one that scattered them still hit pigeons as they take off: a <b>volley</b>.
        Alone you get at most one pigeon per scatter; shoot <b>together</b> with others and each of you can hit one. Someone who shoots
        too early spoils it for everyone. (Watch the others draw: a slingshot draws in ${r2(SLING_DRAW)} s.)</li>
      </ol>
      <ul>
        <li>The pigeons also fly up when someone sprints within ${STARTLE_SPRINT} m of them or walks right under their tree (${STARTLE_WALK} m). Creep, do not sprint.</li>
        <li>A pigeon in flight (landing) is the hard shot, and pays double.</li>
        <li>A flock stays about ${FLOCK_STAY / 60} minutes; then it flies off.
        Once it is gone, or wiped out, a new flock lands ${FLOCK_GAP} s later in trees somewhere else, at least ${FLOCK_MOVE_MIN} m away.</li>
        <li>With a <b>melee weapon</b> (a blade or the shield) you cannot hunt: it takes the slingshot's place. A bow can hit pigeons too.</li>
        <li>Stones kill nobody, but a player they hit is stunned for a moment.</li>
      </ul>
      <h4>${dot('crown')}Hidden crown</h4>
      <p>One player hides with a crown, and whoever likes looks for them. They can go anywhere on the map. Nobody gets hurt, and you can join or leave at any time.</p>
      <ol>
        <li>Press <kbd>E</kbd> at the crown to take it. For <b>${CROWN_VEIL} s nobody can see you</b>: run, and hide.</li>
        <li>Then <b>sneak</b> (<kbd>C</kbd>) from bush to bush: with the crown you sneak almost as fast as you walk. You earn ${COINS_PER_CROWN} coins every ${CROWN_PAY_SECONDS} s for as long as someone else
        is within ${CROWN_HUNT} m, and ×${CROWN_CLOSE_PAY} while one of them is within ${CROWN_CLOSE} m. Stay in one place for more than ${CROWN_LINGER} s and it pays nothing until you move on.</li>
        <li>After ${CROWN_GLINT_EVERY} s, and then more and more often (up to every ${CROWN_GLINT_MIN} s), the crown <b>glints</b>, and everyone sees where you are for a moment. Right after that <b>nobody sees you for ${CROWN_DASH} s</b>: dash to another place.</li>
        <li>To find someone, keep looking right at where they may hide for ${CROWN_SPOT_SECONDS} s (sooner than for other sneakers). Once you see them, get close and press <kbd>E</kbd>:
        now <b>you</b> have the crown, and hide.</li>
      </ol>
      <ul>
        <li>Seen? Run: the crown makes you a little slower, but they have to get right up to you. A slingshot stone stops you for a moment.</li>
        <li>You can carry the crown anywhere. You lose it only when someone takes it, when you get on a bike or zeppelin, or when you die: then it falls where you were, for anyone to take.</li>
        <li>From when it is first taken, a crown lasts <b>${CROWN_STAY / 60} minutes</b>, however often it is stolen. Then it disappears, and a new one comes up somewhere else, away from everyone.</li>
      </ul>
      <h4>${dot('keepup')}Keep-up</h4>
      <ol>
        <li>Hold <kbd>E</kbd> at a keep-up post. It tosses a ball up to come down in front of you.</li>
        <li><b>Jump</b> (<kbd>Space</kbd>) into the ball to touch it. Standing, it falls past you. One ball per jump.</li>
        <li>A touched ball flies about ${BALL_PASS_DIST} m toward where you look: too far to reach yourself, and you cannot touch it
        twice in a row anyway. Someone else has to catch it, by jumping into it.</li>
      </ol>
      <ul>
        <li>The first touch (the serve) pays nothing. Every catch after that pays the passer and the catcher alike.</li>
        <li>Bounces scatter a little, so read the flight and run. Nothing marks where a ball lands, but its shadow helps.</li>
        <li>A ball that touches the ground is gone. The post hands out a ball every ${r1(BALL_DISPENSE_DELAY)} s, so a crowd can keep
        several up. After ${BALL_RESERVE} balls the post moves somewhere else.</li>
        <li>Anyone except the last toucher may catch, passers-by included.</li>
        <li>A <b>socialite</b> alone at a post has nobody to play with, and shows you ${EMOTES.ball}: walk onto the field within 20 s, stand still, and it gets a ball.</li>
      </ul>`,
  },
  {
    id: 'quests',
    title: 'Quests & fights',
    html: () => `
      <p>Nobody starts with a weapon: buy one with coins at a <b>shack</b> that a player built (see <i>Shacks</i>), and you lose it when you die.
      Your first coins come from playing, for instance by picking flowers.
      <kbd>F</kbd> or click attacks where you look. Anyone can kill anyone, but a kill only pays during a quest that rewards it.</p>
      <ul>
        <li><b>Sword</b>: the first swing is raised for ${r1(SWORD_WINDUP)} s before it strikes, so others see it coming. Press again
        right after a strike for a quicker backhand, then an overhead finisher with more reach. Every strike lunges forward.</li>
        <li><b>Bow</b>: drawing takes ${r1(BOW_DRAW)} s. The arrow flies in an arc and comes down at the distance of whoever is closest
        to your aim. Arrows can sail over heads and stop at trees, boulders and the ground.</li>
      </ul>
      <p>Totems hand out quests: ${DEVIL_QUEST_SECONDS} s for a devil, ${ANGEL_QUEST_SECONDS / 60} minutes for an angel. They give no weapon: bring your own. You can have one quest at a time. It ends when the time runs out, or when you are
      killed (a devil's also when they are disarmed). A totem moves somewhere else when its quest is taken, and returns ${QUEST_TOTEM_RESPAWN} s later.
      Totems are not on your map until you have found one: you notice it when you get close enough (see <i>Sight</i>),
      or use the totem finding spell (<kbd>T</kbd>).</p>
      <h4>${dot('devil')}Devil quest: hunt players</h4>
      <p>Hold <kbd>E</kbd> at a red devil totem: every kill pays <b>+${COINS_PER_KILL}</b> while the quest runs. Devils wear big red horns and a pointed tail, their eyes glow red and their name tag has a red rim.
        You need a weapon for that: a shield does not kill.
        Lose your weapon to a shield and you are a devil no more: the quest ends at once.</p>
      <h4>${dot('angel')}Angel quest: hunt the devils</h4>
      <p>Hold <kbd>E</kbd> at a gold angel totem: every devil you kill, or disarm with a shield, pays <b>+${COINS_PER_DEVIL}</b> while the quest runs. Angels wear a golden halo and white wings, and their name tag has a gold rim.
        Any weapon will do, and so will a shield.</p>
      <p>No devil in sight? The <b>devil finding ritual</b> (<kbd>B</kbd>, then its number, ${SENSE_COST.devil} Sixth sense): keep still for
        ${DEVIL_RITUAL_SECONDS} s, and a compass points to the nearest devil for ${DEVIL_COMPASS_SECONDS} s. Anyone can perform it, on a quest or not.
        Disarming a devil ends their quest: a good deed, and it is celebrated; disarming anyone else is not.
        Unless you are a devil yourself, a warning (and a gasp) tells you when a devil is within ${DEVIL_WARN_RANGE} m, even one you cannot see.</p>
      <h4>${dot('survival')}Survival: stay alive together</h4>
      <p>Hold <kbd>E</kbd> at an orange survival totem to call for a survival. Everyone sees the ring around the totem, and the call is
      heard some way off. When ${SURVIVAL_GATHER_SECONDS} s are up, everyone alive within ${SURVIVAL_RANGE} m of the totem who has no quest is in the group.</p>
      <ul>
        <li>The survival lasts <b>${SURVIVAL_SECONDS / 60} minutes</b>. Every ${SURVIVAL_PAY_INTERVAL} s you are alive pays <b>+${SURVIVAL_PAY}</b>:
        <b>+${(SURVIVAL_SECONDS / SURVIVAL_PAY_INTERVAL) * SURVIVAL_PAY}</b> if you make it to the end.</li>
        <li>Anyone outside your group who kills one of you gets <b>+${SURVIVAL_BOUNTY}</b>, with or without a quest.</li>
        <li>Survivors carry a little flame. At the start and every ${SURVIVAL_REVEAL_INTERVAL} s after, they <b>light up</b> for
        ${SURVIVAL_REVEAL_SECONDS} s: a beam of light over them, and a compass and map ring for everyone else. Move on after that!</li>
        <li>Dying puts you out; the others carry on. Your group is on your map, so you can stay together.</li>
        <li>Watch out for gangs: other players band together and wait until they outnumber you before they strike.</li>
      </ul>
      <h4>Duel: one opponent, high stakes</h4>
      <p>A duel needs no totem: it starts with a <b>ritual</b>. Rituals draw on your Sixth sense, like its spells: the cost is paid
      when you start one, even if it is broken off. Press <kbd>B</kbd> (${SENSE_COST.duel}) and keep still for ${DUEL_RITUAL_SECONDS} s; moving,
      attacking, jumping or getting hit breaks it off, and everyone sees the red bar over your head while it lasts.</p>
      <ul>
        <li>After the ritual you look for a duel. As soon as someone else does too, wherever they are, you are matched for a duel of
        ${DUEL_SECONDS / 60} minutes, each with the weapon you carry; with none, you are lent a <b>sword</b> until it is over. You can do other things while you wait.</li>
        <li>A duel runs in the background. Call for one during a quest, and during a duel take a devil's or angel's quest, join a
        survival, hunt flowers or hunt pigeons. Where a flock is, the lent sword turns back into your slingshot, and you get the sword back when you leave.</li>
        <li><b>Friends only</b> (<kbd>B</kbd>, then <kbd>2</kbd>): you are only matched with one of your friends who looks for a duel too.</li>
        <li>Whoever kills the other takes <b>${DUEL_STAKE} coins</b> from them: the winner gains what the loser loses.</li>
        <li>At the start you get a glimpse of where your opponent is. After that, the <b>compass ritual</b> (<kbd>B</kbd>, then <kbd>1</kbd>, ${SENSE_COST.compass}):
        keep still for ${COMPASS_RITUAL_SECONDS} s, and a compass points to them for only ${DUEL_COMPASS_SECONDS} s.</li>
        <li>Nobody pays when time runs out, or when someone else kills one of you: the duel is over for both.</li>
        <li>Duelists wear a red headband. Losing a duel gives no revenge: you agreed to it.</li>
      </ul>
      <h4>${dot('judge')}Revenge: only from the ghost world</h4>
      <p>Killed by someone? As a ghost, go to a <b>judge totem</b> instead of a revival totem and hold <kbd>E</kbd>
      (<kbd>T</kbd> senses the way). A judge wears a black robe and a white wig, with the scales of justice turning above:
      only ghosts can see them, there are fewer of them than devil totems, and they never run out or move. You come back to life there with a revenge quest on your killer, for ${REVENGE_SECONDS / 60} minutes, and a weapon (any but the shield).</p>
      <ul>
        <li>You get a glimpse of where your killer is at the start; after that, <kbd>Q</kbd> (${SENSE_COST.revenge}) shows a compass to them
        for ${REVENGE_COMPASS_SECONDS} s.</li>
        <li>Killing your killer pays <b>+${REVENGE_REWARD}</b>. Nobody else counts.</li>
        <li>Your killer is warned the moment you swear it, and sees how long your revenge has left, but not where you are.</li>
        <li>Your killer cannot take revenge back for that kill.</li>
        <li>The chance is gone once you come back to life at a revival totem, or your killer leaves the game.</li>
        <li>Avengers wear a red headband.</li>
      </ul>
      <h4>Sneaking: hide from devils</h4>
      <p>Press <kbd>C</kbd> to sneak, and you are only seen by whoever keeps looking right at you. See <i>Sneaking</i>.</p>
      <h4>${dot('revive')}Ghosts and revival</h4>
      <ul>
        <li>Anyone hit by a blade or an arrow becomes a <b>ghost</b> where they fell, and loses their quest. You keep
        your coins, but lose your weapon (it may drop for others to take, see <i>Shacks</i>): you come back with only the slingshot.</li>
        <li>Ghosts float fast and drift through the living, but cannot pick, play, fight or take quests.</li>
        <li>Find a cyan revival totem (<kbd>Q</kbd> senses the way) and hold <kbd>E</kbd> to come back. Only ghosts see them. Each one moves elsewhere after use.</li>
        <li>Or, if someone killed you, take revenge at a judge totem, which only ghosts see (see <i>Revenge</i>).</li>
        <li>After reviving you cannot be hit for ${REVIVE_SAFE_SECONDS} s.</li>
      </ul>`,
  },
  {
    id: 'contracts',
    title: 'Contracts',
    html: () => `
      <p>Players make contracts for each other: <kbd>J</kbd>. You choose the prices, how many players can take it, and how long it lasts (up to ${CONTRACT_MAX_MINUTES} minutes, from the moment you make it).
      A 📜 sign shows one that is there for the taking: walk up to within ${CONTRACT_RANGE} m and press <kbd>J</kbd>. It runs in the background, next to a quest.</p>
      <h4>Protect</h4>
      <ul>
        <li>Hangs on a <b>building</b> or a <b>player</b>: one next to you, yourself, or your own building wherever it is.</li>
        <li>Up to as many players as you choose (1 to ${CONTRACT_MAX_LIMIT}) can take it. <b>Each</b> is paid by the minute for as long as it stands, or they live: you set aside enough for all of them.</li>
        <li>If it is destroyed or killed before the time is up, everyone who protects it <b>pays the creator</b> the agreed amount. Lightning counts too. Only if the creator did it, nobody pays.</li>
        <li>You are told when a devil, or someone who just hit it, is close to what you protect.</li>
      </ul>
      <h4>Kill</h4>
      <ul>
        <li>You <b>carry</b> the contract with you: others take it from you. You can put a reward on anyone you see within ${MARK_RANGE} m, and on whoever killed you last, wherever they are.</li>
        <li>You choose how many players can take it: 1 to ${CONTRACT_MAX_LIMIT}, or any number. Whoever takes it keeps their place until it ends. The <b>first</b> of them to kill the target gets the reward. <kbd>Q</kbd> shows them where the target is.</li>
        <li>The target is warned once someone has taken it.</li>
      </ul>
      <h4>Coins</h4>
      <ul>
        <li>What you may have to pay is <b>set aside</b> right away, when you make a contract or take one to protect. What is not needed comes back at the end.</li>
        <li>You can have ${CONTRACTS_EACH} contracts of your own out at a time. They end when you leave the game.</li>
        <li>AI players judge your prices: too little, and none of them takes it. Where there are many devils, they pay others to protect their shops.</li>
      </ul>`,
  },
  {
    id: 'sneaking',
    title: 'Sneaking',
    html: () => `
      <p>Press <kbd>C</kbd> to sneak. You move at ${pct(SNEAK_SPEED)} of walking speed, look see-through, and are not on anyone's
      map. <kbd>C</kbd> again, or sprinting, stops sneaking. Attacking gives you away.</p>
      <h4>Being spotted</h4>
      <p>Others only see you by <b>looking right at you</b>. Picture a band along the middle of their view, as wide as how well you
      hide. Once you have been inside it for ${SPOT_SECONDS} s in a row, they spot you. A quick look around finds nobody, and if you
      leave the band before then, the count starts over.</p>
      ${sneakBands()}
      <p>The band is the same width all the way along, so the further away you are, the more precisely they must look: right next
      to them, anywhere in their view will do; far off, they must aim almost exactly at you. Only the blind spot behind them
      (${Math.round((BLIND_SPOT_ANGLE * 180) / Math.PI)}°) never sees you, however close. Nobody spots you from further than ${SPOT_RANGE} m.
      Players with more Sight have slightly wider bands.</p>
      ${sneakTimeline()}
      <p>While someone looks at you, you slowly fade in on their screen, so they can tell someone is there. Once spotted, you stay
      in sight while they keep looking, and for ${SPOT_GRACE} s after they look away. Someone who sees you when you start sneaking
      keeps seeing you while they keep looking at you.</p>
      <h4>How precisely they must look</h4>
      <p>How far off the middle of their view you can be, and still be found (for an average Sight):</p>
      <table class="ranks-table">
        <tr><th></th>${SNEAK_BANDS.map((b) => `<th>${b.label}</th>`).join('')}</tr>
        ${[2, 5, 10, 20, 40]
          .map(
            (d) =>
              `<tr><td>${d} m away</td>${SNEAK_BANDS.map((b) => `<td>±${degrees(Math.atan(b.width / d))}°</td>`).join('')}</tr>`,
          )
          .join('')}
      </table>
      <h4>Tips</h4>
      <ul>
        <li>Keep still: after a moment you lie flat, and your band shrinks to ${SNEAK_WIDTH_STILL} m. Next to a tree it is
        ${SNEAK_WIDTH_TREE} m, and inside a bush ${SNEAK_WIDTH_BUSH} m.</li>
        <li>Stay out of the way someone is looking: in the blind spot behind them, you are never seen.</li>
        <li>The status line tells you when someone is looking right at you, and when you have been spotted.</li>
        <li>Devils remember where they last saw or heard you and come looking. They stop and stare at the bushes and trees
        around that spot, starting in the direction you were going.</li>
      </ul>
      <h4>Picking pockets</h4>
      <ul>
        <li>Sneak up right behind someone who does not see you, and <b>hold <kbd>E</kbd></b> for ${STEAL_SECONDS} s. You take ${pct(STEAL_SHARE)} of their coins:
        at least ${STEAL_MIN} and at most ${STEAL_MAX}, if they have it.</li>
        <li>You may move along with them. It fails if they turn around or spot you, if you let go, or if they get away from you.
        Someone who walks is faster than a sneaker, unless you wear <b>quiet boots</b> (see <i>Skills</i>).</li>
        <li>They notice ${STEAL_NOTICE_SECONDS} s later: that they were stolen from, not by whom. Be gone by then.</li>
        <li>Nobody can steal from the same player again for ${STEAL_COOLDOWN} s. Bots do not steal.</li>
        <li>In Frozen Hell a thief takes twice as much.</li>
      </ul>
    `,
  },
  {
    id: 'shacks',
    title: 'Shacks',
    html: () => `
      <p>Shacks sell weapons, boots, vehicles, clothes and songs for coins. <b>Players build them</b>. As long as no player has built one of some kind, a neutral one stands somewhere (see <i>Zones</i>).
      Only the living can see them, on the map too, except the market, which ghosts see and use as well. Walk up to one and press <kbd>E</kbd> to see what it sells; <kbd>E</kbd> or <kbd>Esc</kbd> closes it.</p>
      <ul>
        <li>${dot('shop')}<b>Market</b> (a stall under a violet striped awning, with a gold coin): clothes and songs, for the living and for ghosts (see <i>Market</i>).</li>
        <li>${dot('smithy')}<b>Smithy</b> (an orange gable roof and a chimney): melee weapons and the shield.</li>
        <li>${dot('bowyer')}<b>Bowyer</b> (an open stand with a pointed green roof and a target): bows and the crossbow.</li>
        <li>${dot('cobbler')}<b>Cobbler</b> (a round hut with a teal roof and a big boot): boots.</li>
        <li>${dot('vehicles')}<b>Vehicle shop</b> (a hangar with a round blue roof and a little zeppelin on top): the bike and the zeppelin.</li>
        <li>${dot('rod')}<b>Lightning rod</b> (a tall iron pole with a brass point and a yellow bolt): sells nothing, but guards the buildings around it from the storm.</li>
        <li>${dot('waypoint')}<b>Waypoint</b> (a paved circle with a signpost) and ${dot('teleporter')}<b>teleporter</b> (a dark circle with a bright obelisk): see <i>Roads</i>.</li>
      </ul>
      <h4>Building one</h4>
      <ul>
        <li>Press <kbd>Z</kbd> and choose. A shack costs <b>${SHACK_COST} coins</b>, a lightning rod <b>${ROD_COST}</b>.</li>
        <li>Shacks keep ${SHACK_GAP} m apart. A lightning rod needs only ${r1(ROD_GAP)} m from any building, so it fits between the shacks it guards.</li>
        <li>A see-through shack shows where it will stand: green when it can, red when it cannot. Turn it with the mouse wheel or
        <kbd>Z</kbd>, then place it with <kbd>F</kbd> or a click. The arrow points out of its front.</li>
        <li>AI players build too (but no vehicle shops), until there are enough for the crowd. When one is lost, they leave its place open for ${REBUILD_WAIT / 60} minutes: your chance to build there first.</li>
        <li>You get <b>${pct(SHACK_SHARE)}</b> of every sale to someone else (<b>${pct(WEAPON_SHARE)}</b> at a smithy or bowyer), wherever you are, also as a ghost. Small sales add up until they pay a whole coin.</li>
      </ul>
      <h4>Bringing one down</h4>
      <ul>
        <li>A shack takes <b>${SHACK_HP} hits</b>, from any blade or arrow. After the first, planks are missing and it leans; after the second
        it smokes and is about to fall. It does not mend.</li>
        <li>During a <b>devil's quest</b>, bringing one down pays <b>+${COINS_PER_SHACK}</b>. Otherwise it pays nothing.</li>
        <li>You cannot harm your own. Its builder is told when someone damages it.</li>
        <li><b>Lightning</b> from a storm burns a shack down with one bolt, whoever built it.</li>
      </ul>
      <h4>Lightning rods</h4>
      <ul>
        <li>A lightning rod guards every building within <b>${ROD_REACH} m</b> of it. A bolt that would hit one of them lands on the rod instead,
        and kills whoever stands by it. Lightning does the rod no harm.</li>
        <li>It is good for <b>one storm</b>: once the storm comes within reach, the rod crackles at its point, and when the storm has moved on, the rod is gone.
        The next time, the shacks are on their own again unless someone builds a new one.</li>
        <li>So it pays to build shacks of different kinds close together: one rod guards them all. Building one costs as much as one and a half shacks.</li>
        <li>Blades and arrows bring it down like a shack (${SHACK_HP} hits), and it pays a devil the same.</li>
      </ul>
      <h4 id="roads">Roads</h4>
      <ul>
        <li>Everyone alive is <b>${pct(ROAD_SPEED - 1)} faster on a road</b>, on foot and by bike, whoever built it. Not while sneaking.</li>
        <li>Roads run between <b>waypoints</b>. A waypoint costs ${WAYPOINT_COST} coins, and each road from it to a waypoint that is there already
        costs <b>${ROAD_METER_COST} coin${ROAD_METER_COST === 1 ? '' : 's'} a meter</b> on top, so a road twice as long costs twice as much. A road spans at most ${ROAD_MAX} m.</li>
        <li>While you place one, every waypoint in reach shows a digit and the price of a road to it: press the digit to turn that road on or off.
        The nearest is on to begin with. You can connect to anyone's waypoints. After placing one you go on with the next; <kbd>X</kbd> stops.</li>
        <li>Roads <b>curve</b>. They leave a waypoint along one of its four ways, so turning it bends the road, and they bend around trees and rocks by themselves.</li>
        <li>A road <b>cannot go through a river</b>, but it takes a bridge that is close to its way.</li>
        <li>A waypoint is brought down like a shack: ${SHACK_HP} hits (on its signpost), or one bolt of lightning. <b>All its roads go with it.</b> It pays a devil +${COINS_PER_WAYPOINT}. A lightning rod guards it too.</li>
      </ul>
      <h4>Teleporters</h4>
      <ul>
        <li>A teleporter is a waypoint that also takes you to <b>one other teleporter</b>, however far away. One costs <b>${TELEPORTER_COST} coins</b>, and it takes two.</li>
        <li>The second one you build is linked to your first. <kbd>0</kbd> chooses another teleporter that has no link yet, also someone else's.</li>
        <li>Stand on it and <b>hold <kbd>E</kbd></b> for ${r1(TELEPORT_SECONDS)} s. Anyone alive can use it, for free, but not on a bike. A stone that stuns you stops it.</li>
        <li>A column of light stands on it when it goes somewhere. If one of the two comes down, the other goes nowhere until a new one is linked to it.</li>
        <li>It comes down like a shack, and pays a devil +${COINS_PER_SHACK}. So does lightning burn it: mind where you put it, or build a lightning rod.</li>
      </ul>
      <h4>Buying</h4>
      <ul>
        <li>You carry <b>one thing at a time</b>: what you buy takes the place of what you carry.</li>
        <li>It <b>wears out after ${WEAPON_LIFE / 60} minutes</b> (never during a swing or a duel), and is lost when you die. Buy the same one again for a fresh one. Coming back to life, you have only the slingshot until you buy again or pick one up.</li>
        <li>When someone dies, their weapon has a ${pct(WEAPON_SURVIVAL)} chance to <b>drop to the ground</b>; otherwise it breaks. Anyone alive
        can pick it up with <kbd>E</kbd>, leaving what they carried in its place. It is gone after ${DROPPED_SECONDS} s, and is as worn as it was.</li>
        <li><b>Boots</b> are worn next to your weapon (see <i>Running</i>). They wear out after ${BOOT_LIFE / 60} minutes, and are lost when you die.</li>
      </ul>
      ${SHACKS.filter((k) => k.id === 'melee' || k.id === 'ranged')
        .map((k) => `<h4>${k.name}</h4><table>${WEAPONS.filter((w) => shackFor(w.id) === k.id).map((w) => `<tr><td><b>${w.name}</b> · ◉ ${w.price}</td><td>${w.blurb}</td></tr>`).join('')}</table>`)
        .join('')}
      <h4>The slingshot</h4>
      <ul>
        <li>Everyone has one: you hold it whenever you carry nothing else. A weapon you buy or pick up takes its place, until it wears out or you die.</li>
        <li>Its stones <b>kill nobody</b>, but a stone that hits someone <b>stuns</b> them for ${r1(STUN_SECONDS)} s: they cannot move, attack or pick anything.
        What they were doing breaks off: picking a flower, a ritual, a draw, a raised shield, sneaking.</li>
        <li>That is short, but enough to keep someone under a falling bolt of lightning, or in reach of a friend's blade.</li>
        <li>After a stun, a player cannot be stunned again for ${r1(STUN_IMMUNE)} s. A raised shield stops stones from the front.</li>
        <li>A shield cannot knock a slingshot away. Stones do no harm to shacks.</li>
      </ul>
      <h4>The bike</h4>
      <ul>
        <li>Vehicle shops sell a <b>bike</b> for ◉ ${BIKE_PRICE}. It stands next to you, and <kbd>X</kbd> gets on (${r1(BIKE_ON_SECONDS)} s) and off (${r1(BIKE_OFF_SECONDS)} s).</li>
        <li>Steer with the keys and the camera; <kbd>S</kbd> brakes. It goes up to ${r1(BIKE_TOP)} m/s, faster than any sprint, and costs no stamina,
        but it turns in a curve, tramples flowers and scares pigeons.</li>
        <li><b>You cannot attack</b> or raise a shield while you drive, nor while getting on or off.</li>
        <li>One more person can ride along <b>on the back</b>, and they <b>can attack</b>, in any direction. They get on while the bike
        (nearly) stands still. The two on a bike cannot hit each other.</li>
        <li>Get off and the bike stays where it is: <b>anyone can take it</b>.</li>
        <li>To use a totem, a shack or a post, or to pick a flower, get off first.</li>
        <li>It falls apart ${BIKE_SECONDS / 60} minutes after it was bought, ridden or not. It rattles for the last ten seconds.</li>
      </ul>
      <h4>The zeppelin</h4>
      <ul>
        <li>For ◉ ${ZEPPELIN_PRICE} the vehicle shop sells a <b>zeppelin</b> with your name on it. It will never earn that back: it is for showing that you can.</li>
        <li>It floats above the treetops, over hills and water, with a rope ladder down to the ground. <kbd>X</kbd> by the ladder climbs up, and <kbd>X</kbd> climbs down again
        where there is no water below. Both take ${ZEPPELIN_LADDER_SECONDS} s. It has to (nearly) hang still to climb up.</li>
        <li>There is room for <b>${ZEPPELIN_SEATS}</b>. The <b>first aboard steers</b>, with the keys and the camera, at up to ${r1(ZEPPELIN_TOP)} m/s; let go of the keys and it comes to a halt.
        When the pilot leaves, whoever has been aboard longest takes the wheel. That goes for anyone: a zeppelin left alone can be stolen.</li>
        <li><b>The others can shoot</b> from it, with a bow or a slingshot. Blades reach nobody from up there. The pilot cannot attack.</li>
        <li>It takes <b>${ZEPPELIN_HP} arrows</b>, from anyone not aboard; a bolt of lightning counts for ${ZEPPELIN_LIGHTNING}. Stones do it no harm. Tears show, and later smoke. It does not mend.</li>
        <li>An arrow over the rail hits whoever stands there. When the zeppelin comes down, everyone aboard drops to the ground unharmed.</li>
        <li>You cannot board during a survival.</li>
        <li>It comes down ${ZEPPELIN_SECONDS / 60} minutes after it was bought, however whole it is.</li>
      </ul>
      <h4>The shield</h4>
      <ul>
        <li>Press <kbd>F</kbd> or click to raise it, and hold to keep it up. It covers you from the front: blades and arrows coming
        from there are stopped.</li>
        <li>Behind a raised shield you move at ${pct(SHIELD_SPEED)} of your speed. After lowering it, it takes ${r1(BLOCK_COOLDOWN - BLOCK_TIME)} s
        before you can raise it again.</li>
        <li>Raise it into someone, or walk into them with it up, and once it has been up for ${r1(BASH_DELAY)} s you knock their weapon out of their hands. They have only the slingshot until
        they buy another at a shack or pick one up. A shield cannot knock away another shield.</li>
        <li>A shield cannot kill. In a duel, losing your weapon to a shield ends the duel with no winner.</li>
      </ul>
      <h4>The sword and shield</h4>
      <ul>
        <li><kbd>F</kbd> or left click swings the sword. Hold the <b>right mouse button</b> to hold up the shield.</li>
        <li>You cannot do both at once: a swing you started is finished first, and after lowering the shield it takes ${r1(SWORD_SHIELD_LOWER)} s before you can strike.</li>
        <li>The shield blocks and slows you like the other one, but it <b>only blocks</b>: it knocks no weapons away.</li>
        <li>As it has a shield, no shield can knock it out of your hands.</li>
      </ul>`,
  },
  {
    id: 'monuments',
    title: 'Monuments',
    html: () => `
      <p>A <b>monument</b> is a statue of yourself, with your name on it. It sells nothing: it shows everyone how rich you were. Only the living see it.</p>
      <h4>Building one</h4>
      <ul>
        <li>Press <kbd>Z</kbd>, then <kbd>9</kbd>. Choose the size, a pose (${POSES.map((p) => p.name.toLowerCase()).join(', ')}), what it is made of (${FINISHES.map((f) => f.name.toLowerCase()).join(', ')}; all but stone gleam)
        and a text of at most ${MONUMENT_TEXT_MAX} characters. Then place it like a shack. It needs more room the bigger it is.</li>
        <li><b>The size sets the price</b>, and twice as high costs four times as much:</li>
      </ul>
      <table><tr><th>Height</th><th>Cost</th><th>Hits</th></tr>${[MONUMENT_MIN, 5, 8, MONUMENT_MAX].map((s) => `<tr><td>${s} m</td><td>◉ ${monumentCost(s)}</td><td>${monumentHp(s)}</td></tr>`).join('')}</table>
      <ul>
        <li>The statue wears what you wear when you build it. It cannot be changed afterwards.</li>
      </ul>
      <h4>The donation box</h4>
      <ul>
        <li>Walk up to someone's monument and press <kbd>E</kbd> to read it and to put coins in its box. They go to its builder at once, wherever they are. That only works while they are in the game.</li>
      </ul>
      <h4>Bringing one down</h4>
      <ul>
        <li>It takes <b>${MONUMENT_HITS} hits for every meter</b>, from any blade or arrow but its builder's. It cracks, then loses an arm, and does not mend.</li>
        <li>Lightning does not burn it: a bolt counts as one hit. A lightning rod guards it from that too.</li>
        <li>It pays a devil the same as a shack: +${COINS_PER_SHACK}.</li>
      </ul>`,
  },
  {
    id: 'shops',
    title: 'Market',
    html: () => `
      <p>Coins are your score and also what you spend: everything you buy lowers your score.</p>
      <ul>
        <li>Clothes and songs are sold at a <b>market</b>: a shack under a violet striped awning. Players build them like the other shacks (see <i>Shacks</i>),
        and until someone does, a neutral one stands somewhere. Unlike the other shacks, the market is there for the <b>living and ghosts</b> alike: dying is a good time to go shopping.</li>
        <li>Walk up to one and press <kbd>E</kbd> to open it; <kbd>E</kbd> or <kbd>Esc</kbd> closes it, and so does walking away. At a
        revival totem, <kbd>E</kbd> brings you back to life instead.</li>
        <li>Its builder gets ${pct(SHACK_SHARE)} of what others spend there, as at any shack.</li>
        <li>A market sells hats, glasses and masks, scarves, capes, backpacks and wings, and shoes: one item per slot is worn and
        everyone sees it. They are only for looks: nothing changes how you play.</li>
        <li>Buying an item puts it on. At a market you can swap between items you own.</li>
        <li>A ★ item costs ${PRICE_BASE} coins and the price grows ×${PRICE_TIER_GROWTH} with every ★. Every item you own makes the next
        one ${pct(PRICE_OWNED_GROWTH - 1)} dearer.</li>
        <li>The <b>♪ Music</b> tab sells songs for the background music: a waltz, a sea shanty, chiptune, bossa nova and a ghost
        choir. They are priced like clothes. A song you buy starts playing; press <kbd>N</kbd> during play to switch your radio
        between the songs you own (<kbd>Shift</kbd>+<kbd>N</kbd> goes back). Only you hear your radio.</li>
        <li>Your coins, clothes and songs are kept in this browser for your next game.</li>
      </ul>`,
  },
  {
    id: 'scoring',
    title: 'Scoring',
    html: () => `
      <p>These are the amounts at ×1: your zone multiplies them (see <i>Zones</i>). Everything pays coins.</p>
      <table class="score">
        <tr><th>Flower hunt</th><th></th></tr>
        <tr><td>Pick a flower</td><td class="pts">+${COINS_PER_FLOWER}</td></tr>
        <tr><th>Mushrooms</th><th></th></tr>
        <tr><td>Pick a mushroom</td><td class="pts">+${COINS_PER_MUSHROOM}</td></tr>
        <tr><th>Herding</th><th></th></tr>
        <tr><td>A deer killed, to everyone around it each</td><td class="pts">+${COINS_PER_DEER}</td></tr>
        <tr><th>Pigeon shoot</th><th></th></tr>
        <tr><td>Hit a pigeon sitting in a tree</td><td class="pts">+${COINS_PER_PIGEON}</td></tr>
        <tr><td>Hit a pigeon in flight</td><td class="pts">+${COINS_PER_FLYING_PIGEON}</td></tr>
        <tr><th>Hidden crown</th><th></th></tr>
        <tr><td>Every ${CROWN_PAY_SECONDS} s with the crown, with someone else within ${CROWN_HUNT} m</td><td class="pts">+${COINS_PER_CROWN}</td></tr>
        <tr><td>The same, with one of them within ${CROWN_CLOSE} m</td><td class="pts">+${COINS_PER_CROWN * CROWN_CLOSE_PAY}</td></tr>
        <tr><th>Keep-up</th><th></th></tr>
        <tr><td>A catch, to the passer and the catcher each</td><td class="pts">+${COINS_PER_PASS}</td></tr>
        <tr><td>The second catch in a row of the same ball</td><td class="pts">+${COINS_PER_PASS * 2} each</td></tr>
        <tr><td>Every catch after that (×${MAX_STREAK_MULTIPLIER} at most)</td><td class="pts">+${COINS_PER_PASS * MAX_STREAK_MULTIPLIER} each</td></tr>
        <tr><th>Quests</th><th></th></tr>
        <tr><td>Kill a player during your devil quest</td><td class="pts">+${COINS_PER_KILL}</td></tr>
        <tr><td>Bring down someone's shack during your devil quest</td><td class="pts">+${COINS_PER_SHACK}</td></tr>
        <tr><td>Kill or disarm a devil during your angel quest</td><td class="pts">+${COINS_PER_DEVIL}</td></tr>
        <tr><td>Kill your killer during your revenge</td><td class="pts">+${REVENGE_REWARD}</td></tr>
        <tr><td>Every ${SURVIVAL_PAY_INTERVAL} s alive during your survival</td><td class="pts">+${SURVIVAL_PAY}</td></tr>
        <tr><td>Kill a survivor (anyone outside their group)</td><td class="pts">+${SURVIVAL_BOUNTY}</td></tr>
        <tr><td>Win a duel (taken from the loser)</td><td class="pts">+${DUEL_STAKE}</td></tr>
        <tr><td>Lose a duel</td><td class="pts">−${DUEL_STAKE}</td></tr>
        <tr><th>Shacks</th><th></th></tr>
        <tr><td>Build a shack</td><td class="pts">−${SHACK_COST}</td></tr>
        <tr><td>Build a lightning rod</td><td class="pts">−${ROD_COST}</td></tr>
        <tr><td>Build a monument, small to big</td><td class="pts">−${monumentCost(MONUMENT_MIN)} to −${monumentCost(MONUMENT_MAX)}</td></tr>
        <tr><td>Someone puts coins in your monument's donation box</td><td class="pts">what they give</td></tr>
        <tr><td>Someone else buys at your shack</td><td class="pts">+${pct(SHACK_SHARE)} of the price (weapons ${pct(WEAPON_SHARE)})</td></tr>
        <tr><th>Nothing</th><th></th></tr>
        <tr><td>Starting a game, serving a ball, trampling, dying, or a kill without a quest that pays for it</td><td class="pts">0</td></tr>
      </table>
      <ul>
        <li>Points go to whoever does it, not to whoever started the game.</li>
        <li>Kills only pay while your quest of the right kind runs. Ghosts and just-revived players cannot be hit.</li>
        <li>Revenge pays the most: you have to come back for it, and find your killer.</li>
        <li>Dying costs time, not coins: the walk to a revival totem, and the rest of your quest. Only losing a duel, being robbed and buying things cost coins.</li>
        <li>When a game you played in ends, a result card shows what you earned and who did best.</li>
      </ul>`,
  },
  {
    id: 'version',
    title: "What's new",
    html: releaseNotesHtml,
  },
];

/** Builds the manual into its overlay and wires the tabs, close button and keys. */
export class Manual {
  private el = document.getElementById('manual')!;

  constructor() {
    const nav = MANUAL_SECTIONS.map((s) => `<button data-tab="${s.id}">${s.title}</button>`).join('');
    const pages = MANUAL_SECTIONS.map((s) => `<section data-page="${s.id}">${s.html()}</section>`).join('');
    this.el.innerHTML =
      '<div class="manual-card" role="dialog" aria-label="Manual">' +
      '<header><h2>Manual</h2><button class="manual-close" title="Close (H or Esc)">×</button></header>' +
      `<nav>${nav}</nav><div class="manual-body">${pages}</div>` +
      '<p class="small foot">Press <kbd>H</kbd> or <kbd>Esc</kbd> to close.</p></div>';
    this.el.querySelector('nav')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.tab) this.show(b.dataset.tab);
    });
    this.el.querySelector('.manual-close')!.addEventListener('click', () => this.close());
    this.el.addEventListener('mousedown', (e) => {
      e.stopPropagation(); // clicks in the manual must not reach the game
      if (e.target === this.el) this.close(); // a click beside the card closes it
    });
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyH') this.toggle();
      else if (e.code === 'Escape') this.close();
    });
    this.show(MANUAL_SECTIONS[0].id);
  }

  get isOpen() {
    return this.el.classList.contains('open');
  }

  show(tab: string) {
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-tab]')) b.classList.toggle('active', b.dataset.tab === tab);
    for (const p of this.el.querySelectorAll<HTMLElement>('[data-page]')) p.hidden = p.dataset.page !== tab;
    this.el.querySelector('.manual-body')!.scrollTop = 0;
  }

  open(tab?: string) {
    if (tab) this.show(tab);
    if (document.pointerLockElement) document.exitPointerLock(); // free the mouse to click the tabs
    this.el.classList.add('open');
  }

  close() {
    this.el.classList.remove('open');
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }
}
