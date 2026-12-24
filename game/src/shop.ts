import {
  COSMETICS,
  PRICE_OWNED_GROWTH,
  Slot,
  SLOT_LABEL,
  SLOTS,
} from './sim/cosmetics';
import { Player, Sim } from './sim/sim';
import { HumanInput } from './input';
import { itemThumbnails } from './render/cosmetics';
import { FREE_TRACK, ownsTrack, TRACKS } from './sim/tracks';
import { shackEarned, shackShare } from './sim/shacks';
import { escapeHtml } from './buildings/format';
import { eBusyHere } from './shack';

/** The radio the shop's music tab plays songs on. */
export interface Radio {
  readonly track: string;
  setTrack(id: string): void;
}

type Tab = Slot | 'music';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/**
 * A market's inventory. A player at a market, living or a ghost, presses E to open it, and E or Esc
 * to close it. It also closes when they walk away.
 */
export class ShopPanel {
  private el = $('shop');
  private open = false;
  private tab: Tab = 'hat';
  private html = '';

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
    private readonly input: HumanInput,
    private readonly radio: Radio,
  ) {
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.tab) this.tab = b.dataset.tab as Tab;
      if (b.dataset.play) this.radio.setTrack(b.dataset.play);
      if (b.dataset.buy) this.input.buy(b.dataset.buy);
      if (b.dataset.wear) this.input.wear(b.dataset.wear);
      this.render(true);
    });
    // Clicks in the shop must not reach the game.
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Escape') this.setOpen(false);
      // E at a market; but at a revival totem E brings you back to life instead, and so on.
      if (e.code === 'KeyE' && this.sim.shopAt(this.me) && !eBusyHere(this.sim, this.me, this.open)) this.setOpen(!this.open);
    });
  }

  /** Whether the shop window is open. */
  get isOpen() {
    return this.open;
  }

  private setOpen(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    this.el.style.display = open ? 'block' : 'none';
    // Free the mouse so the shop can be clicked.
    if (open && document.pointerLockElement) document.exitPointerLock();
    if (open) this.render(true);
  }

  update() {
    if (!this.sim.shopAt(this.me)) this.setOpen(false);
    if (this.open) this.render();
  }

  private render(force = false) {
    const me = this.me;
    const sim = this.sim;
    const thumbs = itemThumbnails(COSMETICS.map((c) => c.id));
    const items = COSMETICS.filter((c) => c.slot === this.tab);
    const tabs =
      SLOTS.map(
        (s) => `<button class="tab${s === this.tab ? ' on' : ''}" data-tab="${s}">${SLOT_LABEL[s]}${me.outfit[s] ? ' •' : ''}</button>`,
      ).join('') + `<button class="tab${this.tab === 'music' ? ' on' : ''}" data-tab="music">♪ Music</button>`;
    const cards = this.tab === 'music' ? this.songCards() : items
      .map((c) => {
        const owned = me.owned.includes(c.id);
        const worn = me.outfit[c.slot] === c.id;
        const cost = sim.priceFor(me, c.id);
        const pic = thumbs.get(c.id);
        const img = pic ? `<img src="${pic}" alt="">` : `<span class="swatch" style="background:${hex(c.color)}"></span>`;
        const action = owned
          ? `<button data-wear="${c.id}" class="${worn ? 'worn' : 'wear'}">${worn ? 'Take off' : 'Wear'}</button>`
          : `<button data-buy="${c.id}" class="buy" ${me.coins < cost ? 'disabled' : ''}>◉ ${cost}</button>`;
        return `<div class="item${worn ? ' worn' : owned ? ' owned' : ''}">${img}<div class="name">${c.name}</div><div class="tier">${'★'.repeat(c.tier + 1)}</div>${action}</div>`;
      })
      .join('');
    const shack = sim.shopAt(me);
    const builder = !shack
      ? ''
      : shack.owner === me.id
        ? `You built this market: others spent <b>◉ ${shack.sales}</b> here, which earned you <b>◉ ${shackEarned(shack.kind, shack.sales)}</b> so far. `
        : shack.owner < 0
          ? 'Nobody built this market, so nobody earns anything on what you buy. '
          : `Built by <b>${escapeHtml(shack.ownerName)}</b>, who gets ${Math.round(shackShare(shack.kind) * 100)}% of every sale. `;
    const html =
      `<div class="head"><h2>Market</h2><div class="coins">◉ <b>${me.coins}</b> coins</div></div>` +
      `<p class="small">${builder}Open to the living and to ghosts.</p>` +
      `<p class="small">Clothes, accessories and songs are only for fun, and what you spend comes off your score. Prices double with each ★, and every item you own makes the next one ${Math.round((PRICE_OWNED_GROWTH - 1) * 100)}% dearer. You own ${me.owned.length}.</p>` +
      `<div class="tabs">${tabs}</div><div class="items">${cards}</div>` +
      (this.tab === 'music' ? '<p class="small">Songs you own play on your radio: press <kbd>N</kbd> during play to switch the station. Only you hear your radio.</p>' : '') +
      '<p class="small">Press <kbd>E</kbd> or <kbd>Esc</kbd> to close the market.</p>';
    if (!force && html === this.html) return;
    this.html = html;
    this.el.innerHTML = html;
  }

  /** The music tab: a record per song, to buy or to put on the radio. */
  private songCards(): string {
    const me = this.me;
    return TRACKS.map((t) => {
      const owned = ownsTrack(me.owned, t.id);
      const playing = this.radio.track === t.id;
      const cost = this.sim.priceFor(me, t.id);
      const img = `<span class="record" style="--label:${hex(t.color)}"></span>`;
      const action = owned
        ? `<button data-play="${t.id}" class="${playing ? 'worn' : 'wear'}" ${playing ? 'disabled' : ''}>${playing ? '♪ Playing' : 'Play'}</button>`
        : `<button data-buy="${t.id}" class="buy" ${me.coins < cost ? 'disabled' : ''}>◉ ${cost}</button>`;
      const tier = t.id === FREE_TRACK ? 'free' : '★'.repeat(t.tier + 1);
      return `<div class="item song${playing ? ' worn' : owned ? ' owned' : ''}">${img}<div class="name">${t.name}</div><div class="blurb">${t.blurb}</div><div class="tier">${tier}</div>${action}</div>`;
    }).join('');
  }
}
