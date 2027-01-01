import { escapeHtml } from './buildings/format';
import { HumanInput } from './input';
import { eBusyHere } from './shack';
import {
  cleanFee,
  LIFE_EVERY,
  MAP_FEE_MAX,
  REVIVER_LIVES,
  ReviverFor,
  Shack,
} from './sim/shacks';
import {
  livesOf,
  Player,
  reviverFee,
  Sim,
  whomOf,
} from './sim/sim';

const price = (coins: number) => (coins ? `◉&nbsp;${coins}` : 'free');
const lives = (s: Shack) => `${livesOf(s)} of ${REVIVER_LIVES} lives`;

/** The revival totem E is about here, if any: whatever else E does goes first. */
const reviverHere = (sim: Sim, me: Player): Shack | undefined => {
  if (me.ghost) return sim.usableTotem(me) || sim.shopAt(me) ? undefined : sim.reviverAt(me);
  return sim.shackAt(me) || sim.monumentAt(me) || sim.mapTableAt(me) || sim.waypointBy(me) || sim.squareAt(me) ? undefined : sim.reviverAt(me);
};

/** What the prompt says at a revival totem that a player built; empty when E is about something else. */
export const reviverPrompt = (sim: Sim, me: Player): string => {
  const s = reviverHere(sim, me);
  if (!s) return '';
  if (me.ghost) {
    const problem = sim.comeBackProblem(me, s);
    return problem ? `You cannot come back here: ${escapeHtml(problem)}` : `<kbd>E</kbd>: come back to life <small>(${price(sim.comeBackCost(me, s))} · ${lives(s)})</small>`;
  }
  if (s.owner === me.id) return `<kbd>E</kbd>: who may use your revival totem <small>(${lives(s)})</small>`;
  return `${escapeHtml(s.ownerName)}'s revival totem <small>(${lives(s)}${sim.mayComeBack(me, s) ? ` · ${price(sim.comeBackCost(me, s))}` : ' · not for you'})</small>`;
};

/** A revival totem of a player: E brings a ghost back to life there, and opens this window for its owner. */
export class ReviverPanel {
  private readonly el = document.getElementById('reviver')!;
  private open = false;
  private html = '';

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
    private readonly input: HumanInput,
  ) {
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.whom) this.input.setReviver({ whom: b.dataset.whom as ReviverFor });
      if (b.dataset.fee) this.input.setReviver({ fee: Number(b.dataset.fee) });
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat || !input.enabled || e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyE') {
        const s = reviverHere(sim, me);
        if (me.ghost && s) this.input.comeBack({ at: s.id, fee: sim.comeBackCost(me, s) });
        else this.setOpen(!this.open && s?.owner === me.id && !eBusyHere(sim, me, false));
      } else if (['Escape', 'KeyZ', 'KeyJ', 'KeyB', 'KeyT', 'KeyU', 'Enter'].includes(e.code)) this.setOpen(false);
    });
  }

  get isOpen() {
    return this.open;
  }

  private setOpen(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    this.html = '';
    this.el.style.display = open ? 'block' : 'none';
    if (open && document.pointerLockElement) document.exitPointerLock();
    this.update();
  }

  /** Call every frame. */
  update() {
    if (!this.open) return;
    const { sim, me } = this;
    const s = me.ghost ? undefined : reviverHere(sim, me);
    if (!s || s.owner !== me.id) return this.setOpen(false);
    const guild = sim.guildOf(me);
    const fee = reviverFee(s);
    const whom = whomOf(s);
    const choice = (f: ReviverFor, text: string, off = false) => `<button data-whom="${f}"${whom === f ? ' class="chosen"' : ''}${off ? ' disabled' : ''}>${text}</button>`;
    const step = (by: number) => `<button data-fee="${cleanFee(fee + by)}"${cleanFee(fee + by) === fee ? ' disabled' : ''}>${by < 0 ? '−' : '+'} ${Math.abs(by)}</button>`;
    const html =
      `<h2>Your revival totem</h2><p><b>${lives(s)}</b> left. One comes back every ${LIFE_EVERY} s.</p>` +
      `<p>Who may come back to life here?</p><div class="row">${choice('all', 'Everyone')}${choice('guild', guild ? escapeHtml(guild.name) : 'My guild', !guild)}${choice('me', 'Only me')}</div>` +
      `<p>They pay you: <b>${price(fee)}</b></p><div class="row">${[-10, -1, 1, 10].map(step).join('')}</div>` +
      `<p class="small">So far you got ◉ ${s.earned}. For you it is free. The most you can ask is ◉ ${MAP_FEE_MAX}. <kbd>E</kbd> or <kbd>Esc</kbd> closes.</p>`;
    if (html !== this.html) this.el.innerHTML = this.html = html;
  }
}
