import { Player, Sim, VEHICLE_PRICE, VehicleKind } from './sim/sim';
import { HumanInput } from './input';
import { WEAPON_LIFE, WEAPONS, Weapon, weaponSpec } from './sim/weapons';
import { shackEarned, shackShare, shackFor, shackSpec } from './sim/shacks';
import { escapeHtml } from './render/view';
import { shackThumbnails } from './render/weapons';
import { BOOT_LIFE, Boot, SOLD_BOOTS } from './sim/boots';
import { BIKE_SECONDS } from './sim/bike';
import { ZEPPELIN_HP, ZEPPELIN_SEATS, ZEPPELIN_SECONDS } from './sim/zeppelin';

const BOOT_PICS: Record<Boot, string> = { plain: '👞', runner: '🥾', sprint: '👟', skates: '⛸️', quiet: '🥷' };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Whether E means something else for this player here than opening a shack or market (open: one is open now). */
export function eBusyHere(sim: Sim, me: Player, open: boolean) {
  const gate = sim.gateAt(me);
  return !!sim.usableTotem(me) || (!!gate && !!sim.gateOf(gate)) || !!sim.servable(me) || !!me.steal || sim.canSteal(me) || (!open && !!sim.grabbable(me));
}

/** The shack a player stands at, unless it is a market (the ShopPanel's). */
const weaponShackAt = (sim: Sim, p: Player) => {
  const s = sim.shackAt(p);
  return s && s.kind !== 'fun' ? s : undefined;
};

/**
 * What a shack sells (but a market: see ShopPanel). A living player at a shack presses E to open it, and E or
 * Esc to close it. It also closes when they walk away (or die).
 */
export class ShackPanel {
  private el = $('shack');
  private open = false;
  private html = '';

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
    private readonly input: HumanInput,
  ) {
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.arm) this.input.arm(b.dataset.arm as Weapon);
      if (b.dataset.boots) this.input.shoe(b.dataset.boots as Boot);
      if (b.dataset.vehicle) this.input.buyVehicle(b.dataset.vehicle as VehicleKind);
      this.render(true);
    });
    // Clicks in the shack must not reach the game.
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      if (e.code === 'Escape') this.setOpen(false);
      // E at a shack; but at a totem, a marker, a ball post or someone's pockets E does that instead.
      if (e.code === 'KeyE' && weaponShackAt(this.sim, this.me) && !eBusyHere(this.sim, this.me, this.open)) this.setOpen(!this.open);
    });
  }

  get isOpen() {
    return this.open;
  }

  private setOpen(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    this.el.style.display = open ? 'block' : 'none';
    // Free the mouse so the rack can be clicked.
    if (open && document.pointerLockElement) document.exitPointerLock();
    if (open) this.render(true);
  }

  update() {
    if (!weaponShackAt(this.sim, this.me)) this.setOpen(false);
    if (this.open) this.render();
  }

  private render(force = false) {
    const me = this.me;
    const shack = weaponShackAt(this.sim, me);
    if (!shack) return;
    const spec = shackSpec(shack.kind);
    const thumbs = shackThumbnails();
    const carrying = me.carried ? weaponSpec(me.carried)!.name.toLowerCase() : null;
    const cards = WEAPONS.filter((w) => shackFor(w.id) === shack.kind).map((w) => {
      const carried = me.carried === w.id;
      const pic = thumbs.get(w.id);
      const img = pic ? `<img src="${pic}" alt="">` : '<span class="swatch" style="background:#8a8a96"></span>';
      // Carrying one: a new one, for the same price.
      const action = `<button data-arm="${w.id}" class="buy" ${me.coins < w.price ? 'disabled' : ''}>◉ ${w.price}${carried ? ' · new one' : ''}</button>`;
      const left = Math.max(0, me.carriedUntil - this.sim.time);
      const carrying = carried ? `<div class="blurb"><b>Carrying</b>${me.carriedUntil > 0 ? `: ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} left` : ''}</div>` : '';
      return `<div class="item${carried ? ' worn' : ''}">${img}<div class="name">${w.name}</div><div class="blurb">${w.blurb}</div>${carrying}${action}</div>`;
    }).join('');
    const boots = SOLD_BOOTS.map((b) => {
      const worn = me.boots === b.id;
      const left = worn ? Math.max(0, me.bootsUntil - this.sim.time) : 0;
      const pic = thumbs.get(b.id);
      const img = pic ? `<img src="${pic}" alt="">` : `<span class="boot-pic">${BOOT_PICS[b.id]}</span>`;
      // Wearing them: a new pair, for the same price.
      const action = `<button data-boots="${b.id}" class="buy" ${me.coins < b.price ? 'disabled' : ''}>◉ ${b.price}${worn ? ' · new pair' : ''}</button>`;
      const wearing = worn ? `<div class="blurb"><b>Wearing</b>: ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} left</div>` : '';
      return `<div class="item${worn ? ' worn' : ''}">${img}<div class="name">${b.name}</div><div class="blurb">${b.blurb}</div>${wearing}${action}</div>`;
    }).join('');
    const vehicles = ([
      ['bike', 'Bike', '🚲', `Faster than any sprint, with room for one on the back, who can attack while you cannot. Falls apart after ${BIKE_SECONDS / 60} minutes.`],
      ['zeppelin', 'Zeppelin', '🎈', `Your name in the sky. Room for ${ZEPPELIN_SEATS}: the first aboard steers, the others can shoot. Lasts ${ZEPPELIN_SECONDS / 60} minutes, or ${ZEPPELIN_HP} arrows. It will never earn back what it costs.`],
    ] as [VehicleKind, string, string, string][]).map(([id, name, icon, blurb]) => {
      const pic = thumbs.get(id);
      return `<div class="item">${pic ? `<img src="${pic}" alt="">` : `<span class="boot-pic">${icon}</span>`}<div class="name">${name}</div><div class="blurb">${blurb}</div>` +
        `<button data-vehicle="${id}" class="buy" ${me.coins < VEHICLE_PRICE[id] ? 'disabled' : ''}>◉ ${VEHICLE_PRICE[id]}</button></div>`;
    }).join('');
    const builder =
      shack.owner === me.id
        ? `You built this shack: others spent <b>◉ ${shack.sales}</b> here, which earned you <b>◉ ${shackEarned(shack.kind, shack.sales)}</b> so far. What you buy here yourself earns nothing.`
        : shack.owner < 0
          ? 'Nobody built this shack, so nobody earns anything on what you buy. It goes once a player builds one like it.'
        : `Built by <b>${escapeHtml(shack.ownerName)}</b>, who gets ${Math.round(shackShare(shack.kind) * 100)}% of every sale.`;
    const html =
      `<div class="head"><h2 style="color:#${spec.color.toString(16).padStart(6, '0')}">${spec.name}</h2><div class="coins">◉ <b>${me.coins}</b> coins</div></div>` +
      `<p class="small">${builder}</p>` +
      (shack.kind === 'boots'
        ? `<p class="small">Worn, not carried: boots do not take the place of a weapon. Plain shoes have no stamina: you cannot sprint. Boots wear out ${BOOT_LIFE / 60} minutes after you buy them, or when you die; then you are back in plain shoes.</p><div class="items">${boots}</div>`
        : shack.kind === 'vehicles'
        ? `<p class="small">A bike will stand next to you, a zeppelin hang over you with its ladder down: <kbd>X</kbd> gets on and off. Anyone can take either, so be quick, and mind who is around.</p><div class="items">${vehicles}</div>`
        : `<p class="small">You carry one thing at a time: what you buy takes the place of ${carrying ? `your ${carrying}` : 'empty hands'}, and it wears out ${WEAPON_LIFE / 60} minutes after you buy it, or is lost when you die. ` +
          `Then you have only your slingshot.</p><div class="items">${cards}</div>`) +
      '<p class="small">Press <kbd>E</kbd> or <kbd>Esc</kbd> to close the shack.</p>';
    if (!force && html === this.html) return;
    this.html = html;
    this.el.innerHTML = html;
  }
}
