/** Saved worlds on screen: the list on the start screen, and the "Save this world" button in a private game. */
import { escapeHtml } from './buildings/format';
import { OPEN_ELSEWHERE, OwnGame, WorldKeeper } from './keeper';
import {
  OpenWorld,
  parseSave,
  SaveError,
  WORLD_NAME_MAX,
} from './save';
import { cleanText } from './sim/monuments';
import { zoneOf } from './sim/zones';
import {
  addWorld,
  deleteWorld,
  keepForGood,
  lockWorld,
  readWorld,
  Slot,
  StoredWorld,
  storedWorlds,
} from './worldStore';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** "just now", "today, 14:05", "yesterday, 20:15" or "3 Jan 2027". */
export function when(at: number, now = Date.now()): string {
  if (!at) return 'some time ago';
  const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((day(now) - day(at)) / 86400000);
  if (now - at < 60000) return 'just now';
  if (days > 1) return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${days ? 'yesterday' : 'today'}, ${clock(at)}`;
}
const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/** "Remy", "Remy and Kim", or "Remy, Kim, Sam and 4 more", whoever played last first. */
export function playedBy(members: StoredWorld['members']): string {
  const names = [...members].sort((a, b) => b.at - a.at).map((m) => m.name);
  const shown = names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : (shown[0] ?? 'nobody yet');
}

const fileName = (name: string) => `${name.normalize('NFKD').replace(/[^\w -]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'world'}.flowers.json`;

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = fileName(name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** The list "Your worlds" on the start screen. */
export class WorldList {
  private worlds: StoredWorld[] = [];
  /** What went wrong, by world. */
  private readonly trouble = new Map<string, string>();
  private busy = false;

  /** @param onOpen Plays on in the world that was opened. */
  constructor(private readonly onOpen: (keeper: WorldKeeper, world: OpenWorld) => void) {
    $('world-list').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-do]');
      const w = this.worlds.find((x) => x.id === b?.dataset.world);
      if (b && w) void this.act(b.dataset.do!, w);
    });
    const file = $<HTMLInputElement>('world-file');
    $('world-load').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      file.value = '';
      if (f) await this.load(await f.text());
    });
    void this.refresh();
  }

  private say(text: string) {
    $('world-error').textContent = text;
  }

  async refresh() {
    try {
      this.worlds = await storedWorlds();
    } catch {
      // No storage (a private window, for example): then there are none.
      this.worlds = [];
    }
    $('worlds').classList.toggle('none', !this.worlds.length);
    $('world-list').innerHTML = this.worlds.map((w) => this.row(w)).join('');
    if (this.worlds.length) $('world-safe').textContent = (await navigator.storage?.persisted?.().catch(() => false)) ? '' : 'The browser may clear them (Safari does after a week without a visit): download the ones you care about.';
  }

  private row(w: StoredWorld): string {
    const why = this.trouble.get(w.id);
    const button = (act: string, label: string, title = '') => `<button type="button" data-do="${act}" data-world="${escapeHtml(w.id)}"${title ? ` title="${title}"` : ''}>${label}</button>`;
    return (
      `<li><div class="about"><b>${escapeHtml(w.name)}</b> <span>${zoneOf(w.zone).title}</span><br>` +
      `<small>Last played ${when(w.savedAt)} · ${escapeHtml(playedBy(w.members))}</small></div>` +
      `<div class="do">${button('open', 'Continue')}${button('download', 'Download', 'Save a copy as a file, for another computer or to be safe')}${button('delete', 'Delete')}</div>` +
      (why ? `<p class="why">${escapeHtml(why)} ${w.beforeAt ? button('before', `Open how it was ${when(w.beforeAt)}`) : ''}</p>` : '') +
      '</li>'
    );
  }

  private async act(what: string, w: StoredWorld) {
    if (this.busy) return;
    this.busy = true;
    this.say('');
    try {
      if (what === 'open' || what === 'before') await this.open(w, what === 'open' ? 'now' : 'before');
      else if (what === 'download') download(w.name, (await readWorld(w.id, 'now')) ?? '');
      else if (what === 'delete') await this.delete(w);
    } catch (err) {
      this.say((err as Error).message);
    }
    this.busy = false;
  }

  private async open(w: StoredWorld, from: Slot) {
    try {
      const { keeper, world } = await WorldKeeper.open(w.id, from);
      this.onOpen(keeper, world);
    } catch (err) {
      if (!(err instanceof SaveError)) throw err;
      // (Only a damaged one: a world that is too new just has to wait.)
      if (err.kind === 'newer') throw err;
      this.trouble.set(w.id, `${err.message} It is left as it is.`);
      await this.refresh();
    }
  }

  private async delete(w: StoredWorld) {
    const free = await lockWorld(w.id);
    if (!free) throw new Error(OPEN_ELSEWHERE);
    try {
      if (!confirm(`Delete “${w.name}”? Everything built in it is gone for good, for everyone who played there.`)) return;
      await deleteWorld(w.id);
    } finally {
      free();
    }
    await this.refresh();
  }

  /** Puts a world out of a file in the list. */
  private async load(text: string) {
    this.say('');
    try {
      const save = parseSave(text);
      const free = await lockWorld(save.id);
      if (!free) throw new Error(OPEN_ELSEWHERE);
      try {
        const old = (await storedWorlds()).find((w) => w.id === save.id);
        if (old && !confirm(`“${old.name}” is in this browser already, last played ${when(old.savedAt)}. Replace it with the one from the file, last played ${when(save.savedAt)}?`)) return;
        const { id, code, name, zone, createdAt, members, savedAt } = save;
        await addWorld({ id, code, name, zone, createdAt, members, savedAt }, text, '');
      } finally {
        free();
      }
      void keepForGood();
      this.trouble.delete(save.id);
      await this.refresh();
    } catch (err) {
      this.say((err as Error).message);
    }
  }
}

/** In a private game: the button to save it as a world, and once it is one, its name and when it was last saved. */
export class WorldPanel {
  keeper: WorldKeeper | null = null;
  private note = '';
  private shown = '';

  constructor(
    private readonly game: OwnGame,
    private readonly code: string,
  ) {
    const form = $<HTMLFormElement>('world-form');
    const name = $<HTMLInputElement>('world-name');
    const button = $<HTMLButtonElement>('world-save');
    name.maxLength = WORLD_NAME_MAX;
    button.addEventListener('click', () => {
      button.hidden = true;
      form.hidden = false;
      name.value = `${game.me.name}'s world`;
      name.focus();
      name.select();
    });
    name.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      form.hidden = true;
      button.hidden = false;
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const chosen = cleanText(name.value, WORLD_NAME_MAX);
      if (!chosen) return;
      form.hidden = true;
      try {
        this.keep(await WorldKeeper.begin(this.game, this.code, chosen));
      } catch (err) {
        button.hidden = false;
        this.note = `It could not be saved: ${(err as Error).message}`;
      }
      this.render();
    });
    $('world-note').addEventListener('click', () => {
      this.note = '';
      this.render();
    });
    $('world').style.display = 'block';
    setInterval(() => this.render(), 1000);
    // Not only at the end: closing a tab does not wait for a save to be written.
    document.addEventListener('visibilitychange', () => document.hidden && void this.keeper?.save());
    window.addEventListener('pagehide', () => void this.keeper?.save());
  }

  /** The game is a saved world from now on. */
  keep(keeper: WorldKeeper, note = '') {
    this.keeper = keeper;
    this.note = note;
    $('world-save').hidden = true;
    this.render();
  }

  private render() {
    const k = this.keeper;
    const html =
      (k ? `<b>${escapeHtml(k.card.name)}</b> · ${k.problem ? `<span class="warn">${escapeHtml(k.problem)}</span>` : `saved ${clock(k.savedAt)}`}` : '');
    if (html !== this.shown) $('world-status').innerHTML = this.shown = html;
    const note = $('world-note');
    if (note.textContent !== this.note) note.textContent = this.note;
  }
}
