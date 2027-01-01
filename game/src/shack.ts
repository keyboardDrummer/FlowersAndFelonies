import { Player, Sim, VehicleKind } from './sim/sim';
import { HumanInput } from './input';
import { Weapon } from './sim/weapons';
import type { Boot } from './sim/boots';
import { shackSpec } from './sim/shacks';
import { priceAt } from './sim/shops';
import { keeperHtml } from './shopkeeping';
import { purseHtml } from './purse';
import { shackThumbnails } from './render/weapons';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Whether E means something else for this player here than opening a shack or market (open: one is open now). */
export function eBusyHere(sim: Sim, me: Player, open: boolean) {
  const gate = sim.gateAt(me);
  if (me.crate !== null || (!open && sim.takeableCrate(me))) return true;
  return !!sim.usableTotem(me) || (!open && !!sim.challengeTotemFor(me)) || (!!gate && !!sim.gateOf(gate)) || !!sim.servable(me) || !!me.steal || sim.canSteal(me) || (!open && !!sim.grabbable(me));
}

/** The shack a player stands at, if this window is for what it sells (the market has the ShopPanel). */
const weaponShackAt = (sim: Sim, p: Player) => {
  const s = sim.shackAt(p);
  return s && shackSpec(s.kind).stock ? s : undefined;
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
      if (b.dataset.price) this.input.setPrice(Number(b.dataset.price));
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
    const stock = spec.stock?.(me, this.sim.time, shackThumbnails(), (list) => priceAt(list, shack.price), (cost) => this.sim.canPay(me, cost, 'gear'));
    if (!stock) return;
    const html =
      `<div class="head"><h2 style="color:#${spec.color.toString(16).padStart(6, '0')}">${spec.name}</h2>${purseHtml(this.sim, me, 'gear')}</div>` +
      keeperHtml(shack, me.id, this.sim.hovelsFor(shack.village), this.sim.duesFor(shack)) +
      `<p class="small">${stock.note}</p><div class="items">${stock.cards}</div>` +
      '<p class="small">Press <kbd>E</kbd> or <kbd>Esc</kbd> to close the shack.</p>';
    if (!force && html === this.html) return;
    this.html = html;
    this.el.innerHTML = html;
  }
}
