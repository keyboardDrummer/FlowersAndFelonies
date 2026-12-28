import { escapeHtml } from './buildings/format';
import { HumanInput } from './input';
import { eBusyHere } from './shack';
import { BALL_FEE_MAX, cleanFee, Shack } from './sim/shacks';
import { feeOf, Player, Sim } from './sim/sim';

const price = (coins: number) => (coins ? `◉&nbsp;${coins}` : 'free');

/** What the prompt says at a crystal ball. */
export const ballPrompt = (sim: Sim, s: Shack, me: Player) =>
  s.owner === me.id
    ? `Press <kbd>E</kbd> to look into your crystal ball, or to set its price <small>(${price(feeOf(s))})</small>`
    : `Press <kbd>E</kbd> for ${s.owner < 0 ? 'the' : `${escapeHtml(s.ownerName)}'s`} crystal ball: a look at the whole map <small>(${price(sim.scryCost(me, s))})</small>`;

/**
 * A crystal ball: E at one opens this window, where you pay for a look, or set the price if it is yours. The map itself is
 * drawn by the Hud for as long as the look lasts; E or Esc ends that, and so does walking away.
 */
export class CrystalBallPanel {
  private readonly el = document.getElementById('crystal')!;
  private open = false;
  private html = '';

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
    private readonly input: HumanInput,
  ) {
    // Clicks here must not reach the game.
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      const s = this.here();
      if (!b || b.disabled || !s) return;
      if (b.dataset.look) this.input.scry({ ball: s.id, fee: Number(b.dataset.look) });
      if (b.dataset.fee) this.input.setFee(Number(b.dataset.fee));
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      if (this.me.scrying !== undefined) {
        if (e.code === 'KeyE' || e.code === 'Escape') this.input.stopScry();
      } else if (e.code === 'KeyE' && this.here() && !eBusyHere(this.sim, this.me, this.open)) this.setOpen(!this.open);
      else if (['Escape', 'KeyZ', 'KeyJ', 'KeyB', 'KeyT'].includes(e.code)) this.setOpen(false);
    });
  }

  get isOpen() {
    return this.open;
  }

  /** The ball E is about here: a shop or monument within reach goes first. */
  private here() {
    return this.sim.shackAt(this.me) || this.sim.monumentAt(this.me) ? undefined : this.sim.ballAt(this.me);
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
    const s = this.here();
    // Once you see the map, the window has done its work.
    if (!s || me.scrying !== undefined) return this.setOpen(false);
    const own = s.owner === me.id;
    const fee = feeOf(s);
    const cost = sim.scryCost(me, s);
    const step = (by: number) => `<button data-fee="${cleanFee(fee + by)}"${cleanFee(fee + by) === fee ? ' disabled' : ''}>${by < 0 ? '−' : '+'} ${Math.abs(by)}</button>`;
    const html =
      `<div class="head"><h2>${own ? 'Your crystal ball' : s.owner < 0 ? 'An old crystal ball' : `${escapeHtml(s.ownerName)}'s crystal ball`}</h2><div class="coins">◉ <b>${me.coins}</b> coins</div></div>` +
      '<p>It shows you the whole map, for as long as you stand here.</p>' +
      `<div class="row"><button data-look="${cost}" class="buy"${me.coins < cost ? ' disabled' : ''}>Look into it · ${price(cost)}</button></div>` +
      (own
        ? `<p>Others paid you <b>◉ ${s.earned}</b> so far. They pay for a look: <b>${price(fee)}</b></p><div class="row">${[-10, -1, 1, 10].map(step).join('')}</div>` +
          `<p class="small">You get all of it, wherever you are. The most you can ask is ◉ ${BALL_FEE_MAX}.</p>`
        : cost
          ? `<p class="small">All of it goes to ${escapeHtml(s.ownerName)}, who set the price.</p>`
          : '') +
      '<p class="small"><kbd>E</kbd> or <kbd>Esc</kbd> closes.</p>';
    if (html !== this.html) this.el.innerHTML = this.html = html;
  }
}
