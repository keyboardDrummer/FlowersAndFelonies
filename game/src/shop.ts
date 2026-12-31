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
import {
  isFree,
  ownsTrack,
  STATIONS,
  stationSongs,
  Track,
  TRACKS,
} from './sim/tracks';
import { keeperHtml } from './shopkeeping';
import { purseHtml } from './purse';
import { eBusyHere } from './shack';

/** The radio the shop's music tab plays songs on. */
export interface Radio {
  readonly track: string;
  readonly station: string;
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
      if (b.dataset.price) this.input.setPrice(Number(b.dataset.price));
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
          : `<button data-buy="${c.id}" class="buy" ${!sim.canPay(me, cost, 'market') ? 'disabled' : ''}>◉ ${cost}</button>`;
        return `<div class="item${worn ? ' worn' : owned ? ' owned' : ''}">${img}<div class="name">${c.name}</div><div class="tier">${'★'.repeat(c.tier + 1)}</div>${action}</div>`;
      })
      .join('');
    const shack = sim.shopAt(me);
    const html =
      `<div class="head"><h2>Market</h2>${purseHtml(sim, me, 'market')}</div>` +
      (shack ? keeperHtml(shack, me.id, sim.hovelsFor(shack.village), sim.duesFor(shack)) : '') +
      '<p class="small">Open to the living and to ghosts.</p>' +
      `<p class="small">Clothes, accessories and songs are only for fun, and what you spend comes off your score. Prices double with each ★, and every item you own makes the next one ${Math.round((PRICE_OWNED_GROWTH - 1) * 100)}% dearer. You own ${me.owned.length}.</p>` +
      `<div class="tabs">${tabs}</div><div class="items">${cards}</div>` +
      (this.tab === 'music' ? '<p class="small">A song you buy joins its radio station, which plays all the songs you have for it in turn. During play, <kbd>N</kbd> switches the station and <kbd>Shift</kbd>+<kbd>N</kbd> skips to its next song. Only you hear your radio.</p>' : '') +
      '<p class="small">Press <kbd>E</kbd> or <kbd>Esc</kbd> to close the market.</p>';
    if (!force && html === this.html) return;
    this.html = html;
    this.el.innerHTML = html;
  }

  /** The music tab: the radio stations, each with its songs. */
  private songCards(): string {
    return STATIONS.map((s) => {
      const songs = TRACKS.filter((t) => t.station === s.id);
      const on = this.radio.station === s.id;
      return `<div class="radio-station${on ? ' on' : ''}" style="--station:${hex(s.color)}"><b>📻 ${s.name}</b> <span>${s.blurb}</span> <small>${on ? 'on now · ' : ''}${stationSongs(this.me.owned, s.id).length} of ${songs.length} songs</small></div>${this.records(songs)}`;
    }).join('');
  }

  /** A record per song, to buy or to put on the radio. */
  private records(songs: Track[]): string {
    const { me, sim } = this;
    return songs.map((t) => {
      const owned = ownsTrack(me.owned, t.id);
      const playing = this.radio.track === t.id;
      const cost = sim.priceFor(me, t.id);
      const img = `<span class="record" style="--label:${hex(t.color)}"></span>`;
      const action = owned
        ? `<button data-play="${t.id}" class="${playing ? 'worn' : 'wear'}" ${playing ? 'disabled' : ''}>${playing ? '♪ Playing' : 'Play'}</button>`
        : `<button data-buy="${t.id}" class="buy" ${!sim.canPay(me, cost, 'market') ? 'disabled' : ''}>◉ ${cost}</button>`;
      const tier = isFree(t.id) ? 'free' : '★'.repeat(t.tier + 1);
      return `<div class="item song${playing ? ' worn' : owned ? ' owned' : ''}">${img}<div class="name">${t.name}</div><div class="blurb">${t.blurb}</div><div class="tier">${tier}</div>${action}</div>`;
    }).join('');
  }
}
