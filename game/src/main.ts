import { ReviverPanel } from './reviverPanel';
import { Lookout } from './lookout';
import './style.css';
import * as THREE from 'three';
import { Music, Sfx } from './audio';
import { Hud } from './hud';
import { Manual } from './manual';
import { versionLine } from './version';
import { ShopPanel } from './shop';
import { ShackPanel } from './shack';
import { DecorPanel } from './decor';
import { MapTablePanel } from './mapTable';
import { MonumentPanel } from './monument';
import { GuildChat } from './chat';
import { TownPanel } from './town';
import { GuildPanel } from './guildPanel';
import { WaypointPanel } from './waypoint';
import { RoadPlan } from './roadPlan';
import { HORN_RANGE, isWaypoint } from './sim/shacks';
import { ContractMenu } from './contractMenu';
import { shotStats, weaponClass } from './sim/weapons';
import { zeppelinOnLine } from './sim/zeppelin';
import {
  ownsTrack,
  station,
  STATIONS,
  stationSongs,
  track,
} from './sim/tracks';
import { loadWardrobe, saveWardrobe } from './wardrobe';
import {
  addFriend,
  loadFriends,
  myFriendCode,
  myTag,
  removeFriend,
} from './friends';
import { Swing } from './golfing';
import { HumanInput } from './input';
import {
  clientId,
  Guest,
  homeLink,
  Host,
  InputPump,
  joinCode,
  JoinError,
  MAX_GUESTS,
  privatePeerId,
  publicSize,
} from './net';
import {
  FpsMeter,
  frameTick,
  loadPicture,
  localStats,
  Picture,
  PICTURES,
  savePicture,
} from './quality';
import { PublicSession } from './session';
import { OwnGame, WorldKeeper } from './keeper';
import { OpenWorld } from './save';
import { WorldList, WorldPanel } from './worlds';
import { keepPass, passFor } from './secrets';
import { storedWorlds } from './worldStore';
import { PLAYTESTS, startPlaytest } from './playtest';
import { WallTool } from './wallTool';
import { WorldView } from './render/view';
import { escapeHtml } from './buildings/format';
import { AIDirector } from './sim/ai';
import { DECOR_DIST, decorSpec } from './sim/decorations';
import {
  AI_PLAYERS,
  botChoices,
  botProfiles,
  playersIn,
  populate,
  worldOptionsFor,
} from './sim/roster';
import { len, Rng } from './sim/math';
import {
  ARROW_DEFAULT_RANGE,
  pigeonAt,
  Player,
  PlayerInput,
  Sim,
} from './sim/sim';
import {
  add,
  dist,
  fromHeading,
  heading,
  scale,
  sub,
} from './sim/math';
import {
  MAX_RANK,
  SKILL_BUDGET,
  SKILL_INFO,
  Skills,
  skillTotal,
} from './sim/skills';
import { World } from './sim/world';
import {
  GRID,
  isWorldId,
  PLAY_NAMES,
  PLAYS,
  RISK_NAMES,
  RISKS,
  WorldId,
  Zone,
  zoneOf,
} from './sim/zones';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---- start menu ------------------------------------------------------------

const build: Skills = { sight: 4, sixthSense: 4, running: 4 };

function renderSkills() {
  const left = SKILL_BUDGET - skillTotal(build);
  $('points-left').textContent = String(left);
  $('skills').innerHTML = (Object.keys(SKILL_INFO) as (keyof Skills)[])
    .map(
      (k) => `<div class="skill">
        <div><b>${SKILL_INFO[k].label}</b><br><small>${SKILL_INFO[k].help}</small></div>
        <div class="ranks">
          <button data-k="${k}" data-d="-1" ${build[k] <= 0 ? 'disabled' : ''}>−</button>
          <span>${build[k]}</span>
          <button data-k="${k}" data-d="1" ${build[k] >= MAX_RANK || left <= 0 ? 'disabled' : ''}>+</button>
        </div>
      </div>`,
    )
    .join('');
}

$('skills').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  const k = b.dataset.k as keyof Skills;
  build[k] += Number(b.dataset.d);
  renderSkills();
});
renderSkills();

// Public (everyone together) or private (alone, or with invited friends).
let mode: 'public' | 'private' = 'public';
try {
  if (localStorage.getItem('wop-mode') === 'private') mode = 'private';
} catch {
  // No storage: public by default.
}

// Which zone to play in: each is a game of its own, public and private alike.
let zone: WorldId = 'start';
try {
  const kept = localStorage.getItem('wop-zone');
  if (isWorldId(kept)) zone = kept;
} catch {
  // No storage: the start zone.
}
// The nine zones as they lie in the full world, along its two axes; and the full world itself. What the chosen one is like is under them.
const zoneCard = (id: WorldId) => `<label class="zone ${id}"><input type="radio" name="zone" value="${id}" /><b>${zoneOf(id).name}</b></label>`;
$('zones').innerHTML =
  `<div class="grid"><i></i>${RISKS.map((r) => `<small>${RISK_NAMES[r]}</small>`).join('')}` +
  PLAYS.map((play) => `<small class="play">${PLAY_NAMES[play]}</small>${GRID.filter((z) => z.play === play).map((z) => zoneCard(z.id)).join('')}`).join('') +
  `</div>${zoneCard('mixed')}<p id="zone-about" aria-live="polite"></p>`;

/** The number of AI players someone picked. Until then, and where it is not on offer, it is what the zone is made for. */
let botsPicked: number | undefined;
const botsSelect = $<HTMLSelectElement>('bots');
botsSelect.addEventListener('change', () => (botsPicked = Number(botsSelect.value)));

const renderRoster = () => {
  const choices = botChoices(zoneOf(zone));
  const n = botsPicked !== undefined && choices.includes(botsPicked) ? botsPicked : playersIn(zoneOf(zone));
  botsSelect.innerHTML = choices.map((c) => `<option>${c}</option>`).join('');
  botsSelect.value = String(n);
  for (const r of document.querySelectorAll<HTMLInputElement>('input[name=mode]')) r.checked = r.value === mode;
  for (const r of document.querySelectorAll<HTMLInputElement>('input[name=zone]')) r.checked = r.value === zone;
  $('menu').dataset.zone = code ? '' : zone;
  $('zone-about').innerHTML = `<b>${zoneOf(zone).title}</b>. ${zoneOf(zone).blurb} <em>${zoneOf(zone).danger}.</em>`;
  $('menu').classList.toggle('private', mode === 'private' && !code);
  $('bots-row').style.display = mode === 'public' || code ? 'none' : '';
  if (code) return;
  $('start').textContent = `${mode === 'public' ? 'Join the public game' : 'Play'} · ${zoneOf(zone).title}`;
  $('roster-help').innerHTML = mode === 'public'
    ? `Play with everyone who picks the public game of the <b>${zoneOf(zone).title}</b>: up to ${publicSize(zone)} players, with AI players in the places nobody takes. When it is full you go to the next public game of this zone.`
    : !n
    ? 'Just you in the landscape.'
    : n <= AI_PLAYERS.length
      ? 'Everyone plays for themselves. ' + botProfiles(n, zoneOf(zone)).map((r) => `<b>${r.name}</b>: ${r.blurb}`).join('; ') + '.'
      : `Everyone plays for themselves: ${n} AI players${zoneOf(zone).strips ? ', from every zone' : ' whose favorite zone this is'}. Big crowds get revival totems with more charges.`;
};
botsSelect.addEventListener('change', renderRoster);
$('mode-row').addEventListener('change', (e) => {
  mode = (e.target as HTMLInputElement).value === 'private' ? 'private' : 'public';
  try {
    localStorage.setItem('wop-mode', mode);
  } catch {
    // Not remembered, fine.
  }
  renderRoster();
});

$('zones').addEventListener('change', (e) => {
  const id = (e.target as HTMLInputElement).value;
  if (isWorldId(id)) zone = id;
  try {
    localStorage.setItem('wop-zone', zone);
  } catch {
    // Not remembered, fine.
  }
  renderRoster();
});

const music = new Music();
const volume = $<HTMLInputElement>('volume');
volume.value = String(Math.round(music.volume * 100));
volume.addEventListener('input', () => music.setVolume(Number(volume.value) / 100));

const picture = $<HTMLSelectElement>('picture');
picture.innerHTML = PICTURES.map((p) => `<option value="${p.id}">${p.name}</option>`).join('');
picture.value = loadPicture();
picture.addEventListener('change', () => savePicture(picture.value as Picture));

// Joining a friend's game through an invite link (?join=code).
const code = joinCode();
if (code) {
  $('menu-title').textContent = "Join a friend's game";
  $('mode-row').style.display = 'none';
  $('zones').style.display = 'none';
  $('roster-help').textContent = 'The host runs the game and its AI players. Pick a name and your skills, then join.';
  $('start').textContent = 'Join game';
  $<HTMLInputElement>('name').value = '';
  $<HTMLInputElement>('name').placeholder = 'Your name';
}
/** A friend's saved world that we have played in: we go on as who we were. */
const pass = code ? passFor(code) : undefined;
if (pass) {
  $('menu-title').textContent = `Back to “${pass.world}”`;
  $('roster-help').textContent = 'You go on where you left, with all you had.';
  $('start').textContent = `Play on as ${pass.name}`;
  $('menu').classList.add('known');
  $<HTMLInputElement>('name').value = pass.name;
}
renderRoster();

// ---- friends ---------------------------------------------------------------

function renderFriends() {
  const code = myFriendCode();
  $<HTMLInputElement>('my-code').value = code;
  const list = loadFriends();
  $('friend-list').innerHTML = list.length
    ? list
        .map(
          (f) =>
            `<li><b>${escapeHtml(f.name)}</b> <small>${escapeHtml(f.code.slice(0, 8))}…</small><button type="button" data-remove="${escapeHtml(f.code)}">Remove</button></li>`,
        )
        .join('')
    : '<li class="small">No friends yet. Give your code to a friend, and add theirs below.</li>';
}

$('copy-code').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(myFriendCode());
    $('copy-code').textContent = 'Copied';
    setTimeout(() => ($('copy-code').textContent = 'Copy'), 1500);
  } catch {
    $<HTMLInputElement>('my-code').select();
  }
});
$('friend-add').addEventListener('submit', (e) => {
  e.preventDefault();
  const codeIn = $<HTMLInputElement>('friend-code');
  const nameIn = $<HTMLInputElement>('friend-name');
  const why = addFriend(codeIn.value, nameIn.value);
  $('friend-error').textContent = why ?? '';
  if (!why) {
    codeIn.value = '';
    nameIn.value = '';
  }
  renderFriends();
});
$('friend-list').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-remove]');
  if (!b) return;
  removeFriend(b.dataset.remove!);
  renderFriends();
});
renderFriends();

const manual = new Manual();
$('manual-btn').addEventListener('click', () => manual.open());
$('version').innerHTML = `${versionLine()} · <a href="#" id="whats-new">What's new</a>`;
$('whats-new').addEventListener('click', (e) => {
  e.preventDefault();
  manual.open('version');
});

$('start').addEventListener('click', async () => {
  const name = ($<HTMLInputElement>('name').value.trim() || (code ? 'Guest' : 'Remy')).slice(0, 16);
  music.start(); // inside the click, so browsers allow audio
  const btn = $<HTMLButtonElement>('start');
  if (!code && mode === 'private') {
    startLocal({ humanName: name, humanSkills: { ...build }, bots: Number(botsSelect.value), wardrobe: loadWardrobe(), humanTag: myTag() });
    return;
  }
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Connecting…';
  $('menu-error').textContent = '';
  if (!code) {
    try {
      const session = await PublicSession.join({ name, skills: { ...build }, wardrobe: loadWardrobe(), tag: myTag() }, zone, (text) => (btn.textContent = text));
      startPublic(session);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = label;
      $('menu-error').textContent = `${(err as Error).message} You can still play a private game.`;
    }
    return;
  }
  const guest = new Guest();
  guest.onSecret = (secret, world) => keepPass(code, { secret, world, name });
  try {
    const w = await guest.join(privatePeerId(code), { secret: pass?.secret, name, skills: { ...build }, wardrobe: loadWardrobe(), client: clientId(), tag: myTag() });
    startGuest(guest, w.worldSeed, zoneOf(w.zone), w.id);
  } catch (err) {
    guest.leave();
    btn.disabled = false;
    btn.textContent = 'Try again';
    if ((err as JoinError).kind === 'unavailable') await tellClosed(code);
    else $('menu-error').textContent = (err as Error).message;
  }
});

// Worlds saved in this browser. (Who opened a friend's link is here for that one.)
if (!code) {
  new WorldList((keeper, world) => {
    music.start();
    playLocal(world, { keeper, note: openNote(world) });
  });
}

// Playtests: tucked away under the version line.
$('playtest-list').innerHTML = PLAYTESTS.map(
  (t) => `<button type="button" data-test="${t.id}"><b>${escapeHtml(t.label)}</b><br><small>${escapeHtml(t.help)}</small></button>`,
).join('');
$('playtest-list').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-test]');
  if (!b) return;
  const name = ($<HTMLInputElement>('name').value.trim() || 'Remy').slice(0, 16);
  music.start();
  const { zone } = PLAYTESTS.find((t) => t.id === b.dataset.test)!;
  const sim = new Sim(new World((Math.random() * 1e9) | 0, undefined, zone ? zoneOf(zone) : undefined), (Math.random() * 1e9) | 0, worldOptionsFor(0));
  const test = startPlaytest(b.dataset.test!, sim, { humanName: name, humanSkills: { ...build }, humanTag: myTag() });
  const me = test.me;
  run(sim, me, (input, step) => {
    me.input = withAim(sim, me, input.view, input.read(step));
    test.step(step);
    sim.step(step);
  }, { playtest: b.dataset.test, look: test.look });
});

// ---- the game --------------------------------------------------------------

/** Says that nobody has the world behind this invite link open now. */
async function tellClosed(code: string) {
  const own = (await storedWorlds().catch(() => [])).find((w) => w.code === code);
  $('menu-error').innerHTML = own
    ? `“${escapeHtml(own.name)}” is your own world: <a href="${escapeHtml(homeLink())}">open it on the start screen</a>.`
    : `${pass ? `“${escapeHtml(pass.world)}”` : 'This world'} is not open right now. Ask the friend who hosts it to open it, and try again.`;
}

/** A new game of your own: single player, and the host of a multiplayer game. */
function startLocal(opts: Parameters<typeof populate>[2]) {
  const sim = new Sim(new World((Math.random() * 1e9) | 0, undefined, zoneOf(zone)), (Math.random() * 1e9) | 0, worldOptionsFor(opts.bots));
  const ai = new AIDirector(sim, (Math.random() * 1e9) | 0);
  playLocal({ sim, ai, me: populate(sim, ai, opts) });
}

/** What to tell a host whose world did not come out of its save quite as it went in. */
function openNote({ newLand, afresh }: OpenWorld): string {
  if (newLand) return 'An update of the game changed the landscape of this world. What was built is where it was, but the games and totems are in other places.';
  return afresh.length ? 'The game was updated: some games in this world start afresh.' : '';
}

/** Plays a private game, new or saved. */
function playLocal(game: OwnGame, saved?: { keeper: WorldKeeper; note: string }) {
  const { sim, ai, me } = game;
  const host = new Host(sim, {
    clientId: clientId(),
    selfId: me.id,
    maxHumans: MAX_GUESTS + 1,
    code: saved?.keeper.card.code,
    spawnNear: () => sim.world.findLand(new Rng((Math.random() * 1e9) | 0), me.pos, 2, 6),
  });
  window.addEventListener('pagehide', () => host.stop());
  const world = new WorldPanel(game, host.code, (keeper) => {
    host.keepFor(keeper);
    if (host.status === 'open') keeper.card.shared = true;
  });
  setupInvite(host, () => world.keeper && (world.keeper.card.shared = true), saved?.keeper.card.shared);
  if (saved) world.keep(saved.keeper, saved.note);
  run(sim, me, (input, step) => {
    me.input = withAim(sim, me, input.view, input.read(step));
    ai.update(step);
    sim.step(step);
  }, { ai, host, world });
}

/** A guest draws the host's game and sends its input. */
function startGuest(guest: Guest, worldSeed: number, zone: Zone, id: number) {
  const sim = new Sim(new World(worldSeed, undefined, zone));
  guest.attach(sim);
  window.addEventListener('pagehide', () => guest.leave());
  // Wait for the first snapshot so our own player exists.
  const wait = () => {
    const me = sim.player(id);
    if (!me) {
      requestAnimationFrame(wait);
      return;
    }
    $('invite').style.display = 'none';
    guest.onLost = (lost) => {
      const why = lost.why === 'elsewhere' ? 'You are playing here in another tab now.' : lost.why === 'silent' ? 'The host stopped answering.' : 'The host left the game.';
      const next = guest.world ? `“${guest.world}” is saved, and so is all you have in it. Reload the page to go back once its host is there.` : 'Reload the page to play on your own.';
      $('result').innerHTML = `<h2>Disconnected</h2><p>${escapeHtml(why)}</p>${lost.why === 'elsewhere' ? '' : `<p class="hint">${escapeHtml(next)}</p>`}`;
      $('result').style.display = 'block';
    };
    const pump = new InputPump((i) => guest.sendInput(i));
    run(sim, me, (input, step) => {
      const i = withAim(sim, me, input.view, input.read(step));
      pump.push(i, step);
      guest.smooth(sim, step, i);
    }, { guest });
  };
  wait();
}

/** A public game: this browser hosts it or is a guest, and that can change while playing. */
function startPublic(session: PublicSession) {
  const { sim, me } = session;
  window.addEventListener('pagehide', () => session.leave());
  $('invite-btn').style.display = 'none';
  $('invite').style.display = 'block';
  const render = () => ($('invite-status').textContent = session.status());
  session.onChange = render;
  setInterval(render, 1000);
  render();
  session.onFailed = (why) => {
    $('result').innerHTML = `<h2>Disconnected</h2><p>${escapeHtml(why)}</p><p class="hint">Reload the page to join a public game again.</p>`;
    $('result').style.display = 'block';
  };
  run(sim, me, (input, step) => session.tick(withAim(sim, me, input.view, input.read(step)), step), {
    session,
  });
}

/** @param open A saved world that friends were invited to: its link works again right away. */
function setupInvite(host: Host, onOpen: () => void, open = false) {
  const panel = $('invite');
  const btn = $<HTMLButtonElement>('invite-btn');
  const out = $('invite-out');
  const render = (link?: string) => {
    if (link) {
      out.innerHTML = `<input id="invite-link" readonly value="${escapeHtml(link)}"><button id="invite-copy">Copy</button>`;
      $('invite-copy').addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(link);
          $('invite-copy').textContent = 'Copied';
        } catch {
          $<HTMLInputElement>('invite-link').select();
        }
      });
    }
    $('invite-status').textContent =
      host.status === 'open'
        ? `${host.guestCount} friend${host.guestCount === 1 ? '' : 's'} connected`
        : host.status.startsWith('error')
          ? `Could not start hosting (${host.status.slice(7)}). Multiplayer needs WebRTC and the PeerJS signaling server, which some previews and networks block. Try the game from its own web page.`
          : '';
  };
  host.onChange = () => render();
  const start = async (tries: number) => {
    btn.disabled = true;
    btn.textContent = 'Starting…';
    try {
      const link = await host.start();
      btn.style.display = 'none';
      render(link);
      onOpen();
    } catch (err) {
      // Its link is still taken for a moment when it was closed just now, or lost its connection.
      if (tries > 1 && (err as { type?: string }).type === 'unavailable-id') {
        $('invite-status').textContent = 'Opening it for your friends…';
        setTimeout(() => void start(tries - 1), 4000);
        return;
      }
      btn.disabled = false;
      btn.textContent = 'Invite friends';
      render();
    }
  };
  btn.addEventListener('click', () => void start(open ? 20 : 1));
  if (open) void start(20);
  panel.style.display = 'block';
}

/** Seconds in one step of the game. */
const STEP = 1 / 60;

/** What you have at all times in debug mode, whatever you spend. */
const DEBUG_COINS = 10000;

function run(
  sim: Sim,
  me: Player,
  tick: (input: HumanInput, step: number) => void,
  debug: Record<string, unknown>,
) {
  $('menu').style.display = 'none';
  const view = new WorldView($('app'), sim, me);
  // Start off looking at the nearest game.
  const games = [...[...sim.ranges, ...sim.fields].map((g) => g.arena.center), ...sim.crowns.map((c) => c.known.pos)].map((at) => sub(at, me.pos));
  if (games.length) view.cameraYaw = heading(games.reduce((a, b) => (len(b) < len(a) ? b : a)));
  if (typeof debug.look === 'number') view.cameraYaw = debug.look;
  const input = new HumanInput(view);
  input.enabled = true;
  const walls = (input.walls = new WallTool(sim, me));
  const shop = new ShopPanel(sim, me, input, music);
  const shack = new ShackPanel(sim, me, input);
  // The radio plays only songs you own: from a remembered one you no longer own it goes to another on that station.
  music.owned = me.owned;
  if (!ownsTrack(me.owned, music.track)) music.setStation(music.station);
  let songsOwned = me.owned.filter((id) => track(id)).length;
  const hud = new Hud(sim, me, view, () => shop.isOpen || shack.isOpen || monument.isOpen || town.isOpen || waypoint.isOpen || decor.isOpen || mapTable.isOpen || reviver.isOpen || guild.isOpen);
  manual.about = () => hud.more;
  const mapTable = new MapTablePanel(sim, me, input);
  const reviver = new ReviverPanel(sim, me, input);
  const waypoint = new WaypointPanel(sim, me, input);
  const monument = new MonumentPanel(sim, me, input);
  const town = new TownPanel(sim, me);
  const guild = new GuildPanel(sim, me, input, () => shop.isOpen || shack.isOpen || monument.isOpen || town.isOpen || waypoint.isOpen || decor.isOpen || mapTable.isOpen || reviver.isOpen);
  guild.onOpen = () => {
    hud.closeMenus();
    input.stopPlacing();
  };
  const chat = new GuildChat(sim, me, input);
  chat.onLine = () => music.play('chat');
  const decor = new DecorPanel(sim, me);
  monument.onOpen = town.onOpen = decor.onOpen = () => {
    hud.closeMenus();
    input.stopPlacing();
  };
  const lookAround = () => {
    // Back to looking around with the mouse, where the browser allows it.
    try {
      const r = view.canvas.requestPointerLock?.() as unknown;
      if (r instanceof Promise) r.catch(() => {});
    } catch {
      /* F places it too */
    }
  };
  const placeDesigned = (...what: Parameters<typeof input.place>) => {
    input.place(...what);
    lookAround();
  };
  decor.onChoose = (kind, color) => {
    input.decorate(kind, color);
    lookAround();
  };
  monument.onPlace = (d) => placeDesigned('monument', { monument: d });
  town.onPlace = (name) => placeDesigned('town', { town: name });
  const contracts = new ContractMenu(sim, me);
  contracts.onMake = (o) => input.makeContract(o);
  contracts.onTake = (id) => input.takeContract(id);
  contracts.onOpen = () => {
    hud.closeMenus();
    input.stopPlacing();
  };
  hud.onSeek = (kind) => input.queueSeek(kind);
  hud.onSenseFriends = (tags) => input.queueFriendSense(tags);
  hud.onRitual = (kind, friends) => input.queueRitual(kind, friends);
  hud.onPlace = (kind) => input.place(kind);
  hud.onDesign.monument = () => monument.openDesign();
  hud.onDesign.town = () => town.show();
  hud.onTurnShack = (dir) => input.turnShack(dir);
  hud.onStopPlacing = () => input.stopPlacing();
  hud.onMenuKey = (code) => setTimeout(() => input.consume(code)); // (once everyone has heard of the key)
  hud.onDecorate = () => decor.show();
  hud.walls = walls;
  hud.onWalls = () => {
    input.buildWalls();
    lookAround();
  };
  hud.onDecorColor = (color) => {
    if (input.decorating) input.decorating.color = decor.color = color;
  };
  const roadPlan = (hud.roadPlan = new RoadPlan(sim));
  input.onBuilt = () => roadPlan.reset();
  hud.onFound = (t) => {
    music.play('found');
    view.celebrateTotem(t);
  };

  hud.welcome();

  let paused = false;
  /** (In a saved world they are not either: what you have there stays there.) A playtest, or debug mode has been on: the coins of this game, and what they bought, are not saved for other games. */
  let cheated = !!debug.playtest;
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    // Pausing a shared game would freeze everyone, so only single player can pause.
    if (e.code === 'KeyP' && !debug.guest && !debug.session && !(debug.host as Host | undefined)?.guestCount) paused = !paused;
    // K: debug mode. Only in your own game: it shows what players should have to find out, and keeps you rich.
    if (e.code === 'KeyK' && !e.repeat && !debug.guest && !debug.session) view.debug = !view.debug;
    // L: how sharp the picture is, to compare while playing.
    if (e.code === 'KeyL' && !e.repeat) {
      const next = PICTURES[(PICTURES.findIndex((p) => p.id === loadPicture()) + 1) % PICTURES.length];
      savePicture(next.id);
      view.setPicture(next.id);
    }
    if (e.code === 'KeyM') music.setMuted(!music.muted);
    // N: the next radio station (Shift+N: the next song on this one).
    if (e.code === 'KeyN' && !e.repeat) {
      if (e.shiftKey) music.skip();
      else music.setStation(STATIONS[(STATIONS.findIndex((s) => s.id === music.station) + 1) % STATIONS.length].id);
      if (music.muted) music.setMuted(false);
    }
  });

  // Sound effects for what happens to or by the player, and the music's mood.
  let heardSeq = 0;
  const near = (id: number, r = 12) => {
    const p = sim.player(id);
    return !!p && dist(p.pos, me.pos) < r;
  };
  const close = (at: { x: number; z: number } | undefined, r: number) =>
    !!at && dist(at, me.pos) < r;
  let lastSenseUntil = -1;
  let devilWasNear = false;
  let lastStrikeAt = -1;
  let lastSeekUntil = -1;
  let soundHtml = '';
  const sounds = () => {
    for (const e of sim.events) {
      if (e.seq <= heardSeq) continue;
      heardSeq = e.seq;
      const [actor] = e.involves;
      const byMe = actor === me.id;
      const mine = e.involves.includes(me.id);
      const sfx: Sfx | null =
        e.type === 'end' ? (close(e.at, 40) || mine ? 'end' : null)
        : e.type === 'pick' ? (byMe ? 'pick' : null)
        : e.type === 'crown' ? (byMe ? 'quest' : mine ? 'gasp' : close(e.at, 40) ? 'loot' : null)
        : e.type === 'glint' ? (byMe || close(e.at, 40) ? 'glint' : null)
        : e.type === 'golfHit' ? (byMe || close(e.at, 35) ? (e.text.endsWith('hard') ? 'golfDrive' : 'golfTap') : null)
        : e.type === 'golfTee' ? (byMe ? 'pick' : null)
        : e.type === 'golfStart' ? (mine ? 'golfStart' : null)
        : e.type === 'golfIn' ? (byMe || close(e.at, 40) || sim.golfBallOf(me) ? (byMe ? 'golfIn' : 'end') : null)
        : e.type === 'golfLost' ? (byMe || close(e.at, 30) ? 'splash' : null)
        : e.type === 'golfClack' ? (mine || close(e.at, 30) ? 'golfClack' : null)
        : e.type === 'golfBounce' ? (close(e.at, 25) ? 'golfBounce' : null)
        : e.type === 'crownDrop' ? (byMe || close(e.at, 40) ? 'drop' : null)
        : e.type === 'crownGone' ? (close(e.at, 40) ? 'end' : null)
        : e.type === 'crate' ? (byMe ? 'arm' : null)
        : e.type === 'crateDrop' ? (byMe && e.kind === 'bad' ? 'gasp' : close(e.at, 25) ? 'thud' : null)
        : e.type === 'crateSold' ? (byMe ? 'loot' : null)
        : e.type === 'mushroom' ? (byMe ? 'loot' : null)
        : e.type === 'mushroomBurst' ? (mine ? 'gasp' : close(e.at, 40) ? 'thud' : null)
        : e.type === 'deer' ? (mine ? 'loot' : null)
        : e.type === 'wolves' ? (mine || close(e.at, 130) ? 'howl' : null)
        : e.type === 'wolfBite' ? (mine || close(e.at, 30) ? 'growl' : null)
        : e.type === 'wolfFree' ? (mine ? 'celebrate' : null)
        : e.type === 'wolf' ? (mine ? 'loot' : close(e.at, 30) ? 'thud' : null)
        : e.type === 'wolvesGone' ? (mine ? 'celebrate' : null)
        : e.type === 'bullHit' ? (byMe || close(e.at, 25) ? 'pierce' : null)
        : e.type === 'bullDown' ? (mine ? 'celebrate' : close(e.at, 60) ? 'crash' : null)
        : e.type === 'bullGone' ? (mine ? 'end' : null)
        : e.type === 'meat' ? (byMe ? 'loot' : null)
        : e.type === 'karma' ? (byMe ? 'gasp' : close(e.at, 30) ? 'thud' : null)
        : e.type === 'glass' ? (byMe ? 'loot' : null)
        : e.type === 'kite' ? (byMe || close(e.at, 20) ? 'raise' : null)
        : e.type === 'trample' ? (byMe || near(actor) ? 'trample' : null)
        : e.type === 'challenge' ? (mine ? 'quest' : null)
        : e.type === 'challengeEnd' ? (mine ? 'end' : null)
        : e.type === 'quest' ? (byMe ? 'quest' : close(e.at, 40) ? 'questFar' : null)
        : e.type === 'swing' ? (byMe || close(e.at, 25) ? (e.weapon === 'spear' ? 'spear' : e.weapon === 'axe' ? 'axe' : 'swing') : null)
        : e.type === 'shoot' ? (byMe || close(e.at, 30) ? (e.weapon === 'longbow' ? 'longbow' : e.weapon === 'crossbow' ? 'crossbow' : 'shoot') : null)
        : e.type === 'kill' ? (mine || close(e.at, 30) ? (!e.weapon ? 'kill' : weaponClass(e.weapon) === 'bow' ? 'pierce' : 'cut') : null)
        : e.type === 'block' ? (mine || close(e.at, 25) ? (!e.weapon ? 'block' : weaponClass(e.weapon) === 'bow' ? 'thock' : 'clang') : null)
        : e.type === 'raise' ? (byMe || close(e.at, 15) ? 'raise' : null)
        : e.type === 'stick' ? (close(e.at, 20) ? 'stick' : null)
        : e.type === 'disarm' ? (byMe && e.kind === 'good' ? 'celebrate' : mine || close(e.at, 30) ? 'disarm' : null)
        : e.type === 'bike' ? (byMe || close(e.at, 25) ? 'bell' : null)
        : e.type === 'bikeEnd' ? (mine || close(e.at, 25) ? 'bikeCrash' : null)
        : e.type === 'zeppelin' ? (byMe || close(e.at, 40) ? 'horn' : null)
        : e.type === 'zeppelinHit' ? (mine || close(e.at, 40) ? 'puncture' : null)
        : e.type === 'zeppelinDown' ? (mine || close(e.at, 90) ? 'zeppelinCrash' : null)
        : e.type === 'grab' ? (byMe ? 'arm' : null)
        : e.type === 'arm' ? (byMe ? 'arm' : mine ? 'catch' : null)
        : e.type === 'build' ? (byMe || close(e.at, 40) ? 'hammer' : null)
        : e.type === 'decor' ? (byMe || close(e.at, 25) ? 'stick' : null)
        : e.type === 'decorDown' ? (byMe || close(e.at, 35) ? 'crack' : null)
        : e.type === 'donate' ? (byMe ? 'arm' : mine ? 'loot' : null)
        : e.type === 'horn' ? (close(e.at, HORN_RANGE) ? 'warHorn' : null)
        : e.type === 'readMap' ? (byMe ? 'sense' : mine ? 'loot' : null)
        : e.type === 'upkeep' ? (byMe ? 'arm' : null)
        : e.type === 'upkeepBack' ? (byMe ? 'loot' : null)
        : e.type === 'upkeepLow' ? (mine ? 'end' : null)
        : e.type === 'upkeepOut' ? (mine || close(e.at, 60) ? 'crash' : null)
        : e.type === 'wallHit' ? (mine || close(e.at, 40) ? 'crack' : null)
        : e.type === 'wallDown' ? (mine || close(e.at, 60) ? 'crash' : null)
        : e.type === 'gate' ? (byMe || close(e.at, 25) ? 'stick' : null)
        : e.type === 'shackHit' ? (mine || close(e.at, 40) ? 'crack' : null)
        : e.type === 'shackDown' ? (byMe && me.quest?.kind === 'devil' ? 'wreckPaid' : mine || close(e.at, 60) ? 'crash' : null)
        : e.type === 'revenge' ? (byMe ? 'quest' : mine ? 'gasp' : null)
        : e.type === 'draw' ? (byMe || close(e.at, 20) ? (e.weapon === 'longbow' ? 'drawLong' : e.weapon === 'crossbow' ? 'crank' : 'draw') : null)
        : e.type === 'teleport' ? (byMe || close(e.at, 30) ? 'revive' : null)
        : e.type === 'revive' ? (byMe ? 'revive' : null)
        : e.type === 'serve' ? (byMe || close(e.at, 30) ? 'bounce' : null)
        : e.type === 'pass' ? (mine ? 'catch' : close(e.at, 30) ? 'bounce' : null)
        : e.type === 'drop' ? (mine || close(e.at, 30) ? 'drop' : null)
        : e.type === 'buy' ? (byMe ? 'celebrate' : null)
        : e.type === 'duel' ? (mine ? 'quest' : null)
        : e.type === 'duelEnd' ? (byMe && e.kind === 'good' ? 'celebrate' : mine ? 'end' : null)
        : e.type === 'sling' ? (byMe || close(e.at, 20) ? 'sling' : null)
        : e.type === 'stun' ? (mine || close(e.at, 25) ? 'bonk' : null)
        : e.type === 'pigeon' ? (byMe ? 'pigeonHit' : close(e.at, 30) ? 'thud' : null)
        : e.type === 'steal' ? (byMe ? 'steal' : null) // only the thief hears it
        : e.type === 'stealAlert' ? (byMe ? 'rustle' : null) // only the victim does
        : e.type === 'stealCaught' ? (byMe ? 'catch' : mine ? 'gasp' : null)
        : e.type === 'robbed' ? (byMe ? 'gasp' : null)
        : e.type === 'flush' ? (close(e.at, 30) ? 'flap' : null)
        : e.type === 'wornOut' || e.type === 'weaponWorn' ? (byMe ? 'end' : null)
        : e.type === 'contract' ? (byMe ? 'quest' : null)
        : e.type === 'contractTaken' ? (byMe ? 'quest' : mine ? 'arm' : null)
        : e.type === 'contractDone' ? (byMe ? 'loot' : mine ? 'end' : null)
        : e.type === 'contractLost' ? (byMe ? 'gasp' : mine ? 'loot' : null)
        : e.type === 'contractOver' ? (mine ? 'end' : null)
        : e.type === 'smash' ? (byMe || close(e.at, 30) ? 'bones' : null)
        : e.type === 'caught' ? (byMe ? 'gasp' : close(e.at, 30) ? 'bones' : null)
        : e.type === 'catch' ? (byMe ? 'loot' : null)
        : e.type === 'thaw' ? (mine ? 'celebrate' : null)
        : e.type === 'lightning' ? (close(e.at, 45) ? 'thunder' : close(e.at, 160) ? 'thunderFar' : null)
        : null;
      if (sfx) music.play(sfx);
    }
    // A devil comes close: a gasp, once, with the warning line.
    const devilNear = !!sim.devilNear(me);
    if (devilNear && !devilWasNear) music.play('gasp');
    devilWasNear = devilNear;
    // A bolt is marked close by: the air crackles, once per bolt.
    const strike = me.ghost ? undefined : sim.strikeNear(me.pos, 10);
    if (strike && strike.at !== lastStrikeAt) music.play('crackle');
    if (strike) lastStrikeAt = strike.at;
    if (me.sense && me.sense.until !== lastSenseUntil) music.play('sense');
    lastSenseUntil = me.sense ? me.sense.until : -1;
    if (me.seek && me.seek.until !== lastSeekUntil) music.play('seek');
    lastSeekUntil = me.seek ? me.seek.until : -1;
    const g = sim.rangeOf(me)?.game;
    const rally = sim.fieldOf(me)?.balls.length;
    const until = Math.min(me.quest?.until ?? Infinity, me.duel?.until ?? Infinity);
    music.mood = until < Infinity
      ? until - sim.time < 10 ? 'urgent' : 'hunt'
      : g ? (g.timeLeft < 15 ? 'urgent' : 'hunt')
      : me.crown || rally || sim.growingFlowers().some((f) => sim.canSee(me, f)) || sim.mushrooms.some((m) => sim.noticesMushroom(me, m)) ? 'hunt'
      : 'calm';
    // A song you just bought goes straight on the radio, which tunes in to its station.
    music.owned = me.owned;
    const songs = me.owned.filter((id) => track(id));
    if (songs.length > songsOwned) music.setTrack(songs[songs.length - 1]);
    songsOwned = songs.length;
    const skip = stationSongs(me.owned, music.station).length > 1 ? ' (Shift+N)' : '';
    const sound = `📻 <span class="station">${station(music.station).name}</span> (N) · ♪ ${track(music.track)?.name ?? ''}${skip} · ${music.muted ? 'Music off (M)' : 'Music on (M)'}`;
    if (sound !== soundHtml) $('sound').innerHTML = soundHtml = sound;
  };

  // Exposed for debugging in the browser console.
  (window as unknown as { game: unknown }).game = { sim, me, view, music, stats: localStats, ...debug };

  let acc = 0;
  let last = performance.now();
  const fps = new FpsMeter();
  const frame = (now: number) => {
    const began = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    frameTick(dt);
    if (!paused) {
      acc += dt;
      while (acc >= STEP) {
        tick(input, STEP);
        acc -= STEP;
      }
    }
    if (view.debug) {
      cheated = true;
      me.coins = DEBUG_COINS;
    }
    // The shack being placed: whether it can stand there, shown by its see-through model.
    if (me.ghost) input.stopPlacing();
    const placing = (hud.placing = input.placing);
    if (placing) {
      const monument = placing.monument && { ...placing.monument, outfit: me.outfit };
      const pos = sim.buildSpot(me, view.cameraYaw, monument);
      const turn = input.placingTurn();
      if (isWaypoint(placing.kind)) roadPlan.update(pos, turn, now / 1000);
      else roadPlan.reset();
      const roads = roadPlan.chosen();
      placing.links = roads.map((r) => r.to.id);
      placing.gate = placing.kind === 'teleporter' ? roadPlan.gate(me)?.id : undefined;
      placing.problem = sim.buildProblem(me, view.cameraYaw, placing.kind, roads, monument) ?? (placing.town ? sim.townNameProblem(placing.town) : null);
      view.previewShack({ kind: placing.kind, monument, pos, turn, ok: !placing.problem });
    } else {
      roadPlan.reset();
      view.previewShack(null);
    }
    const decorating = (hud.decorating = input.decorating);
    if (decorating) {
      decorating.at = add(me.pos, scale(fromHeading(view.cameraYaw), DECOR_DIST + decorSpec(decorating.kind).radius));
      decorating.problem = sim.decorProblem(me, decorating.kind, decorating.at);
    }
    view.previewDecor(decorating && { kind: decorating.kind, color: decorating.color, pos: decorating.at, turn: input.placingTurn(), ok: !decorating.problem });
    walls.update(view.cameraYaw);
    view.previewWall(walls.plan?.order ? { order: walls.plan.order, ok: !walls.plan.problem } : null);
    view.previewRoads(roadPlan);
    view.update(dt, now / 1000);
    hud.update(dt);
    input.gate = hud.gate;
    $('host-away').style.display = ((debug.session as PublicSession | undefined)?.guest ?? (debug.guest as Guest | undefined))?.hostAway ? 'block' : 'none';
    shop.update();
    shack.update();
    waypoint.update();
    mapTable.update();
    reviver.update();
    monument.update();
    town.update();
    guild.update();
    chat.update();
    decor.update();
    contracts.update();
    if (!cheated && !(debug.world as WorldPanel | undefined)?.keeper && !(debug.guest as Guest | undefined)?.world) saveWardrobe(me, sim.setAside(me));
    sounds();
    const line = fps.frame(began, performance.now(), view.gpu.ms);
    if (line) $('fps').innerHTML = `${line}<br>Picture: ${PICTURES.find((p) => p.id === loadPicture())!.name} (L)`;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const swing = new Swing();
const lookout = new Lookout();

/** How close (in radians) a pigeon must be to your line of aim for the shot to go to its height. */
const PIGEON_AIM_HELP = 0.12;

/**
 * Bow and slingshot aiming. You choose the direction with the camera: its heading,
 * and how far it is tilted up (look up past level to aim up into the trees).
 * - A pigeon close to your line of aim: the shot arcs to be at its height when it
 *   gets there (where a flying one will be by then). The heading is still yours.
 * - A zeppelin on your line of aim: the shot arcs to meet it there.
 * - Otherwise, looking up: the shot follows your line of aim.
 * - Otherwise: the shot is lobbed to come down at the distance of whoever (or whichever
 *   deer) is closest to your line of aim, at chest height.
 */
function withAim(sim: Sim, me: Player, view: WorldView | null, i: PlayerInput): PlayerInput {
  i = lookout.apply(sim, me, view, i);
  i = swing.apply(sim, me, view, i, STEP);
  if (view) view.golfShot = swing.shot;
  if (i.golfCharge) return i;
  if (weaponClass(me.item) !== 'bow' || i.aim === undefined || !view) return i;
  const { from, dir } = view.aimRay();
  const shot = shotStats(me.item);
  // When the shot leaves: the end of the draw, or a full draw from now.
  const release = me.action ? me.action.end : sim.time + shot.draw;
  let pigeon: { d: number; y: number } | null = null;
  let bestOff = PIGEON_AIM_HELP;
  for (const pg of sim.pigeons) {
    if ((pg.state !== 'perched' && pg.state !== 'flying') || !sim.canSeePigeon(me, pg)) continue;
    let at = pigeonAt(pg, release);
    at = pigeonAt(pg, release + dist(me.pos, at.pos) / shot.speed);
    const to = new THREE.Vector3(at.pos.x - from.x, at.y - from.y, at.pos.z - from.z);
    const d = Math.hypot(to.x, to.z);
    if (d > shot.maxRange) continue;
    const off = to.angleTo(dir);
    if (off < bestOff) {
      bestOff = off;
      pigeon = { d, y: at.y };
    }
  }
  if (pigeon) return { ...i, aimDist: pigeon.d, aimY: pigeon.y };
  const el = Math.asin(dir.y);
  // A zeppelin on the line of aim (not your own): the shot arcs to meet it there.
  const ship = zeppelinOnLine(sim.zeppelins.filter((z) => z.id !== me.ride?.vehicle), me.pos, from.y, i.aim, el, shot.maxRange);
  if (ship) return { ...i, aimDist: ship.d, aimY: ship.y };
  if (el > 0.12) {
    // Looking up at nothing in particular: along the line of aim.
    const d = Math.min(ARROW_DEFAULT_RANGE, 30 / Math.max(0.2, Math.tan(el)));
    return { ...i, aimDist: d, aimY: from.y + Math.tan(el) * d };
  }
  return { ...i, aimDist: sim.aimDistance(me, i.aim) };
}
