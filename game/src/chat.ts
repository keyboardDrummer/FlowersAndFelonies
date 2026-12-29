import { escapeHtml, hex } from './buildings/format';
import { HumanInput } from './input';
import { CHAT_MAX, Player, Sim } from './sim/sim';

/** A new line stays on the screen this long (seconds), at most this many at once; while you type, more of them. */
const SHOWN_SECONDS = 12;
const SHOWN = 4;
const SHOWN_TYPING = 10;

/** People you do not want to hear, by player id: for as long as this game lasts, and only on this screen. */
export const muted = new Set<number>();

/**
 * What people in your town say. Enter opens the line to type in, Enter again sends it and Esc leaves it. Nothing shows while
 * nobody says anything.
 */
export class TownChat {
  private readonly el = document.getElementById('chat')!;
  private readonly lines: HTMLElement;
  private readonly box: HTMLInputElement;
  private readonly form: HTMLElement;
  private readonly head: HTMLElement;
  private html = '';
  private open = false;
  /** Someone else said something new. */
  onLine: () => void = () => {};
  private heard: number;

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
    private readonly input: HumanInput,
  ) {
    this.el.innerHTML = `<div class="lines"></div><div class="say"><div class="to"></div><input type="text" maxlength="${CHAT_MAX}" autocomplete="off" aria-label="Say something to your town"></div>`;
    this.lines = this.el.querySelector('.lines')!;
    this.form = this.el.querySelector('.say')!;
    this.head = this.el.querySelector('.to')!;
    this.box = this.el.querySelector('input')!;
    this.heard = Math.max(0, ...sim.chats.map((c) => c.id));
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    this.box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        // (Or this same press would open it again.)
        e.stopPropagation();
        if (this.box.value.trim()) this.input.say(this.box.value);
        this.setOpen(false);
      } else if (e.key === 'Escape') this.setOpen(false);
    });
    this.box.addEventListener('blur', () => this.setOpen(false));
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
      if (e.repeat || !input.enabled || e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return;
      this.setOpen(!this.open);
    });
  }

  private setOpen(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    this.box.value = '';
    this.update();
    if (open && this.me.village) {
      // Keys that were held down when it opened would never come up.
      this.input.letGo();
      this.box.focus();
    } else this.box.blur();
  }

  /** Call every frame. */
  update() {
    const { sim, me } = this;
    const town = me.village;
    const mine = town ? sim.chats.filter((c) => c.town === town && !muted.has(c.by)) : [];
    if (mine.some((c) => c.id > this.heard && c.by !== me.id)) this.onLine();
    this.heard = Math.max(this.heard, ...sim.chats.map((c) => c.id));
    const shown = this.open ? mine.slice(-SHOWN_TYPING) : mine.filter((c) => sim.time - c.at < SHOWN_SECONDS).slice(-SHOWN);
    const line = (c: (typeof mine)[number]) => {
      const p = sim.player(c.by);
      const name = `<i class="dot" style="background:${p ? hex(p.color) : '#ddd'}"></i><b>${escapeHtml(c.name)}</b>`;
      return c.deed ? `<div class="deed">${name} ${escapeHtml(c.text)}</div>` : `<div>${name}: ${escapeHtml(c.text)}</div>`;
    };
    const html = this.open && !town ? '<div class="deed">You are in no town yet. Press <kbd>E</kbd> at a town square to join one, and talk to its people here.</div>' : shown.map(line).join('');
    if (html !== this.html) this.lines.innerHTML = this.html = html;
    this.form.style.display = this.open && town ? 'block' : 'none';
    if (this.open && town) this.head.textContent = `To everyone in ${town} · Enter sends, Esc closes`;
    this.el.style.display = html || (this.open && town) ? 'block' : 'none';
  }
}
