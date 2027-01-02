import { CHALLENGE_PAY, CHALLENGE_RANGE, CHALLENGE_SECONDS } from './sim/challenge';
import { reviverPrompt } from './reviverPanel';
import { squarePrompt } from './guildPanel';
import type { AnyBuilding } from './buildings';
import type { MonumentDesign } from './sim/monuments';
import { lookoutPrompt } from './lookout';
import {
  DECOR_COLORS,
  DECOR_MAX,
  DECORATIONS,
  DecorKind,
  decorSpec,
} from './sim/decorations';
import { GATE_COST, WALL_COST } from './sim/walls';
import type { WallTool } from './wallTool';
import { CRATE_LIES, crateName } from './sim/crates';
import { stormPos, STORMS, STRIKE_RADIUS } from './sim/storm';
import { BOOT_WORN_SECONDS, bootSpec } from './sim/boots';
import {
  edgeColor,
  lookOf,
  mapColorsAt,
  mountainOnMap,
} from './render/zoneLooks';
import {
  angleDiff,
  dist,
  heading,
  sub,
  within,
} from './sim/math';
import {
  ANGEL_QUEST_SECONDS,
  bikeName,
  BLOOM_RADIUS,
  bloomPos,
  CrowdedPlace,
  DEVIL_COMPASS_SECONDS,
  DEVIL_QUEST_SECONDS,
  DEVIL_RITUAL_SECONDS,
  FLOWER_GUIDE_SECONDS,
  FLOWER_RITUAL_SECONDS,
  GameResult,
  ghostOnly,
  LAW_QUEST_SECONDS,
  PACK_NEWS_RANGE,
  PACK_SECONDS,
  Player,
  PlayerInput,
  RitualKind,
  shareOf,
  Sim,
  STILL_SECONDS,
  THIEF_QUEST_SECONDS,
  Totem,
  TotemKind,
  TotemMemory,
  WANTED_SECONDS,
} from './sim/sim';
import { EMOTES } from './sim/emotes';
import { MEAT_SECONDS, running } from './sim/bull';
import { MUSHROOM_PICK_TIME } from './sim/mushrooms';
import { prowls } from './sim/wolves';
import { CROWN_GLINT_EVERY, CROWN_VEIL } from './sim/crown';
import { alive } from './sim/herding';
import { Vec2 } from './sim/math';
import {
  seekCost,
  SeekKind,
  SENSE_COST,
  senseMax,
  staminaMax,
} from './sim/skills';
import { CROWN_COLOR, WorldView } from './render/view';
import { buildingTag, escapeHtml } from './buildings/format';
import { BONE_COLOR, bonesWarning, pyramidCard } from './bones';
import {
  golfBanner,
  golfOnMap,
  golfPrompt,
  golfWays,
  PowerBar,
} from './golfing';
import { kiteText } from './kiting';
import type { ManualPlace } from './manual';
import {
  crateBuyers,
  statusLine,
  wagonPrompt,
  whereFrom,
} from './statusLine';
import {
  drawIcon,
  ICON_COLORS,
  IconId,
  ICONS,
  iconTag,
  onTile,
  SIGNS,
} from './mapIcons';
import { priceText } from './shopkeeping';
import { villages } from './sim/shops';
import { mapTablePrompt } from './mapTable';
import { upkeepPrompt } from './waypoint';
import { weaponSpec } from './sim/weapons';
import { ZEPPELIN_HP } from './sim/zeppelin';
import { ROAD_HALF_WIDTH } from './sim/roads';
import { RoadPlan } from './roadPlan';
import {
  CHALLENGE_TOTEM_REACH,
  isShop,
  MARK_SECONDS,
  seenByGhosts,
  Shack,
  shackCost,
  ShackKind,
  SHACKS,
  shackSpec,
} from './sim/shacks';
import { Friend, friendsByTag } from './friends';
import { contractLeft, contractTitle } from './contractMenu';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const TOTEM_COLORS: Record<TotemKind, string> = ICON_COLORS;
/** How big a totem is on the map: the revival totems are small, for there are many of them. */
const totemSize = (kind: TotemKind) => (kind === 'revive' ? 0.6 : 0.95);
const KEEPUP_COLORS = { free: '#b388ff', rally: '#ff4fd8', rest: '#bbbbbb' };
/** A shack's name in its own colour. */
const shackName = (kind: ShackKind) => `<span class="shack" style="color:${hex(shackSpec(kind).color)}">${shackSpec(kind).name.toLowerCase()}</span>`;
/** What the building menu has. */
type BuildChoice = ShackKind | 'decor' | 'walls';
/** What kind of expense that is, for a guild that shares some. */
const spendOn = (kind: BuildChoice) => (kind === 'decor' ? 'monuments' : kind === 'walls' ? 'building' : shareOf(kind));
const DECOR_TILE = 0xc2459a;
const WALL_TILE = 0x7d776b;
const TOTEM_NAMES: Record<TotemKind, string> = { devil: 'devil totem', angel: 'angel totem', thief: 'thief totem', revive: 'revival totem', survival: 'nobility totem', judge: 'judge totem', law: 'law totem' };
/** What the manual calls the part about each kind of totem. */
const TOTEM_PLACES: Record<TotemKind, string> = { devil: 'devil', angel: 'angel', thief: 'pockets', revive: 'ghosts', survival: 'nobility', judge: 'revenge', law: 'law' };
/** The choices on the totem finding screen, with their key. */
const SEEK_CHOICES: { kind: SeekKind; key: string; label: string }[] = [
  { kind: 'any', key: '1', label: 'Any totem' },
  { kind: 'devil', key: '2', label: '<span class="devil">Devil</span> totem' },
  { kind: 'angel', key: '3', label: '<span class="angel">Angel</span> totem' },
  { kind: 'survival', key: '5', label: '<span class="survival">Nobility</span> totem' },
  { kind: 'law', key: '8', label: '<span class="law">Law</span> totem' },
  { kind: 'thief', key: '7', label: '<span class="thief">Thief</span> totem' },
];
/** The places bots get angry at you for joining. */
const FULL_PLACE: Record<CrowdedPlace, string> = { bloom: 'a full flower bloom', shoot: 'a full pigeon shoot', ball: 'a full keep-up game', crown: 'a full game of Coin Magnet' };
/** Your duel opponent or your killer, on the compass and the map. */
const FOE_COLOR = '#ff4f6a';
/** Nobles, on the compass and the map. */
const NOBLE_COLOR = '#ff8a1f';
/** How far a challenge of the gods reaches, on the map. */
const CHALLENGE_COLOR = '#c77dff';
/** Your friends, on the compass and the map. */
const FRIEND_COLOR = '#5cf28a';
const CROWN = hex(CROWN_COLOR);
/** How wide the small map is on the screen (pixels, as in style.css). */
const MINIMAP_SIZE = 180;
/** What you protect for another player. */
const CONTRACT_COLOR = '#7fd1ff';
/** A crate on the ground is on the map from this close (meters). */
const CRATE_SEEN = 40;
const SHOOT_RUNNING = ICON_COLORS.pigeon;
const fmt = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** What the legend of the big map has, before the buildings. */
const MAP_LEGEND: [IconId, string][] = [
  ['flower', 'flower you can see'],
  ['pigeon', 'pigeon shoot'],
  ['magnet', 'coin magnet'],
  ['ball', 'keep-up field'],
  ['golf', 'golf: the start'],
  ['golfFlag', 'golf: the finish'],
  ['mushroom', 'mushroom close to you'],
  ['deer', 'deer you can see'],
  ['cow', 'cattle you can see'],
  ['wolf', 'wolves you can see'],
  ['bull', 'bull you can see'],
  ['meat', 'meat of a bull'],
  ['crate', 'crates of goods to trade'],
  ['storm', 'storm'],
  ['contract', 'contract to take'],
  ['devil', 'devil totem'],
  ['angel', 'angel totem'],
  ['thief', 'thief totem: makes stealing legal'],
  ['survival', 'nobility totem'],
  ['law', 'law totem'],
  ['revive', 'revival totem (ghosts only)'],
  ['judge', 'judge totem (ghosts only)'],
];

/** The HTML overlay: arena status, prompts, meters, leaderboard and minimap. */
export class Hud {
  private status = $('status');
  private statusHtml = '';
  /** What the manual tells more about now: H opens it there. */
  more: ManualPlace = { page: 'basics' };
  private prompt = $('prompt');
  private stamina = $<HTMLDivElement>('stamina-fill');
  private staminaLabel = $<HTMLSpanElement>('stamina-label');
  private staminaText = '';
  private sense = $<HTMLDivElement>('sense-fill');
  private senseLabel = $('sense-label');
  private coins = $('coins');
  private stealth = $('stealth');
  private stealthHtml = '';
  private coinsHtml = '';
  private senseKey = '';
  private compass = $('compass');
  private compassHtml = '';
  private seekMenu = $('seek-menu');
  private seekMenuOpen = false;
  private ritualMenu = $('ritual-menu');
  private ritualMenuOpen = false;
  /** What the ritual menu offers now; it is drawn again when this changes. */
  private ritualMenuKey = '';
  /** Perform a ritual, or stop looking for a duel (wired to the input by the game loop). */
  onRitual: (kind: NonNullable<PlayerInput['ritual']>, friends?: string[]) => void = () => {};
  private buildMenu = $('build-menu');
  private buildMenuOpen = false;
  private buildMenuHtml = '';
  /** The choice in the building menu that you point at. */
  private buildAbout: BuildChoice | null = null;
  /** Building town walls (see wallTool.ts). */
  walls: WallTool | null = null;
  onWalls: () => void = () => {};
  /** The gate that E leaves open or closes now (by id), if that is what the prompt says. */
  gate: number | null = null;
  /** The shack you are placing, if any (set by the game loop). */
  placing: { kind: ShackKind; problem: string | null; monument?: MonumentDesign; town?: string } | null = null;
  /** Start placing a shack, turn the one being placed, or stop (wired to the input by the game loop). */
  onPlace: (kind: ShackKind) => void = () => {};
  /** Open the window where you design one of this kind, before you place it. */
  onDesign: Partial<Record<ShackKind, () => void>> = {};
  /** The decoration you are putting down, if any (set by the game loop). */
  decorating: { kind: DecorKind; color: number; problem: string | null } | null = null;
  /** Open the window with decorations, or change the colour of the one you are putting down (wired by the game loop). */
  onDecorate: () => void = () => {};
  onDecorColor: (color: number) => void = () => {};
  onTurnShack: (dir: number) => void = () => {};
  /** The roads the waypoint being placed would get (set by the game loop). */
  roadPlan: RoadPlan | null = null;
  onStopPlacing: () => void = () => {};
  /** This key was for a menu: it does nothing else. */
  onMenuKey: (code: string) => void = () => {};
  /** Events up to this one were looked at for news about your shacks. */
  private newsSeq = -1;
  /** Your monument takes many hits: you are told about them at most this often. */
  private monumentNewsAt = -Infinity;
  private found = $('found');
  private foundTimer = 0;
  /** A warning while someone is on a revenge against you, and who they were last time we looked. */
  private threat = $('threat');
  private threatHtml = '';
  private avengers = new Set<number>();
  /** The totems you found: only these are on your map. */
  readonly memory = new TotemMemory();
  private memoryPrimed = false;
  /** Cast a totem finding spell (wired to the input by the game loop). */
  onSeek: (kind: SeekKind) => void = () => {};
  /** Sense your friends, by their friend tags (wired to the input by the game loop). */
  onSenseFriends: (tags: string[]) => void = () => {};
  /** Your friends by tag: read again whenever you sense them. */
  private friends = new Map<string, Friend>();
  /** A note on the compass until this time (seconds of the page clock). */
  private friendNote: { html: string; until: number } | null = null;
  /** You just found a totem (the game loop adds the sound and sparkles). */
  onFound: (t: Totem) => void = () => {};
  private board = $('board');
  private result = $('result');
  private minimap = $<HTMLCanvasElement>('minimap');
  private power = new PowerBar();
  private bigMap = $<HTMLCanvasElement>('bigmap');
  private bigMapOpen = false;
  private tabHeld = false;
  private shownResults = 0;
  private slowTimer = 0;
  private resultTimer = 0;
  private boardHtml = '';

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
    private readonly view: WorldView,
    /** Whether the shop window is open (then the prompt to open it is not needed). */
    private readonly shopOpen: () => boolean = () => false,
  ) {
    $('map-legend').innerHTML = [
      ...MAP_LEGEND.map(([id, text]) => iconTag(id) + text),
      ...SHACKS.filter((b) => b.legend).map((b) => buildingTag(b) + b.legend),
    ].map((x) => `<span>${x}</span>`).join('');
    $('hud').style.display = 'block';
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyX') this.closeResult();
      if (this.placing) {
        if (e.code === 'KeyZ') this.onTurnShack(e.shiftKey ? -1 : 1);
        if (e.code === 'KeyX' || e.code === 'Escape') this.onStopPlacing();
        const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
        if (n && !this.seekMenuOpen && !this.ritualMenuOpen) this.roadPlan?.toggle(Number(n));
        if ((e.code === 'Digit0' || e.code === 'Numpad0') && this.placing.kind === 'teleporter') this.roadPlan?.nextGate(this.me);
      } else if (this.decorating) {
        if (e.code === 'KeyZ') this.onTurnShack(e.shiftKey ? -1 : 1);
        if (e.code === 'KeyX' || e.code === 'Escape') this.onStopPlacing();
        const n = Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]);
        if (DECOR_COLORS[n - 1] && !this.seekMenuOpen && !this.ritualMenuOpen) this.onDecorColor(n - 1);
      } else if (this.walls?.on) {
        if (e.code === 'KeyZ') this.walls.gate = !this.walls.gate;
        if (e.code === 'KeyX' || e.code === 'Escape') this.onStopPlacing();
      } else if (e.code === 'KeyZ') this.setBuildMenu(!this.buildMenuOpen);
      else if (this.buildMenuOpen) {
        if (e.code === 'Escape') this.setBuildMenu(false);
        const n = e.code === 'Minus' || e.code === 'NumpadSubtract' ? '-' : e.code === 'Equal' || e.code === 'NumpadAdd' ? '=' : e.code === 'KeyO' ? 'O' : e.code === 'KeyR' ? 'R' : e.code === 'KeyI' ? 'I' : e.code === 'KeyY' ? 'Y' : e.code === 'KeyC' ? 'C' : /^(?:Digit|Numpad)([0-9])$/.exec(e.code)?.[1];
        if (n === 'I' || n === 'Y' || n === 'C') this.onMenuKey(e.code); // (otherwise it is a fence, a kite, or sneaking)
        const b = n ? this.buildMenu.querySelector<HTMLButtonElement>(`button[data-key="${n}"]`) : null;
        if (b && !b.disabled) this.chooseBuild(b.dataset.kind as BuildChoice);
      }
      if (e.code === 'KeyT') {
        this.setRitualMenu(false);
        this.setBuildMenu(false);
        // A ghost looks for a way back: a judge totem if it can take revenge, otherwise a revival totem.
        if (this.me.ghost) this.onSeek(this.sim.canTakeRevenge(this.me) ? 'judge' : 'revive');
        else this.setSeekMenu(!this.seekMenuOpen);
      }
      if (this.seekMenuOpen) {
        if (e.code === 'Escape') this.setSeekMenu(false);
        const choice = SEEK_CHOICES.find((c) => e.code === `Digit${c.key}` || e.code === `Numpad${c.key}`);
        if (choice) this.chooseSeek(choice.kind);
        if (e.code === 'Digit4' || e.code === 'Numpad4') this.senseFriends();
      }
      if (e.code === 'KeyG') this.senseFriends();
      if (e.code === 'KeyB') {
        this.setSeekMenu(false);
        this.setBuildMenu(false);
        this.setRitualMenu(!this.ritualMenuOpen);
      } else if (this.ritualMenuOpen) {
        if (e.code === 'Escape') this.setRitualMenu(false);
        const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
        const b = n ? this.ritualMenu.querySelector<HTMLButtonElement>(`button[data-key="${n}"]`) : null;
        if (b && !b.disabled) b.click();
      }
      if (e.code === 'Tab') {
        e.preventDefault(); // in debug mode: hold Tab for a map of everything; the browser would move focus
        this.tabHeld = true;
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Tab') this.tabHeld = false;
    });
    window.addEventListener('blur', () => (this.tabHeld = false));
    this.buildMenu.addEventListener('mouseover', (e) => {
      const about = (e.target as HTMLElement).closest<HTMLElement>('.cell')?.dataset.about as BuildChoice | undefined;
      // (Between two cells the text stays: no flicker on the way from one to the next.)
      if (!about || about === this.buildAbout) return;
      this.buildAbout = about;
      this.drawBuildAbout();
    });
    this.buildMenu.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b && !b.disabled) this.chooseBuild(b.dataset.kind as BuildChoice);
    });
    this.seekMenu.innerHTML =
      '<div class="title">Find a totem <small>Sixth sense</small></div>' +
      [...SEEK_CHOICES]
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((c) => `<button data-kind="${c.kind}"><kbd>${c.key}</kbd><span class="label">${c.label}</span><span class="cost">${seekCost(c.kind)}</span></button>`)
        .join('')
        .replace(
          '<button data-kind="survival">',
          `<button data-friends="1"><kbd>4</kbd><span class="label"><span class="friend">Friends</span> <small>(also <kbd>G</kbd>)</small></span><span class="cost">${SENSE_COST.friends}</span></button><button data-kind="survival">`,
        ) +
      '<p class="small">A compass leads you to the nearest one for a while, or to each of your friends in this game. <kbd>T</kbd> closes.</p>';
    for (const b of this.seekMenu.querySelectorAll('button')) {
      b.addEventListener('click', () => (b.dataset.friends ? this.senseFriends() : this.chooseSeek(b.dataset.kind as SeekKind)));
    }
  }

  private setSeekMenu(open: boolean) {
    this.seekMenuOpen = open && !this.me.ghost;
    this.seekMenu.style.display = this.seekMenuOpen ? 'block' : 'none';
  }

  private setBuildMenu(open: boolean) {
    this.buildMenuOpen = open && !this.me.ghost;
    this.buildMenu.style.display = this.buildMenuOpen ? 'block' : 'none';
    if (!this.buildMenuOpen) return;
    this.setSeekMenu(false);
    this.setRitualMenu(false);
    this.buildAbout = null;
    this.drawBuildMenu();
  }

  /** The building menu (Z): which shack to build, for how much. */
  private drawBuildMenu() {
    const cell = (key: string, kind: BuildChoice, icon: string, name: string, cost: number, price: string) =>
      `<div class="cell" data-about="${kind}"><button data-key="${key}" data-kind="${kind}"${!this.sim.canPay(this.me, cost, spendOn(kind)) ? ' disabled' : ''}><kbd>${key}</kbd>${icon}<span class="label">${name}<span class="price">${price}</span></span></button></div>`;
    // One that comes in sizes says in its window how much it takes.
    const building = (s: AnyBuilding) =>
      cell(s.key < 10 ? `${s.key}` : ['-', '=', 'R', 'I', 'Y', 'C'][s.key - 10], s.id, buildingTag(s), shackName(s.id), s.sized ? 0 : s.cost, `${s.sized ? 'from ' : ''}◉ ${s.cost}${s.roads ? '+' : ''}`);
    const html =
      '<div class="title">Build <small><kbd>Z</kbd> closes</small></div><div class="grid">' +
      // (0 is for the decorations; the key after it for the tenth building.)
      SHACKS.filter((s) => s.key < 10).map(building).join('') +
      cell('0', 'decor', buildingTag({ sign: SIGNS.plant, color: DECOR_TILE }), '<span class="decor">decorations</span>', DECORATIONS[0].cost, `from ◉ ${DECORATIONS[0].cost}`) +
      SHACKS.filter((s) => s.key >= 10).map(building).join('') +
      cell('O', 'walls', buildingTag({ sign: SIGNS.wall, color: WALL_TILE }), '<span class="walls">town walls</span>', WALL_COST, `◉ ${WALL_COST} a piece`) +
      '</div><p class="about"></p><p class="small">More about prices, upkeep, storms and roads: <kbd>H</kbd>, under <i>Shacks</i>.</p>';
    if (html !== this.buildMenuHtml) this.buildMenu.innerHTML = this.buildMenuHtml = html;
    this.drawBuildAbout();
  }

  /** Under the building menu: what the building you point at is for. */
  private drawBuildAbout() {
    const kind = this.buildAbout;
    const el = this.buildMenu.querySelector('.about');
    if (!el) return;
    const spec = kind && kind !== 'decor' && kind !== 'walls' ? shackSpec(kind) : null;
    const short = (spec ? spec.cost : kind === 'walls' ? WALL_COST : kind ? DECORATIONS[0].cost : 0) - (kind ? this.sim.funds(this.me, spendOn(kind)) : 0);
    el.innerHTML = !kind
      ? 'Point at one to see what it is for.'
      : (spec ? spec.blurb : kind === 'walls' ? `Around a town square, by yourself or together: keeps raiders out for a while. A gate is ◉ ${GATE_COST}.` : 'Flowers, lanterns, gnomes and more. Just for looks.') + (short > 0 ? ` <span class="warn">You are ◉ ${short} short.</span>` : '');
  }

  private chooseBuild(kind: BuildChoice) {
    this.setBuildMenu(false);
    if (kind === 'decor') return this.onDecorate();
    if (kind === 'walls') return this.onWalls();
    if (shackSpec(kind).designed) this.onDesign[kind]?.();
    else this.onPlace(kind);
  }

  /** Another menu opens. */
  closeMenus() {
    this.setSeekMenu(false);
    this.setBuildMenu(false);
    this.setRitualMenu(false);
  }

  private setRitualMenu(open: boolean) {
    this.ritualMenuOpen = open && !this.me.ghost;
    this.ritualMenu.style.display = this.ritualMenuOpen ? 'block' : 'none';
    if (this.ritualMenuOpen) this.drawRitualMenu();
  }

  /** The ritual menu (B): what you can do depends on whether you look for a duel, fight one, or neither. */
  private drawRitualMenu() {
    const me = this.me;
    const sim = this.sim;
    const state = me.duel ? 'duel' : me.duelSeek ? (me.duelSeek.friendsOnly ? 'seekF' : 'seek') : 'free';
    const short = (kind: RitualKind) => me.senseEnergy < SENSE_COST[kind];
    const key = `${state}:${!!me.ritual}:${short('duel')}:${short('compass')}:${short('devil')}:${short('flowerGuide')}`;
    if (key === this.ritualMenuKey) return;
    this.ritualMenuKey = key;
    const button = (n: string, kind: string, label: string, disabled = false, cost?: number) =>
      `<button data-key="${n}" data-kind="${kind}"${disabled ? ' disabled' : ''}><kbd>${n}</kbd><span class="label">${label}</span>` +
      (cost !== undefined ? `<span class="cost">${cost}</span>` : '') +
      '</button>';
    let body = '';
    // Finding the nearest devil or a flower can be done any time: they come last, after the duel's own rituals.
    const devils = sim.hasTotem('devil');
    const find = (n: number) =>
      (!devils
        ? ''
        : button(`${n}`, 'devil', '<span class="devil">Find a devil</span>', !sim.canRitual(me, 'devil'), SENSE_COST.devil) +
      `<p class="small">Keep still for ${DEVIL_RITUAL_SECONDS} s: a compass then points to the nearest devil for ${DEVIL_COMPASS_SECONDS} s.</p>`) +
      button(`${devils ? n + 1 : n}`, 'flowerGuide', '<span class="bloom">Find a flower</span>', !sim.canRitual(me, 'flowerGuide'), SENSE_COST.flowerGuide) +
      `<p class="small">Keep still for ${FLOWER_RITUAL_SECONDS} s: for ${FLOWER_GUIDE_SECONDS} s a compass then leads to the nearest flower, however far, and on to the next when it is gone.</p>`;
    if (state === 'duel') {
      body =
        button('1', 'compass', 'Sense your opponent', !sim.canRitual(me, 'compass'), SENSE_COST.compass) +
        `<p class="small">Keep still for a moment: a compass then points to your opponent for a few seconds. Rituals cost Sixth sense.</p>` +
        find(2);
    } else if (state === 'seek' || state === 'seekF') {
      body =
        `<p class="note">You are looking for a duel${state === 'seekF' ? ' with a friend' : ''}. You are matched with the next player who looks too.</p>` +
        button('1', 'stop', 'Stop looking') +
        find(2);
    } else {
      body =
        button('1', 'duel', '<span class="duel">Duel</span> anyone', short('duel'), SENSE_COST.duel) +
        button('2', 'duelFriends', '<span class="duel">Duel</span> a friend <small>(friends only)</small>', short('duel'), SENSE_COST.duel) +
        `<p class="small">Keep still for a moment to call for a duel (rituals cost Sixth sense). When someone else calls too, you fight with the weapon you carry (a sword is lent if you have none): whoever kills the other takes ${this.here.duel} coins from them. ` +
        `The duel runs in the background: quests, flowers and pigeon shoots go on meanwhile.</p>` +
        find(3);
    }
    this.ritualMenu.innerHTML = '<div class="title">Rituals <small><kbd>B</kbd> closes</small></div>' + body;
    for (const b of this.ritualMenu.querySelectorAll<HTMLButtonElement>('button')) {
      b.addEventListener('click', () => this.chooseRitual(b.dataset.kind!));
    }
  }

  private chooseRitual(kind: string) {
    if (kind === 'duelFriends') {
      const tags = [...friendsByTag().keys()];
      if (!tags.length) {
        this.friendNote = { html: 'You have no friends to duel yet: add their friend codes on the start screen', until: performance.now() / 1000 + 5 };
        this.setRitualMenu(false);
        return;
      }
      this.onRitual('duel', tags);
    } else this.onRitual(kind as RitualKind | 'stop');
    this.setRitualMenu(false);
  }

  /** Sense whether your friends are in this game, and where (G, or 4 on the totem finding screen). */
  private senseFriends() {
    this.friends = friendsByTag();
    const now = performance.now() / 1000;
    if (!this.friends.size) {
      this.friendNote = { html: 'You have no friends to sense yet: add their friend codes on the start screen', until: now + 5 };
    } else if (this.me.senseEnergy < SENSE_COST.friends) {
      this.friendNote = { html: 'Not enough Sixth sense to sense your friends', until: now + 3 };
    } else {
      this.friendNote = null;
      this.onSenseFriends([...this.friends.keys()]);
    }
    this.setSeekMenu(false);
  }

  private chooseSeek(kind: SeekKind) {
    if (this.me.senseEnergy < seekCost(kind) || this.seekMenu.querySelector<HTMLButtonElement>(`button[data-kind="${kind}"]`)?.hidden) return;
    this.onSeek(kind);
    this.setSeekMenu(false);
  }

  update(dt: number) {
    const sim = this.sim;
    const me = this.me;
    this.announceZone();
    // Meters every frame.
    this.stamina.style.width = `${(me.stamina / staminaMax(me.skills)) * 100}%`;
    this.stamina.classList.toggle('exhausted', me.exhausted);
    this.stamina.classList.toggle('winded', !me.exhausted && sim.isWinded(me));
    // Which boots, and how long they last: the bar is shorter in plain shoes.
    const left = Math.max(0, me.bootsUntil - sim.time);
    const bootsText = me.ghost
      ? 'Stamina (Shift)'
      : me.boots === 'plain'
        ? 'Stamina (Shift) · plain shoes: boots at a cobbler'
        : `Stamina (Shift) · ${bootSpec(me.boots)!.name.toLowerCase()} ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    if (bootsText !== this.staminaText) {
      this.staminaText = bootsText;
      this.staminaLabel.textContent = bootsText;
      this.staminaLabel.classList.toggle('wearing-out', me.boots !== 'plain' && left < BOOT_WORN_SECONDS);
    }
    this.sense.style.width = `${(me.senseEnergy / senseMax(me.skills)) * 100}%`;
    const cheapest = me.ghost ? SENSE_COST.revive : Math.min(SENSE_COST.flowerGuide, SENSE_COST.any);
    this.sense.classList.toggle('low', me.senseEnergy < cheapest);
    const senseKey = me.ghost ? (sim.canTakeRevenge(me) ? 'avenger' : 'ghost') : me.quest?.kind === 'revenge' ? 'revenge' : me.quest?.kind === 'law' ? 'law' : 'alive';
    if (this.senseKey !== senseKey) {
      this.senseKey = senseKey;
      this.senseLabel.innerHTML =
        senseKey === 'avenger'
          ? 'Sixth sense · <kbd>Q</kbd> revival totem · <kbd>T</kbd> judge totem · <kbd>G</kbd> friends'
          : senseKey === 'ghost'
            ? 'Sixth sense · <kbd>Q</kbd> the way back · <kbd>G</kbd> friends'
            : senseKey === 'revenge'
              ? 'Sixth sense · <kbd>Q</kbd> your killer · <kbd>T</kbd> totem · <kbd>G</kbd> friends'
              : senseKey === 'law'
                ? 'Sixth sense · <kbd>Q</kbd> nearest outlaw · <kbd>T</kbd> totem · <kbd>G</kbd> friends'
              : 'Sixth sense · <kbd>T</kbd> totem · <kbd>G</kbd> friends · <kbd>B</kbd> rituals · <kbd>Z</kbd> build · <kbd>J</kbd> contracts';
    }
    if (this.ritualMenuOpen) {
      if (me.ghost) this.setRitualMenu(false);
      else this.drawRitualMenu();
    }
    if (this.buildMenuOpen) {
      if (me.ghost) this.setBuildMenu(false);
      else this.drawBuildMenu();
    }
    if (this.seekMenuOpen) {
      if (me.ghost) this.setSeekMenu(false);
      for (const b of this.seekMenu.querySelectorAll('button')) {
        const kind = b.dataset.kind as SeekKind;
        // No such totems in this zone: nothing to find.
        if (!b.dataset.friends) b.hidden = kind === 'any' ? !sim.hasTotem('devil', 'angel', 'survival', 'thief') : !sim.hasTotem(kind as TotemKind);
        b.disabled = me.senseEnergy < (b.dataset.friends ? SENSE_COST.friends : seekCost(kind));
      }
    }
    // How hidden you are while sneaking.
    let stealth = '';
    if (me.sneaking && me.hideWidth !== null) {
      const where = me.cover === 'bush' ? 'in a bush' : me.cover === 'tree' ? 'by a tree' : me.stillFor >= STILL_SECONDS ? 'keeping still' : 'sneaking';
      // Whether anyone has spotted you, or is looking right at you and will if they keep looking.
      const others = sim.players.filter((o) => o !== me);
      const spotted = others.some((o) => sim.canSeePlayer(o, me));
      const watched = !spotted && others.some((o) => o.watching[me.id] !== undefined);
      stealth = spotted
        ? `<span class="eye">◉</span> <b>Spotted</b>, ${where}: someone kept looking right at you <small>(C to stop)</small>`
        : watched
          ? `<span class="eye">◑</span> <b>Hidden</b>, ${where}: someone is looking right at you <small>(C to stop)</small>`
          : `<span class="eye">◐</span> <b>Hidden</b>, ${where}: only seen by whoever keeps looking right at you <small>(C to stop)</small>`;
    } else if (me.sneaking) stealth = '<span class="eye">●</span> <b>Seen</b>: attacking gives you away';
    if (stealth !== this.stealthHtml) {
      this.stealth.innerHTML = this.stealthHtml = stealth;
      this.stealth.style.display = stealth ? 'block' : 'none';
    }
    // Stolen from, but you have not noticed yet: what is gone still shows.
    const unnoticed = me.robbed && !me.robbed.noticed ? me.robbed : undefined;
    const coins = `<span class="coin">◉</span> <b>${me.coins + (unnoticed?.coins ?? 0)}</b> coins <small>· weapons and boots at shacks; clothes and songs at a market, alive or a ghost</small>`;
    if (coins !== this.coinsHtml) this.coins.innerHTML = this.coinsHtml = coins;

    // Compass arrows toward a sensed flower and toward the totem the finding spell leads to.
    const compassRows: string[] = [];
    const arrow = (to: Vec2, color = '') =>
      `<span class="arrow" style="transform:rotate(${-angleDiff(heading(sub(to, me.pos)), this.view.cameraYaw)}rad)${color ? `;color:${color}` : ''}">▲</span>`;
    const sensed = me.sense && me.sense.flowerId !== null ? sim.flower(me.sense.flowerId) : undefined;
    if (me.sense && me.sense.flowerId === null) {
      compassRows.push(`<div class="none">Sensing… no flower grows anywhere</div>`);
    } else if (sensed && sensed.state === 'growing') {
      compassRows.push(`<div>${arrow(sensed.pos)}<span>${Math.round(dist(me.pos, sensed.pos))} m</span></div>`);
    }
    const sought = sim.seekTarget(me);
    if (me.seek && sought && sought.readyAt <= sim.time) {
      compassRows.push(
        `<div class="seek">${arrow(sought.pos, TOTEM_COLORS[sought.kind])}<span>${TOTEM_NAMES[sought.kind]} · ${Math.round(dist(me.pos, sought.pos))} m</span></div>`,
      );
    } else if (me.seek) {
      compassRows.push(`<div class="none">Sensing… no ${me.seek.kind === 'any' ? 'totem' : TOTEM_NAMES[me.seek.kind]} is out right now</div>`);
    }
    // Your duel opponent or your killer, for the few seconds the compass shows them.
    for (const { foe, kind } of sim.foeCompasses(me)) {
      const who = kind === 'mark' ? 'Your target' : kind === 'revenge' ? 'Your killer' : kind === 'law' ? 'Wanted:' : kind === 'devil' ? 'Devil' : 'Opponent';
      compassRows.push(
        `<div class="seek">${arrow(foe.pos, FOE_COLOR)}<span>${who} ${escapeHtml(foe.name)}${foe.ghost ? ' · a ghost for now' : ''} · ${Math.round(dist(me.pos, foe.pos))} m</span></div>`,
      );
    }
    if (me.devilSense && !sim.sensedDevil(me)) {
      compassRows.push(`<div class="none">${me.devilSense.id === null ? 'Sensing… no devil is out right now' : 'The devil you sensed is a devil no more'}</div>`);
    }
    // Everyone always sees where the nobles are: the nearest one you could kill, and what you pay them.
    let lit: Player | undefined;
    for (const q of sim.players) {
      if (q === me || !sim.isRevealed(q) || !sim.isPrey(me, q)) continue;
      if (!lit || dist(me.pos, q.pos) < dist(me.pos, lit.pos)) lit = q;
    }
    if (lit) {
      const n = sim.survivalGroup(lit).length;
      const tax = sim.taxOn(me);
      compassRows.push(
        `<div class="seek">${arrow(lit.pos, NOBLE_COLOR)}<span>Noble ${escapeHtml(lit.name)}${n > 1 ? ` +${n - 1}` : ''}${tax ? ` · <b class="devil">−${tax} ◉</b> taxes` : ''} · kill: +${sim.bountyOn(lit)} · ${Math.round(dist(me.pos, lit.pos))} m</span></div>`,
      );
    }
    const robbed = this.magnetText();
    if (robbed) compassRows.push(`<div class="seek">${robbed}</div>`);
    // Where the coin magnet last glinted: a fresh trail for whoever looks for it.
    const crown = sim.crownNear(me);
    if (crown?.glint && !me.crown && sim.time - crown.glint.at < CROWN_GLINT_EVERY) {
      compassRows.push(
        `<div class="seek">${arrow(crown.glint.pos, CROWN)}<span>The magnet glinted here ${Math.round(sim.time - crown.glint.at)} s ago · ${Math.round(dist(me.pos, crown.glint.pos))} m</span></div>`,
      );
    }
    // The contracts of other players that you took: the way to what you protect, and whom to kill (Q shows where they are).
    for (const o of sim.contracts) {
      if (!o.takers.includes(me.id)) continue;
      const at = o.kind === 'protect' ? sim.contractAt(o) : undefined;
      const danger = o.kind === 'protect' && sim.players.some((q) => sim.endangers(q, o));
      compassRows.push(
        `<div class="seek">${at ? arrow(at, CONTRACT_COLOR) : ''}<span>${contractTitle(o, me)}${o.kind === 'kill' ? ` ◉ ${o.pay}` : ''} · ${contractLeft(o, sim.time)}` +
          (at ? ` · ${Math.round(dist(me.pos, at))} m` : o.kind === 'kill' && !me.ghost ? ' · <kbd>Q</kbd> shows the way' : '') +
          (danger ? ' · <b class="devil">in danger!</b>' : '') +
          '</span></div>',
      );
    }
    for (const way of golfWays(sim, me)) compassRows.push(`<div class="seek">${arrow(way.pos, way.color)}<span>${way.text}</span></div>`);
    if (me.duelSeek && !me.ritual) {
      compassRows.push(`<div class="none">Looking for a duel${me.duelSeek.friendsOnly ? ' with a friend' : ''}… <kbd>B</kbd> to stop</div>`);
    }
    // A friend calls for a duel with a friend: tell you how to answer, for as long as they wait.
    if (!me.duelSeek) {
      for (const q of sim.players) {
        if (q === me || !q.duelSeek?.friendsOnly || !q.tag || !this.friends.has(q.tag)) continue;
        const nick = escapeHtml(this.friends.get(q.tag)?.name || q.name);
        const how = me.duel ? 'after your duel, ' : me.ghost ? 'once alive, ' : '';
        compassRows.push(
          `<div class="seek">${arrow(q.pos, FRIEND_COLOR)}<span><span class="duel">${nick} wants to duel a friend</span> · ${how}<kbd>B</kbd> to answer</span></div>`,
        );
      }
    }
    // Your friends in this game, each with a compass arrow.
    if (me.friendSense) {
      const found = sim.sensedFriends(me);
      if (!me.friendSense.ids.length) compassRows.push('<div class="none">None of your friends is in this game</div>');
      else if (!found.length) compassRows.push('<div class="none">Your friends left this game</div>');
      for (const q of found) {
        const nick = (q.tag && this.friends.get(q.tag)?.name) || q.name;
        const name = nick === q.name ? escapeHtml(nick) : `${escapeHtml(nick)} <small>(${escapeHtml(q.name)})</small>`;
        compassRows.push(
          `<div class="seek">${arrow(q.pos, FRIEND_COLOR)}<span>${name}${q.ghost ? ' · ghost' : ''} · ${Math.round(dist(me.pos, q.pos))} m</span></div>`,
        );
      }
    }
    if (this.friendNote && this.friendNote.until > performance.now() / 1000) compassRows.push(`<div class="none">${this.friendNote.html}</div>`);
    this.compass.style.display = compassRows.length ? 'block' : 'none';
    const compassHtml = compassRows.join('');
    if (this.compassHtml !== compassHtml) this.compass.innerHTML = this.compassHtml = compassHtml;

    this.power.show(this.view.golfShot);

    this.slowTimer -= dt;
    if (this.slowTimer > 0) return;
    this.slowTimer = 0.1;

    // Finding a totem is a happy moment (not at the very start, for what is already in view).
    const fresh = this.memory.update(sim, me);
    if (this.memoryPrimed) for (const t of fresh) this.celebrate(t);
    this.memoryPrimed = true;

    this.warnOfAvengers();
    this.crownNews();
    this.golfNews();
    this.news();

    // Status line: what is going on, in one line (see statusLine.ts).
    const status = statusLine(sim, me);
    this.more = status.more;
    const statusHtml = `${status.html} <small class="more"><kbd>H</kbd> more</small>`;
    if (statusHtml !== this.statusHtml) this.status.innerHTML = this.statusHtml = statusHtml;

    // Contextual prompt.
    let prompt = '';
    this.gate = null;
    const townGate = sim.gateBy(me);
    const totem = sim.usableTotem(me);
    const gathering = sim.gatheringNear(me);
    const noWeapon = me.carried && me.carried !== 'shield' ? '' : ' · <span class="warn">you have no weapon to kill with</span>';
    const gate = sim.gateAt(me);
    // Whose pockets you are at, once you sneak.
    const mark = me.sneaking ? sim.stealMark(me) : undefined;
    const nearQuestTotem = sim.totems.find(
      (t) => t.kind !== 'revive' && t.kind !== 'judge' && t.readyAt <= sim.time && dist(me.pos, t.pos) < 4,
    );
    const challenge = me.ghost ? undefined : sim.challengeAt(me.pos);
    if (sim.isStunned(me)) prompt = `<span class="warn">Stunned by a stone${me.unwelcome ? `: you joined ${FULL_PLACE[me.unwelcome.place]}` : ''}!</span>`;
    else if (this.placing)
      prompt = this.placing.problem
        ? `<span class="warn">You cannot build here: ${this.placing.problem}</span>${this.roadsCost() ? ' · digits: roads on and off' : ''} · <kbd>X</kbd> cancels`
        : `<kbd>F</kbd>/click: build ${this.placing.town ? `the town square of ${escapeHtml(this.placing.town)}` : shackSpec(this.placing.kind).article} here for ◉ ${shackCost(this.placing) + this.roadsCost()}${this.placingText(this.placing.kind)} · mouse wheel or <kbd>Z</kbd>: turn it · <kbd>X</kbd> cancels`;
    else if (this.walls?.on) prompt = this.walls.prompt();
    else if (this.decorating) {
      const { kind, color, problem } = this.decorating;
      const dye = DECOR_COLORS[color];
      prompt =
        (problem ? `<span class="warn">You cannot put it here: ${problem}</span>` : `<kbd>F</kbd>/click: put down ${decorSpec(kind).article} for ◉ ${decorSpec(kind).cost} <small>(${sim.decorCount(me)} of ${DECOR_MAX} standing)</small>`) +
        ` · <kbd>1</kbd>–<kbd>${DECOR_COLORS.length}</kbd>: colour <span class="swatch" style="background:${hex(dye.color)}"></span> · mouse wheel or <kbd>Z</kbd>: turn it · <kbd>X</kbd>: done`;
    } else if (me.ritual)
      prompt = `${me.ritual.kind === 'duel' ? 'Calling for a duel' : me.ritual.kind === 'devil' ? 'Sensing the nearest devil' : me.ritual.kind === 'flowerGuide' ? 'Sensing the way to a flower' : 'Sensing your opponent'}… keep still · ${Math.round(sim.ritualProgress(me) * 100)}%`;
    else if (me.steal) prompt = `Picking ${escapeHtml(sim.player(me.steal.victim)?.name ?? '')}'s pocket… ${sim.feelsThief(sim.player(me.steal.victim) ?? me) ? '<span class="warn">they feel something!</span>' : 'stay behind them'} · ${Math.round(sim.stealProgress(me) * 100)}%`;
    else if (me.crate !== null) prompt = `<kbd>E</kbd>: put the crate ${sim.wagonBy(me) ? 'in the wagon' : 'down'}`;
    else if (sim.takeableCrate(me) && !this.shopOpen()) {
      const c = sim.takeableCrate(me)!;
      const [best] = crateBuyers(sim, c);
      prompt = `<kbd>E</kbd>: take a ${escapeHtml(crateName(c))}${best ? ` · <b>+${best.pay}</b> in ${escapeHtml(best.name)}` : ''}`;
    } else if (totem?.kind === 'revive') {
      const left = totem.charges ?? 1;
      prompt = `<kbd>E</kbd>: come back to life <small>(${left} left)</small>`;
    } else if (totem?.kind === 'judge')
      prompt = `<kbd>E</kbd>: come back for <b class="devil">revenge</b> on ${escapeHtml(sim.player(me.revengeOn!)?.name ?? '')}, up to ${sim.revengePay(me.pos, me.robbedOf)} coins`;
    else if (totem?.kind === 'devil') {
      const others = sim.packWaiting(totem).filter((q) => q !== me);
      const names = others.length > 2 ? `${others.length} others` : others.map((q) => escapeHtml(q.name)).join(' and ');
      const seconds = sim.world.zoneAt(totem.pos).war ? PACK_SECONDS : DEVIL_QUEST_SECONDS;
      prompt = `<kbd>E</kbd>: become a <b class="devil">devil</b>${others.length ? ` with ${names}` : ''} for ${fmt(seconds)} · kill for coins${noWeapon}`;
    } else if (nearQuestTotem?.kind === 'devil' && !me.quest && !me.ghost && sim.packWaiting(nearQuestTotem).includes(me))
      prompt = 'Whoever presses <kbd>E</kbd> at the totem makes you a <b class="devil">devil</b> too: step out if you do not want that';
    else if (totem?.kind === 'survival')
      prompt = '<kbd>E</kbd>: become a <b class="survival">noble</b> · people near you pay you, but everyone sees you';
    else if (gathering && !me.ghost)
      prompt = me.quest
        ? `<b>Nobility</b> in ${Math.ceil(gathering.gatherUntil! - sim.time)} s · finish your quest first to join`
        : `<b>Nobility</b> in ${Math.ceil(gathering.gatherUntil! - sim.time)} s · stay in the ring to join`;
    else if (totem?.kind === 'law')
      prompt = `<kbd>E</kbd>: <b class="law">hunt for the law</b> for ${fmt(LAW_QUEST_SECONDS)}: kill who is wanted, and take their fine${me.carried === 'shield' ? ' · <span class="warn">a shield does not kill</span>' : ''}`;
    else if (nearQuestTotem?.kind === 'law' && !me.quest && !me.ghost)
      prompt = `<b class="law">Law totem</b>: ${sim.isOutlaw(me) ? 'whoever takes its quest hunts you' : 'nobody broke the law now'}`;
    else if (totem?.kind === 'thief')
      prompt = `<kbd>E</kbd>: become a <b class="thief">thief</b> for ${fmt(THIEF_QUEST_SECONDS)} · then stealing from people is no crime`;
    else if (totem?.kind === 'angel')
      prompt = `<kbd>E</kbd>: become an <b class="angel">angel</b> for ${fmt(ANGEL_QUEST_SECONDS)} · kill or disarm devils${me.carried ? '' : ' · <span class="warn">you have no weapon</span>'}`;
    else if (nearQuestTotem && !me.ghost && me.quest) prompt = 'Finish your quest first';
    else if (me.ghost) prompt = sim.shopAt(me) && !this.shopOpen() ? '<kbd>E</kbd>: open the market' : reviverPrompt(sim, me);
    else if (!this.shopOpen() && golfPrompt(sim, me, this.view.golfShot)) prompt = golfPrompt(sim, me, this.view.golfShot);
    else if (sim.grabbable(me) && !this.shopOpen()) {
      const name = weaponSpec(sim.grabbable(me)!.weapon)!.name.toLowerCase();
      prompt = me.carried
        ? `<kbd>E</kbd>: swap your ${weaponSpec(me.carried)!.name.toLowerCase()} for the ${name}`
        : `<kbd>E</kbd>: pick up the ${name}`;
    } else if (sim.takeableCrown(me)) {
      const wearer = sim.player(sim.takeableCrown(me)!.wearer ?? -1);
      prompt = wearer ? `<kbd>E</kbd>: take the coin magnet from ${escapeHtml(wearer.name)}!` : '<kbd>E</kbd>: put on the coin magnet, and steal';
    } else if (mark)
      prompt = mark.problem
        ? `You cannot steal from ${escapeHtml(mark.victim.name)}: ${mark.problem}`
        : `Hold <kbd>E</kbd>: steal ${sim.cargoToSteal(me, mark.victim) ? 'a crate ' : ''}from ${escapeHtml(mark.victim.name)} · stay behind them${me.quest?.kind === 'thief' ? '' : ' · <span class="warn">against the law</span>'}`;
    else if (gate && sim.gateOf(gate))
      prompt = sim.warpProgress(me) > 0
        ? `Teleporting… · ${Math.round(sim.warpProgress(me) * 100)}%`
        : `Hold <kbd>E</kbd>: teleport ${this.where(sim.gateOf(gate)!.pos)}`;
    else if (gate) prompt = 'This teleporter needs a second one: <kbd>Z</kbd> builds it';
    else if (sim.challengeTotemFor(me) && !sim.servable(me) && !this.shopOpen()) {
      this.more = { page: 'shacks', at: 'challenge' };
      prompt = `<kbd>E</kbd>: <b class="challenge">challenge the gods</b> for ${fmt(CHALLENGE_SECONDS)} · keep-up, deer and cattle around here get harder, and pay ×${CHALLENGE_PAY}`;
    }
    else if (sim.shackAt(me) && !sim.servable(me))
      prompt = this.shopOpen() ? '' : sim.shopAt(me) ? '<kbd>E</kbd>: open the market' : `<kbd>E</kbd>: see what the ${shackName(sim.shackAt(me)!.kind)} sells${sim.shackAt(me)!.price === 1 ? '' : ` <small>(${priceText(sim.shackAt(me)!.price)})</small>`}`;
    else if (sim.monumentAt(me) && !sim.servable(me))
      prompt = this.shopOpen() ? '' : `<kbd>E</kbd>: read ${sim.monumentAt(me)!.owner === me.id ? 'your' : `${escapeHtml(sim.monumentAt(me)!.ownerName)}'s`} monument`;
    else if (sim.mapTableAt(me) && !sim.servable(me)) prompt = this.shopOpen() || me.readingMap !== undefined ? '' : mapTablePrompt(sim, sim.mapTableAt(me)!, me);
    else if (sim.waypointBy(me) && !sim.servable(me))
      prompt = this.shopOpen() ? '' : upkeepPrompt(sim, sim.waypointBy(me)!, me);
    else if (squarePrompt(sim, me) && !sim.servable(me)) prompt = this.shopOpen() ? '' : squarePrompt(sim, me);
    else if (reviverPrompt(sim, me) && !sim.servable(me)) prompt = this.shopOpen() ? '' : reviverPrompt(sim, me);
    else if (sim.servable(me)) prompt = '<kbd>E</kbd>: get a ball · <kbd>Space</kbd>: jump into it';
    else if (me.pickTarget !== null) prompt = sim.cutsMeat(me) ? 'Cutting meat…' : 'Picking…';
    else if (townGate && sim.gateToTurn(me)) {
      this.gate = townGate.id;
      this.more = { page: 'walls', at: 'gates' };
      prompt = townGate.open ? 'Gate open for everyone · <kbd>E</kbd>: only for the town' : 'Gate only for the town · <kbd>E</kbd>: open for everyone';
    } else if (townGate && !townGate.open && !townGate.ajar) {
      this.more = { page: 'walls', at: 'gates' };
      prompt = `<span class="warn">Closed gate: only for ${escapeHtml(sim.squareOf(townGate.center)?.town ?? 'the town')}</span>`;
    }
    else if (sim.meatBy(me)) prompt = `Hold <kbd>E</kbd> for ${MEAT_SECONDS} s: cut a piece of meat, <b>+${sim.payAt(me.pos).meat}</b>`;
    else if (sim.pickableMushroom(me)) prompt = `Hold <kbd>E</kbd> for ${MUSHROOM_PICK_TIME} s: pick the mushroom, <b>+${this.pickedMushroomPay()}</b>`;
    else if (sim.growingFlowers().some((f) => sim.canSee(me, f) && dist(f.pos, me.pos) <= 1.6))
      prompt = 'Hold <kbd>E</kbd>: pick';
    else if (challenge && within(challenge.pos, me.pos, CHALLENGE_TOTEM_REACH)) {
      this.more = { page: 'shacks', at: 'challenge' };
      prompt = `<b class="challenge">The gods are challenged</b>, ${fmt(challenge.challengeUntil! - sim.time)} left · keep-up, deer and cattle around here pay ×${CHALLENGE_PAY}`;
    }
    // What you stand at tells more than what goes on around you.
    const near = totem ?? nearQuestTotem ?? gathering;
    if (near) this.more = { page: 'quests', at: TOTEM_PLACES[near.kind] };
    else if (mark) this.more = { page: 'sneaking', at: 'pockets' };
    else if (!me.bones && bonesWarning(sim, me)) this.more = { page: 'bones' };
    // Someone's contract within reach: J, next to what E does here.
    if (!me.ghost && !this.placing && !this.walls?.on && !me.ritual && !this.shopOpen()) {
      const o = sim.contractsNear(me).find((x) => x.target !== me.id || x.kind === 'protect');
      if (o) prompt = `${prompt ? `${prompt} · ` : ''}<kbd>J</kbd>: contract · ${contractTitle(o, me)} ◉ ${o.pay}${o.kind === 'kill' ? '' : ' a minute'}`;
    }
    // A bike or a zeppelin: what X does, next to what E does here.
    const riding = me.ride ? sim.bike(me.ride.vehicle) : undefined;
    const ship = me.ride ? sim.zeppelin(me.ride.vehicle) : undefined;
    if (me.ride && me.ride.vehicle < 0) {
      prompt = lookoutPrompt(sim, me, this.view.spyTarget());
      this.more = { page: 'shacks', at: 'watchtowers' };
    } else if (me.ride && riding) {
      const left = riding.until - sim.time;
      const lasts = `${left < 10 ? `<span class="warn">${fmt(left)}</span>` : fmt(left)} left`;
      prompt =
        me.ride.phase === 'on' ? 'Getting on…'
        : me.ride.phase === 'off' ? 'Getting off…'
        : `${riding.wagon ? wagonPrompt(sim, me, riding) : ''}<kbd>X</kbd>: get off${me.ride.seat === 'driver' ? '' : ' · you can attack'} · ${lasts}`;
    } else if (me.ride && ship) {
      const left = ship.until - sim.time;
      prompt =
        me.ride.phase === 'on' ? 'Climbing up…'
        : me.ride.phase === 'off' ? 'Climbing down…'
        : `${sim.canLeave(ship) ? '<kbd>X</kbd>: climb down' : `<span class="warn">${sim.world.waterName(ship.pos)} below: you cannot climb down</span>`}${me.ride.seat === 'driver' ? '' : ' · you can shoot'} · ` +
          `${left < 60 ? `<span class="warn">${fmt(left)}</span>` : fmt(left)}, or ${ship.hp <= ZEPPELIN_HP / 3 ? `<span class="warn">${ship.hp}</span>` : ship.hp} hit${ship.hp === 1 ? '' : 's'} left`;
    } else if (!me.ritual && !this.placing && !this.walls?.on && !this.shopOpen()) {
      const at = sim.boardable(me);
      const up = at ? undefined : sim.boardableZeppelin(me);
      if (!at && !up && sim.climbable(me)) prompt = `${prompt ? `${prompt} · ` : ''}<kbd>X</kbd>: climb the watchtower`;
      if (up) {
        const whose = up.zeppelin.owner === me.id ? 'your zeppelin' : `${escapeHtml(up.zeppelin.ownerName)}'s zeppelin`;
        const what = up.seat === 'driver' ? `<kbd>X</kbd>: steer ${whose}` : `<kbd>X</kbd>: climb aboard ${whose}`;
        prompt = prompt ? `${prompt} · ${what}` : what;
      }
      if (at) {
        const owner = at.bike.owner !== me.id ? sim.player(at.bike.owner) : undefined;
        const whose = owner ? `${escapeHtml(owner.name)}'s ${bikeName(at.bike)}` : `the ${bikeName(at.bike)}`;
        const what =
          at.seat === 'passenger' ? `<kbd>X</kbd>: get on ${at.bike.wagon ? 'the bench' : 'the back'} of ${whose}` : owner ? `<kbd>X</kbd>: steal ${whose}` : `<kbd>X</kbd>: get on ${whose}`;
        prompt = prompt ? `${prompt} · ${what}` : `${what} <small>(${fmt(at.bike.until - sim.time)} left)</small>`;
      }
    }
    // Close to a storm: what Y does. With a kite up, that is all there is to say.
    const kite = this.placing || this.walls?.on || me.ritual || this.shopOpen() ? '' : kiteText(sim, me);
    if (me.kite !== null || (kite && !prompt)) this.more = { page: 'kites' };
    if (kite) prompt = me.kite !== null || !prompt ? kite : `${prompt} · ${kite}`;
    // A skeleton can do none of all that.
    if (me.bones) prompt = '';
    this.prompt.innerHTML = prompt;
    this.prompt.style.display = prompt ? 'block' : 'none';

    // Leaderboard: the top 8, plus your own place if you are further down.
    // (What the bone curse takes and gives shows only when it is over; skeleton zero is not a player.)
    const has = (p: Player) => (p === me ? p.coins : sim.shownCoins(p));
    const rows = sim.headcount().sort((a, b) => has(b) - has(a));
    const row = (p: Player, i: number) =>
      `<div class="row${p.id === me.id ? ' me' : ''}"><span>${i + 1}.</span><span class="dot" style="background:${hex(p.color)}"></span><span class="name">${escapeHtml(p.name)}</span><span class="val">◉ ${has(p) + (p === me ? (unnoticed?.coins ?? 0) : 0)}</span></div>`;
    const myPlace = rows.indexOf(me);
    const html =
      `<div class="title">Coins${rows.length > 8 ? ` <small>(${rows.length} players)</small>` : ''}</div>` +
      rows.slice(0, 8).map(row).join('') +
      (myPlace >= 8 ? '<div class="row gap">…</div>' + row(me, myPlace) : '');
    if (this.boardHtml !== html) this.board.innerHTML = this.boardHtml = html;

    // The whole pyramid, when the bone curse is over: for whoever had a part in it or is where it went about.
    const last = sim.pyramids[sim.pyramids.length - 1];
    if (this.shownPyramid === null) this.shownPyramid = last?.id ?? 0;
    else if (last && last.id > this.shownPyramid) {
      this.shownPyramid = last.id;
      if (last.chain.some((l) => l.id === me.id) || sim.world.zoneAt(me.pos).cursed) this.showCard(pyramidCard(last, me), 40, 'wide');
    }

    // Result card for games the player took part in.
    while (this.shownResults < sim.results.length) {
      const r = sim.results[this.shownResults++];
      if (r.picks[me.id] !== undefined || dist(me.pos, r.center) < 30) this.showResult(r);
    }

    this.drawMinimap();
    // The big map: on a map table, or with Tab in debug mode.
    this.setBigMap(me.readingMap !== undefined || (this.tabHeld && this.view.debug));
    if (this.bigMapOpen) this.drawBigMap();
  }

  private setBigMap(open: boolean) {
    if (open === this.bigMapOpen) return;
    this.bigMapOpen = open;
    $('bigmap-wrap').style.display = open ? 'flex' : 'none';
    $('map-note').innerHTML = this.me.readingMap !== undefined ? 'You look at the map table: <kbd>E</kbd>, <kbd>Esc</kbd> or walking away ends it' : 'Debug mode: everything there is';
  }

  /** The big map (one zone wide, see mapView), north up, sized to fill the screen. */
  private drawBigMap() {
    const c = this.bigMap;
    const size = Math.floor(Math.min(window.innerWidth, window.innerHeight) * 0.9 * Math.min(2, window.devicePixelRatio || 1));
    if (c.width !== size) c.width = c.height = size;
    const { x, z, range } = this.mapView();
    this.drawMap(c, x, z, range, 1.8 * (size / 900), this.view.debug);
    this.nameVillages(c, 1.8 * (size / 900));
    this.drawMarks(c, 1.8 * (size / 900));
  }

  /** On a map table: who and what was spotted from a watchtower of its town, where that was, fainter the longer ago. */
  private drawMarks(c: HTMLCanvasElement, k: number) {
    const { sim, me } = this;
    const table = sim.shacks.find((s) => s.id === me.readingMap);
    if (!table) return;
    const ctx = c.getContext('2d')!;
    const view = this.mapView();
    const s = c.width / (view.range * 2);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.font = `bold ${8 * k}px system-ui, sans-serif`;
    // (Players on top.)
    for (const m of sim.marksOn(table).sort((a, b) => +(a.kind === 'player') - +(b.kind === 'player'))) {
      const x = c.width / 2 + (m.pos.x - view.x) * s;
      const y = c.width / 2 + (m.pos.z - view.z) * s;
      ctx.globalAlpha = Math.max(0.25, 1 - (sim.time - m.at) / MARK_SECONDS);
      if (m.kind !== 'player') {
        const icon = m.kind === 'totem' ? m.totem! : m.kind;
        const [color, size] = m.kind === 'totem' ? [TOTEM_COLORS[m.totem!], totemSize(m.totem!)] : m.kind === 'flower' ? [hex(m.color!), 0.6] : [ICON_COLORS[m.kind], m.kind === 'bull' ? 1 : m.kind === 'cow' || m.kind === 'meat' ? 0.55 : 0.75];
        drawIcon(ctx, ICONS[icon], x, y, size * k, color);
        continue;
      }
      const q = sim.player(m.of);
      if (!q || q === me) continue;
      const color = hex(m.bones ? BONE_COLOR : q.color);
      ctx.fillStyle = color;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5 * k;
      ctx.beginPath();
      ctx.arc(x, y, 4 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // (No name gives away who a skeleton is.)
      if (!m.bones) {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
        ctx.lineWidth = 2.5 * k;
        ctx.fillStyle = '#fff';
        ctx.strokeText(q.name, x, y - 7 * k);
        ctx.fillText(q.name, x, y - 7 * k);
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * What the big map shows: as much as one zone (all nine of the full world at once are too full to read), with you in the
   * middle, but not past the edges of the world. So in a world of one zone it is the whole map. `range`: from its middle to its edge.
   */
  private mapView() {
    const { halfX, halfZ, stripWidth } = this.sim.world;
    const range = stripWidth / 2;
    const within = (at: number, half: number) => Math.max(range - half, Math.min(half - range, at));
    return { x: within(this.me.pos.x, halfX), z: within(this.me.pos.z, halfZ), range };
  }

  /** On the big map, for the living (and in debug mode): the towns by name, with how the prices in every village compare to the usual ones; and lone shops with other prices. */
  private nameVillages(c: HTMLCanvasElement, k: number) {
    const { sim, me } = this;
    if (me.ghost && !this.view.debug) return;
    const ctx = c.getContext('2d')!;
    const view = this.mapView();
    const s = c.width / (view.range * 2);
    const x = (p: Vec2) => c.width / 2 + (p.x - view.x) * s;
    const y = (p: Vec2) => c.width / 2 + (p.z - view.z) * s;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3 * k;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    const write = (text: string, at: number, line: number, size: number, color: string) => {
      ctx.font = `bold ${size * k}px system-ui, sans-serif`;
      ctx.fillStyle = color;
      ctx.strokeText(text, at, line);
      ctx.fillText(text, at, line);
    };
    const prices = (shops: Shack[], at: number, line: number) => {
      const off = Math.round((shops.reduce((sum, x) => sum + x.price, 0) / shops.length - 1) * 100);
      if (off) write(`${Math.abs(off)}% ${off > 0 ? 'dearer' : 'cheaper'}`, at, line, 7, off > 0 ? '#ffb3a0' : '#a8f0a0');
      return off !== 0;
    };
    const all = villages(sim.shacks);
    for (const v of all) {
      const top = Math.min(...v.shops.map((shop) => y(shop.pos))) - 9 * k;
      const priced = prices(v.shops, x(v.center), top);
      if (!v.name) continue;
      const side = v.owner === me.id ? ' (yours)' : sim.world.zoneAt(v.center).war && v.name === me.village ? ' (your town)' : '';
      write(v.name + side, x(v.center), top - (priced ? 9 * k : 0), 9, '#fff3c4');
    }
    // A town of one shop, or none (yet).
    for (const t of sim.shacks) if (t.town && !all.some((v) => v.name === t.town)) write(t.town, x(t.pos), y(t.pos) - 9 * k, 9, '#fff3c4');
    for (const shop of sim.shacks) if (isShop(shop.kind) && !all.some((v) => v.shops.includes(shop))) prices([shop], x(shop.pos), y(shop.pos) - 9 * k);
  }

  /** Those who are in it with you: your fellow nobles or your pack of devils, still alive, without you. */
  private mates(): Player[] {
    return [...this.sim.survivalGroup(this.me), ...this.sim.packOf(this.me)].filter((q) => q !== this.me);
  }

  private where(c: Vec2) {
    return whereFrom(this.me, c);
  }

  /** What the roads of the waypoint being placed cost. */
  private roadsCost() {
    return (this.roadPlan?.chosen() ?? []).reduce((sum, r) => sum + r.cost, 0);
  }

  /** What the kind being placed has to say about this spot. */
  private placingText(kind: ShackKind) {
    const { sim, me } = this;
    return shackSpec(kind).placing?.({ sim, me, at: sim.buildSpot(me, this.view.cameraYaw), plan: this.roadPlan ?? null, where: (p) => this.where(p) }) ?? '';
  }

  /** Short banners: someone damages or brings down a shack you built, steals from you, or you stole something. */
  private news() {
    const primed = this.newsSeq >= 0;
    for (const e of this.sim.events) {
      if (e.seq <= this.newsSeq) continue;
      this.newsSeq = e.seq;
      if (!primed) continue;
      const own = e.involves[0] === this.me.id;
      if (own && e.type === 'caught') this.pop(`☠ ${e.text}<br><small>Catch one to win it back, two to profit</small>`, 'threat');
      if (own && e.type === 'catch') this.pop(`☠ ${e.text}`);
      if (own && e.type === 'steal') this.pop(escapeHtml(e.text.replace(this.me.name, 'You')));
      if (own && e.type === 'stealAlert') this.pop('⚠ Someone is at your pockets!<br><small>Turn around!</small>', 'threat');
      if (e.type === 'stealCaught' && e.involves.includes(this.me.id)) this.pop(escapeHtml(own ? e.text.replace(this.me.name, 'You') : `${this.sim.player(e.involves[0])?.name ?? 'Someone'} turned around and caught you!`), own ? '' : 'threat');
      if (own && e.type === 'robbed') this.pop(`⚠ ${escapeHtml(e.text.replace(`${this.me.name} was`, 'You were'))}`, 'threat');
      if (own && e.type === 'karma') this.pop(`☯ ${escapeHtml(e.text.replace(this.me.name, 'You'))}`, 'threat');
      if (own && e.type === 'law') this.pop(`⚖ You broke the law!<br><small>For ${WANTED_SECONDS / 60} minutes anyone can hunt you for it, and take your fine</small>`, 'threat');
      if (e.type === 'challenge' && e.involves.includes(this.me.id)) this.pop(`⚡ ${escapeHtml(own ? e.text.replace(this.me.name, 'You') : e.text)}`);
      if (e.type === 'challengeEnd' && e.involves.includes(this.me.id)) this.pop(`⚡ ${escapeHtml(e.text)}`);
      if (own && e.type === 'village') this.pop(`⚔ ${escapeHtml(e.text.replace(`${this.me.name} belongs`, 'You belong'))}`);
      // A pack of devils: you are in it, or it set out close by.
      if (e.type === 'pack' && (e.involves.includes(this.me.id) || (e.at && within(this.me.pos, e.at, PACK_NEWS_RANGE)))) this.pop(`😈 ${escapeHtml(e.text)}`, e.involves.includes(this.me.id) ? '' : 'threat');
      if (own && e.type === 'crateSold') this.pop(`◉ ${escapeHtml(e.text.replace(this.me.name, 'You'))}`);
      if (own && e.type === 'crateDrop' && e.kind === 'bad') this.pop(`⚠ ${escapeHtml(e.text.replace(this.me.name, 'You'))}!<br><small>It lies there for ${CRATE_LIES} s, for whoever takes it first</small>`, 'threat');
      if (own && e.type === 'weaponWorn') this.pop(`${escapeHtml(e.text.replace(`${this.me.name}'s`, 'Your'))}: buy a new one at a shack`);
      if ((e.type === 'upkeepLow' || e.type === 'upkeepOut') && e.involves.includes(this.me.id)) this.pop(`⚠ ${escapeHtml(e.text.replace(`${this.me.name}'s`, e.text.startsWith(this.me.name) ? 'Your' : 'your'))}!`, 'threat');
      if (own && e.type === 'upkeepBack') this.pop(`◉ ${escapeHtml(e.text.replace(this.me.name, 'You'))}`);
      // How the contracts you made or took end (the first involved is who took it; for one that just ran out, who made it).
      if ((e.type === 'contractTaken' && !own) || e.type === 'contractDone' || e.type === 'contractLost' || e.type === 'contractOver') {
        if (e.involves.includes(this.me.id)) this.pop(`📜 ${escapeHtml(e.text)}`, own && e.type === 'contractLost' ? 'threat' : '');
        continue;
      }
      if (e.type === 'donate' && !own && e.involves.includes(this.me.id)) this.pop(`◉ ${escapeHtml(e.text.replace(`${this.me.name}'s`, 'your'))}`);
      if ((e.type !== 'shackHit' && e.type !== 'shackDown') || e.involves.at(-1) !== this.me.id) continue;
      if (e.type === 'shackHit' && e.text.endsWith(' monument')) {
        if (this.sim.time < this.monumentNewsAt) continue;
        this.monumentNewsAt = this.sim.time + 8;
      }
      this.pop(`⚠ ${escapeHtml(e.text.split(' (')[0].replace(`${this.me.name}'s`, 'your'))}!`, 'threat');
    }
    if (!primed) this.newsSeq = Math.max(0, this.newsSeq);
  }

  /**
   * Someone you killed came back for revenge: a banner the moment they swear it, and a
   * warning line for as long as it lasts. You learn who and for how long, not where they are.
   */
  private warnOfAvengers() {
    const sim = this.sim;
    const avengers = sim.avengersOn(this.me);
    const fresh = avengers.filter((q) => !this.avengers.has(q.id));
    this.avengers = new Set(avengers.map((q) => q.id));
    if (fresh.length) {
      const names = fresh.map((q) => `<b>${escapeHtml(q.name)}</b>`).join(' and ');
      this.pop(`⚠ ${names} ${fresh.every((q) => q.quest!.kind === 'revenge') ? 'swore revenge on you' : `${fresh.length === 1 ? 'is' : 'are'} after you`}!`, 'threat');
    }
    const bones = bonesWarning(sim, this.me);
    const lines = avengers.map(
      (q) => `⚠ <b>${escapeHtml(q.name)}</b> ${q.quest!.kind === 'revenge' ? 'wants revenge' : 'hunts you for the law'} · ${fmt(q.quest!.until - sim.time)}`,
    );
    const crimes = this.me.crimes ?? [];
    if (crimes.length) lines.unshift(`⚖ You are <b>wanted</b>${crimes.length > 1 ? ` for ${crimes.length} crimes` : ''} · ${fmt(crimes.at(-1)!.until - sim.time)}`);
    // Someone took a contract to kill you: you learn who paid, not who is coming.
    for (const o of sim.contracts) {
      if (o.kind === 'kill' && o.target === this.me.id && o.takers.length)
        lines.push(`⚠ <b>${escapeHtml(o.byName)}</b> put ◉ ${o.pay} on your head · ${contractLeft(o, sim.time)}`);
    }
    // Bots that mind you joining a full place: what for, and what to do about it.
    const angry = this.me.unwelcome;
    const hunters = (angry?.hunters ?? []).flatMap((id) => sim.player(id) ?? []);
    if (angry && this.me.ghost) {
      const killer = hunters.find((q) => q.id === this.me.killedBy);
      if (killer) lines.push(`${EMOTES.angry} <b>${escapeHtml(killer.name)}</b> killed you for joining ${FULL_PLACE[angry.place]}`);
    } else if (angry) {
      const who = hunters.length > 1 ? `<b>${hunters.length} players</b> are` : hunters.length ? `<b>${escapeHtml(hunters[0].name)}</b> is` : '';
      lines.push(`${EMOTES.angry} You joined ${FULL_PLACE[angry.place]}: ${who ? `${who} out to kill you!` : 'leave, or be attacked'}`);
    }
    // A devil close by, seen or not: you learn that one is near, not where (B → Find a devil shows the way).
    if (sim.devilNear(this.me))
      lines.push('⚠ <span class="devil">Devil nearby</span>');
    if (sim.feelsThief(this.me)) lines.unshift('⚠ <b>A thief behind you</b>: turn around!');
    if (bones) lines.unshift(bones);
    const html = lines.join('<br>');
    if (html !== this.threatHtml) {
      this.threatHtml = html;
      this.threat.innerHTML = html;
      this.threat.style.display = html ? 'block' : 'none';
    }
  }

  /** Which zone you are in, as a banner when you arrive. */
  welcome() {
    const { title, danger } = this.sim.world.zoneAt(this.me.pos);
    this.zoneShown = this.sim.world.stripAt(this.me.pos);
    if (danger) this.pop(`${title}<br><small>${danger}</small>`, 'zone');
  }

  /** What the mushroom within reach pays if you start picking it now. */
  private pickedMushroomPay(): number {
    const m = this.sim.pickableMushroom(this.me);
    return m ? this.sim.mushroomPay(m, this.sim.time + MUSHROOM_PICK_TIME) : 0;
  }

  /** What everything pays where you are (see Sim.payAt). */
  private get here() {
    return this.sim.payAt(this.me.pos);
  }

  /** The strip whose zone was last announced. */
  private zoneShown = -1;
  /** In a mixed world: announces a zone once you are well inside it, so walking along a border does not keep popping it up. */
  private announceZone() {
    const w = this.sim.world;
    if (!w.mixed || this.zoneShown < 0) return;
    const mix = w.mixAt(this.me.pos);
    if (mix.length > 1) return;
    if (mix[0].strip === this.zoneShown) return;
    const was = w.strips[this.zoneShown];
    this.zoneShown = mix[0].strip;
    if (w.strips[this.zoneShown].id !== was.id) this.welcome();
  }

  /** What a coin magnet close by takes from you right now: a warning, that also says how close the thief is. */
  private magnetText(): string {
    const { sim, me } = this;
    let take = 0;
    for (const c of sim.crowns) if (sim.hasCrown(c)) take = Math.max(take, sim.crownTake(c, me));
    if (!take) return '';
    const near = take / this.here.crown;
    return `<span class="warn"><b>−${take} ◉</b> coin magnet ${near > 0.7 ? '<b>right next to you</b>' : near > 0.4 ? 'close by' : 'somewhere around'}!</span>`;
  }

  private golfSeq = 0;
  /** What happened in the hole of golf you play: a banner. */
  private golfNews() {
    for (const e of this.sim.events) {
      if (e.seq <= this.golfSeq) continue;
      this.golfSeq = e.seq;
      const news = this.sim.time - e.t > 3 ? null : golfBanner(this.sim, this.me, e);
      if (news) this.pop(news.html, news.bad ? 'threat' : '');
    }
  }

  private crownSeq = 0;
  /** You got the coin magnet, or lost it: a banner. */
  private crownNews() {
    for (const e of this.sim.events) {
      if (e.seq <= this.crownSeq) continue;
      this.crownSeq = e.seq;
      if (this.sim.time - e.t > 3) continue;
      const coins = e.type === 'crown' ? / and (\d+) coins$/.exec(e.text)?.[1] : undefined;
      if (e.type === 'crown' && e.involves[0] === this.me.id) this.pop(`You have the coin magnet${coins ? ` and ${coins} coins` : ''}: go and steal!<br><small>Nobody can see you for ${CROWN_VEIL} seconds</small>`);
      else if (e.type === 'crown' && e.involves[1] === this.me.id) this.pop(`${escapeHtml(this.sim.player(e.involves[0])?.name ?? 'Someone')} took your coin magnet${coins ? `, and ${coins} coins` : ''}!`, 'threat');
      else if (e.type === 'crownDrop' && e.involves[0] === this.me.id) {
        const why = this.me.ghost ? 'you died' : 'you got on a bike or zeppelin';
        this.pop(`You lost the coin magnet<br><small>${why}</small>`, 'threat');
      } else if (e.type === 'crownGone' && e.involves[0] === this.me.id) this.pop('The coin magnet disappeared: its time was up. You keep your loot<br><small>Another comes up somewhere else soon</small>');
    }
  }

  private celebrate(t: Totem) {
    // No banner: the sound and sparkles are enough.
    this.onFound(t);
  }

  /** A short banner in the middle of the screen. */
  private pop(html: string, style = '') {
    this.found.innerHTML = html;
    this.found.className = style;
    // Restart the pop-in animation.
    this.found.style.display = 'none';
    void this.found.offsetWidth;
    this.found.style.display = 'block';
    clearTimeout(this.foundTimer);
    this.foundTimer = window.setTimeout(() => (this.found.style.display = 'none'), 2600);
  }

  private shownPyramid: number | null = null;

  private showResult(r: GameResult) {
    const reason = r.reason === 'cleared' ? 'No pigeons left.' : "Time's up.";
    const mine = r.picks[this.me.id] ?? 0;
    const ranking = Object.entries(r.picks)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, n]) => {
        const p = this.sim.player(Number(id));
        return `<li>${escapeHtml(p ? p.name : 'Someone')}: ${n}</li>`;
      })
      .join('');
    this.showCard(
      '<button class="close" title="Close (X)">×</button>' +
      `<h2>Pigeon shoot over</h2><p class="why">${reason}</p>` +
      `<p>You hit <b>${mine}</b> of ${r.picked}${r.trampled ? ` (${r.trampled} flew off)` : ''} · <span class="big">+${r.earned?.[this.me.id] ?? 0}</span></p>` +
      `<p class="small">${this.here.pigeon} coins for a pigeon in a tree, ${this.here.flyingPigeon} for one in flight.</p>` +
      (ranking ? `<ol class="ranking">${ranking}</ol>` : ''),
    );
  }

  /** A card in the corner, for this many seconds. */
  private showCard(html: string, seconds = 10, style = '') {
    this.result.innerHTML = html;
    this.result.className = style;
    this.result.style.display = 'block';
    this.result.querySelector('.close')!.addEventListener('click', () => this.closeResult());
    clearTimeout(this.resultTimer);
    this.resultTimer = window.setTimeout(() => this.closeResult(), seconds * 1000);
  }

  closeResult() {
    this.result.style.display = 'none';
  }

  /** The whole landscape drawn once: hills shaded, water blue, bridges brown. */
  private terrainImage: { canvas: HTMLCanvasElement; version: number } | null = null;
  private terrain(): HTMLCanvasElement {
    const w = this.sim.world;
    // (Roads take boulders off the land, and those come back: then only what is on the land is drawn again.)
    if (this.terrainImage?.version === w.clearedVersion) return this.terrainImage.canvas;
    const land = this.land();
    const c = this.terrainImage?.canvas ?? document.createElement('canvas');
    c.width = w.sizeX;
    c.height = w.sizeZ;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(land, 0, 0);
    ctx.fillStyle = '#9a8f80';
    for (const b of w.boulders) if (!w.cleared.has(b.pos)) ctx.fillRect(b.pos.x + w.halfX - b.radius, b.pos.z + w.halfZ - b.radius, b.radius * 2, b.radius * 2);
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 3;
    for (const b of w.bridges) {
      ctx.beginPath();
      ctx.moveTo(b.center.x - (b.dir.x * b.length) / 2 + w.halfX, b.center.z - (b.dir.z * b.length) / 2 + w.halfZ);
      ctx.lineTo(b.center.x + (b.dir.x * b.length) / 2 + w.halfX, b.center.z + (b.dir.z * b.length) / 2 + w.halfZ);
      ctx.stroke();
    }
    this.terrainImage = { canvas: c, version: w.clearedVersion };
    return c;
  }

  /** The same without boulders and bridges. */
  private landImage: HTMLCanvasElement | null = null;
  private land(): HTMLCanvasElement {
    if (this.landImage) return this.landImage;
    const w = this.sim.world;
    const map = lookOf(w.zone);
    const c = document.createElement('canvas');
    c.width = w.sizeX;
    c.height = w.sizeZ;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(w.sizeX, w.sizeZ);
    for (let j = 0; j < w.sizeZ; j++) {
      for (let i = 0; i < w.sizeX; i++) {
        const x = i - w.halfX;
        const z = j - w.halfZ;
        const k = (j * w.sizeX + i) * 4;
        const colors = w.mixed ? mapColorsAt(w, { x, z }) : map.map;
        if (w.isWater({ x, z })) {
          if (w.waterName({ x, z }) !== 'sea') img.data.set([...colors.water, 255], k);
          continue;
        }
        const h = w.terrainAt(x, z);
        const shade = w.terrainAt(x - 1, z - 1) - h; // light from the north-west
        const l = Math.max(0.6, Math.min(1.3, 1 + h * 0.02 + shade * 0.25));
        const land = mountainOnMap(w, { x, z }, colors.land);
        img.data.set([land[0] * l, land[1] * l, land[2] * l, 255], k);
      }
    }
    ctx.putImageData(img, 0, 0);
    ctx.fillStyle = map.map.tree;
    for (const t of w.trees) {
      if (w.mixed) ctx.fillStyle = lookOf(w.zoneAt(t.pos)).map.tree;
      ctx.fillRect(t.pos.x + w.halfX - 1, t.pos.z + w.halfZ - 1, 2, 2);
    }
    this.landImage = c;
    return c;
  }

  /** A map of the area around you, north up, with the game areas and everyone on it. */
  private drawMinimap() {
    const me = this.me;
    const range = 70; // meters from the center of the map to its edge
    // As sharp as the screen is.
    const k = Math.min(2, window.devicePixelRatio || 1);
    const wide = Math.round(MINIMAP_SIZE * k);
    if (this.minimap.width !== wide) this.minimap.width = this.minimap.height = wide;
    this.drawMap(this.minimap, me.pos.x, me.pos.z, range, k);
    const ctx = this.minimap.getContext('2d')!;
    const size = this.minimap.width;
    const cx = me.pos.x;
    const cz = me.pos.z;
    this.drawGoalPointer(ctx, size, cx, cz, range, k);
  }

  /**
   * Terrain, game spots, totems, flowers you can see and yourself, around (cx, cz). Marks are scaled by k. Where other players are
   * is not on the map, whatever you know about them, nor on a map table (but see drawMarks): only in debug mode. `all`: also what you cannot see, or
   * could not as a ghost or alive.
   */
  private drawMap(c: HTMLCanvasElement, cx: number, cz: number, range: number, k: number, all = false) {
    const ctx = c.getContext('2d')!;
    const sim = this.sim;
    const w = sim.world;
    const me = this.me;
    const debug = this.view.debug;
    const size = c.width;
    const s = size / (range * 2);
    const tx = (x: number) => size / 2 + (x - cx) * s;
    const tz = (z: number) => size / 2 + (z - cz) * s;
    ctx.clearRect(0, 0, size, size);
    // What is around the land: of each square, as far as it goes on its side of the world.
    w.strips.forEach((zone, k) => {
      const m = w.middleOf(k);
      const half = w.stripWidth / 2;
      const from = (c: number, whole: number, to: (c: number) => number) => (c - half <= -whole ? 0 : Math.max(0, to(c - half)));
      const [x, z] = [from(m.x, w.halfX, tx), from(m.z, w.halfZ, tz)];
      ctx.fillStyle = edgeColor(zone);
      if (x < size && z < size) ctx.fillRect(x, z, size, size);
    });
    ctx.drawImage(this.terrain(), tx(-w.halfX), tz(-w.halfZ), w.sizeX * s, w.sizeZ * s);

    // Where the flocks of pigeons are now (a spot without one is not shown).
    for (const r of sim.ranges) {
      if (!r.game || r.game.leaving) continue;
      const a = r.arena;
      const col = SHOOT_RUNNING;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2 * k;
      ctx.setLineDash([6 * k, 4 * k]);
      ctx.beginPath();
      ctx.arc(tx(a.center.x), tz(a.center.z), a.radius * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      drawIcon(ctx, ICONS.pigeon, tx(a.center.x), tz(a.center.z), 0.95 * k, col);
    }
    // Storm clouds: a dark patch, and a spark where a bolt is about to land.
    for (const st of sim.storms) {
      const at = stormPos(st, sim.time);
      const edge = STORMS[st.kind].radius * s;
      ctx.fillStyle = st.kind === 'big' ? 'rgba(64, 70, 80, 0.55)' : 'rgba(120, 128, 140, 0.45)';
      ctx.strokeStyle = 'rgba(200, 210, 230, 0.7)';
      ctx.lineWidth = 1.5 * k;
      ctx.beginPath();
      ctx.arc(tx(at.x), tz(at.z), edge, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Where it is heading, and the kites that pull it.
      const go = Math.atan2(st.to.z - st.from.z, st.to.x - st.from.x);
      const [ax, ay] = [tx(at.x) + Math.cos(go) * (edge + 13 * k), tz(at.z) + Math.sin(go) * (edge + 13 * k)];
      ctx.fillStyle = 'rgba(225, 232, 245, 0.95)';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - Math.cos(go - 0.7) * 13 * k, ay - Math.sin(go - 0.7) * 13 * k);
      ctx.lineTo(ax - Math.cos(go + 0.7) * 13 * k, ay - Math.sin(go + 0.7) * 13 * k);
      ctx.closePath();
      ctx.fill();
      for (const p of me.ghost && !all ? [] : sim.fliers(st)) {
        if (p !== me && !debug) continue;
        ctx.strokeStyle = hex(p.color);
        ctx.lineWidth = 1.5 * k;
        ctx.beginPath();
        ctx.moveTo(tx(p.pos.x), tz(p.pos.z));
        ctx.lineTo(tx(at.x), tz(at.z));
        ctx.stroke();
      }
      drawIcon(ctx, ICONS.storm, tx(at.x), tz(at.z), (st.kind === 'big' ? 1.4 : 0.9) * k, ICON_COLORS.storm);
      if (st.strike) {
        ctx.fillStyle = '#fff27a';
        ctx.beginPath();
        ctx.arc(tx(st.strike.pos.x), tz(st.strike.pos.z), Math.max(2 * k, STRIKE_RADIUS * s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Lightning glass, for the taking.
    ctx.fillStyle = '#9fe4ff';
    for (const g of me.ghost && !all ? [] : sim.glass) {
      ctx.beginPath();
      ctx.arc(tx(g.pos.x), tz(g.pos.z), 1.8 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    // Debug mode: the blooms, and where each is headed.
    for (const b of this.view.debug ? sim.blooms : []) {
      const at = bloomPos(b, sim.time);
      const [x, z] = [tx(at.x), tz(at.z)];
      ctx.strokeStyle = ctx.fillStyle = '#ff5fa2';
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.arc(x, z, BLOOM_RADIUS * s, 0, Math.PI * 2);
      ctx.moveTo(x, z);
      ctx.lineTo(x + (b.to.x - at.x) * s, z + (b.to.z - at.z) * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, z, 4 * k, 0, Math.PI * 2);
      ctx.fill();
    }
    // Pigeons you can see (debug mode: all of them, coloured by what they do: sitting, landing, up in the sky).
    const debugPigeon: Partial<Record<string, string>> = { perched: '#ffe14d', flying: '#ff9f40', sky: '#7fd4ff' };
    for (const pg of sim.pigeons) {
      const live = pg.state === 'perched' || pg.state === 'flying' || pg.state === 'sky';
      if (this.view.debug ? !live || pg.leaving : (pg.state !== 'perched' && pg.state !== 'flying') || !sim.canSeePigeon(me, pg)) continue;
      drawIcon(ctx, ICONS.pigeon, tx(pg.pos.x), tz(pg.pos.z), 0.5 * k, this.view.debug ? debugPigeon[pg.state]! : '#e8edf3');
    }
    // Coin Magnet: where the coin magnet lies, was taken or last glinted (never where its wearer is, except in debug mode).
    for (const c of sim.crowns) {
      if (!sim.hasCrown(c)) continue;
      const known = c.wearer === null || this.view.debug;
      const at = known ? c.pos : c.known.pos;
      ctx.globalAlpha = known ? 1 : Math.max(0.2, 1 - (sim.time - c.known.at) / CROWN_GLINT_EVERY);
      drawIcon(ctx, ICONS.magnet, tx(at.x), tz(at.z), 0.95 * k, ICON_COLORS.magnet);
      ctx.globalAlpha = 1;
    }
    // Golf: the start (faded once you can no longer join), a line from there to a smaller flag, and your own ball.
    for (const { tee, flag, ball, open } of golfOnMap(sim, me)) {
      const [x, z] = [tx(flag.x), tz(flag.z)];
      const [a, b] = [tx(tee.x), tz(tee.z)];
      ctx.strokeStyle = ctx.fillStyle = ICON_COLORS.golf;
      ctx.lineWidth = 1.5 * k;
      ctx.setLineDash([4 * k, 4 * k]);
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.lineTo(x, z);
      ctx.stroke();
      ctx.setLineDash([]);
      drawIcon(ctx, ICONS.golfFlag, x, z, 0.65 * k, ICON_COLORS.golfFlag);
      ctx.globalAlpha = open ? 1 : 0.45;
      drawIcon(ctx, ICONS.golf, a, b, 1.15 * k, ICON_COLORS.golf);
      ctx.globalAlpha = 1;
      if (!ball) continue;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#000';
      ctx.beginPath();
      ctx.arc(tx(ball.x), tz(ball.z), 3.2 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Keep-up fields, and the ball when one is in the air.
    for (const f of sim.fields) {
      const a = f.arena;
      const col = f.balls.length ? KEEPUP_COLORS.rally : f.reserve > 0 ? KEEPUP_COLORS.free : KEEPUP_COLORS.rest;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.arc(tx(a.center.x), tz(a.center.z), a.radius * s, 0, Math.PI * 2);
      ctx.stroke();
      drawIcon(ctx, ICONS.ball, tx(a.center.x), tz(a.center.z), 0.85 * k, col);
      for (const b of f.balls) {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = KEEPUP_COLORS.rally;
        ctx.lineWidth = 2 * k;
        ctx.beginPath();
        ctx.arc(tx(b.pos.x), tz(b.pos.z), 3 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    // The totems you found: where you last saw them (fainter when out of sight).
    const totems = all ? sim.totems.filter((t) => t.readyAt <= sim.time).map((t) => [t.id, t] as const) : this.memory.known;
    for (const [id, t] of totems) {
      if (ghostOnly(t.kind) && !me.ghost && !all) continue; // the ghost world's: the living do not see them
      const live = sim.totems.find((x) => x.id === id);
      ctx.globalAlpha = all || (live && sim.canSeeTotem(me, live)) ? 1 : 0.6;
      drawIcon(ctx, ICONS[t.kind], tx(t.pos.x), tz(t.pos.z), totemSize(t.kind) * k, TOTEM_COLORS[t.kind]);
      ctx.globalAlpha = 1;
    }
    // Roads, under the buildings.
    if (!me.ghost || all) {
      ctx.strokeStyle = '#e3cd9c';
      ctx.lineWidth = Math.max(1.5 * k, ROAD_HALF_WIDTH * 2 * s);
      ctx.lineJoin = 'round';
      for (const { points } of sim.roads.roads) {
        const x = tx(points[0].x);
        const z = tz(points[0].z);
        ctx.beginPath();
        for (const p of points) ctx.lineTo(x + (p.x - points[0].x) * s, z + (p.z - points[0].z) * s);
        ctx.stroke();
      }
    }
    // Town walls, with the gates in the colour of their banner.
    if (!me.ghost || all) {
      ctx.lineCap = 'round';
      for (const w of sim.walls) {
        const x = tx(w.a.x);
        const z = tz(w.a.z);
        const d = sub(w.b, w.a);
        ctx.strokeStyle = !w.gate ? '#4a453d' : w.open ? '#5fd457' : '#ff6a4f';
        ctx.lineWidth = Math.max(1.6 * k, 0.8 * s);
        ctx.beginPath();
        ctx.moveTo(x, z);
        ctx.lineTo(x + d.x * s, z + d.z * s);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }
    // Buildings (for ghosts only the markets), each with the sign of its kind, and a white rim when it is yours.
    const bare = (s: Shack) => +shackSpec(s.kind).signBare;
    for (const shack of [...sim.shacks].sort((a, b) => bare(b) - bare(a))) {
      if (me.ghost && !all && !seenByGhosts(shack.kind)) continue;
      const spec = shackSpec(shack.kind);
      const color = spec.signColor?.(shack) ?? spec.color;
      const mine = shack.owner === me.id;
      // How far a challenge reaches.
      if (shack.challengeUntil !== undefined) {
        ctx.strokeStyle = CHALLENGE_COLOR;
        ctx.lineWidth = 2 * k;
        ctx.setLineDash([6 * k, 4 * k]);
        ctx.beginPath();
        ctx.arc(tx(shack.pos.x), tz(shack.pos.z), CHALLENGE_RANGE * s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      drawIcon(ctx, spec.signBare ? spec.sign : onTile(spec.sign, color), tx(shack.pos.x), tz(shack.pos.z), spec.signSize * k, hex(color), mine ? '#fff' : '#000', mine ? 2 : 1);
    }

    // Crates that wait on a square, and those that lie about close by. (Never who carries one, unless all is shown.)
    if (!me.ghost || all) {
      const squares = new Set<number>();
      for (const c of sim.crates) {
        if (c.slot === null ? !all && (sim.crateHeld(c) || !within(me.pos, c.pos, CRATE_SEEN)) : squares.has(c.from)) continue;
        const aside = c.slot === null ? 0 : 7 * k;
        if (c.slot !== null) squares.add(c.from);
        const carrier = c.carrier === null ? undefined : sim.player(c.carrier);
        const at = c.slot === null ? (carrier?.pos ?? (c.wagon === null ? undefined : sim.bike(c.wagon)?.pos) ?? c.pos) : c.made;
        drawIcon(ctx, ICONS.crate, tx(at.x) - aside, tz(at.z) - aside, 0.6 * k, ICON_COLORS.crate);
      }
    }

    // Contracts for the taking (a little sheet by the building they hang on), and what you protect (a blue ring).
    for (const o of sim.contracts) {
      const mine = o.kind === 'protect' && o.takers.includes(me.id);
      const at = mine || all ? sim.contractAt(o) : sim.openContract(me, o)?.at;
      // (Not one that hangs on a player: that would show where they are.)
      if (!at || (o.shack === undefined && !debug)) continue;
      if (!mine) {
        drawIcon(ctx, ICONS.contract, tx(at.x) + 7 * k, tz(at.z) - 7 * k, 0.65 * k, ICON_COLORS.contract);
        continue;
      }
      ctx.strokeStyle = CONTRACT_COLOR;
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.arc(tx(at.x), tz(at.z), 9 * k, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Zeppelins: everyone sees them, wherever they are. Yours has a white rim.
    for (const z of sim.zeppelins) {
      ctx.save();
      ctx.translate(tx(z.pos.x), tz(z.pos.z));
      ctx.rotate(Math.atan2(Math.cos(z.heading), Math.sin(z.heading)));
      ctx.fillStyle = hex(z.color);
      ctx.strokeStyle = z.owner === me.id ? '#fff' : '#000';
      ctx.lineWidth = (z.owner === me.id ? 2 : 1) * k;
      ctx.beginPath();
      ctx.moveTo(-6 * k, 0);
      ctx.lineTo(-11 * k, -4 * k);
      ctx.lineTo(-11 * k, 4 * k);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 9 * k, 4 * k, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (const m of sim.mushrooms) {
      if (!(this.view.debug ? m.state === 'growing' : sim.noticesMushroom(me, m))) continue;
      drawIcon(ctx, ICONS.mushroom, tx(m.pos.x), tz(m.pos.z), 0.8 * k, ICON_COLORS.mushroom);
    }
    for (const d of sim.deer) {
      if (!alive(d) || !(this.view.debug || sim.canSeeDeer(me, d))) continue;
      drawIcon(ctx, ICONS.deer, tx(d.pos.x), tz(d.pos.z), 0.75 * k, ICON_COLORS.deer);
    }
    for (const c of sim.cattle) {
      if (c.state === 'dead' || !(this.view.debug || sim.noticesCow(me, c))) continue;
      drawIcon(ctx, ICONS.cow, tx(c.pos.x), tz(c.pos.z), 0.55 * k, ICON_COLORS.cow);
    }
    for (const w of sim.wolves) {
      if (!prowls(w) || !(this.view.debug || sim.noticesCow(me, w))) continue;
      drawIcon(ctx, ICONS.wolf, tx(w.pos.x), tz(w.pos.z), 0.7 * k, ICON_COLORS.wolf);
    }
    for (const b of sim.bulls) {
      if (!running(b) || !(this.view.debug || sim.noticesCow(me, b))) continue;
      drawIcon(ctx, ICONS.bull, tx(b.pos.x), tz(b.pos.z), k, ICON_COLORS.bull);
    }
    for (const m of sim.meats) {
      if (!this.view.debug && dist(me.pos, m.pos) > 45) continue;
      drawIcon(ctx, ICONS.meat, tx(m.pos.x), tz(m.pos.z), 0.55 * k, ICON_COLORS.meat);
    }
    for (const f of sim.growingFlowers()) {
      if (!all && !sim.canSee(me, f)) continue;
      drawIcon(ctx, ICONS.flower, tx(f.pos.x), tz(f.pos.z), 0.6 * k, hex(f.color));
    }
    for (const p of sim.players) {
      if (p !== me && !debug) continue;
      ctx.globalAlpha = p.ghost ? 0.4 : p.hideWidth !== null ? 0.6 : 1;
      ctx.fillStyle = hex(p.bones ? BONE_COLOR : p.color);
      ctx.strokeStyle = p.id === me.id ? '#000' : 'rgba(0,0,0,0.4)';
      ctx.lineWidth = (p.id === me.id ? 2 : 1) * k;
      ctx.beginPath();
      ctx.arc(tx(p.pos.x), tz(p.pos.z), (p.id === me.id ? 4.5 : 3.5) * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Debug mode: who matters to you gets a ring. Your duel opponent or your killer while the compass shows them.
    for (const { foe } of debug ? sim.foeCompasses(me) : []) {
      ctx.strokeStyle = FOE_COLOR;
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.arc(tx(foe.pos.x), tz(foe.pos.z), 6 * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Nobles always, and your own pack of devils. An orange ring, or a red one.
    const mates = this.mates();
    for (const q of sim.players) {
      if (!debug || q === me || !(mates.includes(q) || sim.isRevealed(q))) continue;
      ctx.strokeStyle = q.quest?.kind === 'devil' ? TOTEM_COLORS.devil : NOBLE_COLOR;
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.arc(tx(q.pos.x), tz(q.pos.z), 6 * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Friends you sensed, as a green ring, also when they are out of sight.
    for (const q of debug ? sim.sensedFriends(me) : []) {
      ctx.strokeStyle = FRIEND_COLOR;
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.arc(tx(q.pos.x), tz(q.pos.z), 6 * k, 0, Math.PI * 2);
      ctx.stroke();
    }
    // View direction.
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = k;
    ctx.beginPath();
    ctx.moveTo(tx(me.pos.x), tz(me.pos.z));
    ctx.lineTo(tx(me.pos.x) + Math.sin(this.view.cameraYaw) * 14 * k, tz(me.pos.z) + Math.cos(this.view.cameraYaw) * 14 * k);
    ctx.stroke();
  }

  private drawGoalPointer(ctx: CanvasRenderingContext2D, size: number, cx: number, cz: number, range: number, k: number) {
    const sim = this.sim;
    const me = this.me;

    // Point from the edge to what matters off the map: the totem your Sixth sense leads to (or, in debug mode, who the compass points at).
    const sought = me.seek ? sim.seekTarget(me) : undefined;
    const goalTotem = sought && sought.readyAt <= sim.time ? sought : undefined;
    const goalFoe = this.view.debug ? sim.foeCompass(me) : undefined;
    const goal = goalFoe ? goalFoe.pos : goalTotem?.pos;
    const goalColor = goalFoe ? FOE_COLOR : goalTotem ? TOTEM_COLORS[goalTotem.kind] : '';
    const dx = goal ? goal.x - cx : 0;
    const dz = goal ? goal.z - cz : 0;
    const d = Math.hypot(dx, dz);
    if (goal && d > range - 4) {
      const ex = size / 2 + (dx / d) * (size / 2 - 10 * k);
      const ez = size / 2 + (dz / d) * (size / 2 - 10 * k);
      ctx.save();
      ctx.translate(ex, ez);
      ctx.rotate(Math.atan2(dz, dx));
      ctx.scale(k, k);
      ctx.lineWidth = 1;
      ctx.fillStyle = goalColor;
      ctx.strokeStyle = '#000';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}
