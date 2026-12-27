/** What you carry, at the bottom of the screen: the weapon in hand, the one on your back (1 swaps them) and your trap (2 lays it). */
import { usesText } from './buildings/weaponShop';
import { shackThumbnails } from './render/weapons';
import type { Player, Sim } from './sim/sim';
import { WEAPON_WORN, weaponSpec } from './sim/weapons';

export class InventoryBar {
  private readonly el = document.getElementById('inventory')!;
  private html = '';
  onSwap: () => void = () => {};
  onLayTrap: () => void = () => {};

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
    /** Whether a menu is open that the digits choose from. */
    digitsTaken: () => boolean,
  ) {
    // Before the menus get the key: they may close on it, and then the digits would look free.
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.repeat || e.target instanceof HTMLInputElement || digitsTaken()) return;
        if (e.code === 'Digit1' || e.code === 'Numpad1') this.onSwap();
        if (e.code === 'Digit2' || e.code === 'Numpad2') this.onLayTrap();
      },
      { capture: true },
    );
  }

  update() {
    const html = this.draw();
    if (html !== this.html) this.el.innerHTML = this.html = html;
  }

  private draw(): string {
    const { me } = this;
    if (me.ghost) return '';
    const slot = (key: string, id: string | null, name: string, note: string, warn = false) => {
      const picture = id ? shackThumbnails().get(id) : undefined;
      return (
        `<div class="slot${id ? '' : ' empty'}">${key ? `<kbd>${key}</kbd>` : ''}${picture ? `<img src="${picture}" alt="">` : '<span class="pic"></span>'}` +
        `<div class="name">${name}</div><div class="note${warn ? ' warn' : ''}">${note}</div></div>`
      );
    };
    const weapon = (key: string, id: Player['carried'], uses: number) => {
      const w = weaponSpec(id)!;
      return slot(key, w.id, w.name, uses > 0 ? usesText(w, uses) : '', uses > 0 && uses <= w.uses * WEAPON_WORN);
    };
    const lent = me.item !== me.carried && me.item === 'sword';
    const hand = lent ? slot('', 'sword', 'Sword', 'lent') : me.carried ? weapon('', me.carried, me.carriedUses) : slot('', 'slingshot', 'Slingshot', '');
    const back = me.spare ? weapon('1', me.spare.weapon, me.spare.uses) : slot('1', null, '', 'on your back');
    const laid = this.sim.traps.filter((t) => t.owner === me.id).length;
    const trap = slot('2', me.trap ? 'trap' : null, me.trap ? 'Trap' : '', laid ? `${laid} laid` : me.trap ? '' : 'trap');
    return hand + back + trap;
  }
}
