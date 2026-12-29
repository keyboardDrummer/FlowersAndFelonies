import { escapeHtml, hex } from './buildings/format';
import { muted } from './chat';
import { HumanInput } from './input';
import { eBusyHere } from './shack';
import { Shack } from './sim/shacks';
import { Player, Sim } from './sim/sim';

/** The town square E is about here, if any: whatever else E does goes first. */
const squareHere = (sim: Sim, me: Player): Shack | undefined => (sim.shackAt(me) || sim.monumentAt(me) || sim.ballAt(me) || sim.waypointBy(me) ? undefined : sim.squareAt(me));

/** What the prompt says at a town square; empty when E does something else. */
export const squarePrompt = (sim: Sim, me: Player) => {
  const s = squareHere(sim, me);
  return s?.town ? `<kbd>E</kbd>: the people of ${escapeHtml(s.town)}` : '';
};

/** A town square: E at one opens this window, with who belongs to the town. Here you join it, or leave it. */
export class TownHall {
  private readonly el = document.getElementById('town-hall')!;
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
      if (b?.dataset.join) this.input.joinTown(Number(b.dataset.join));
      if (b?.dataset.lead) this.input.lead(b.dataset.lead === '1');
      const id = Number(b?.dataset.mute);
      if (b?.dataset.mute && !muted.delete(id)) muted.add(id);
      this.update();
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyE' && (this.open || (squareHere(sim, me) && !eBusyHere(sim, me, false)))) this.setOpen(!this.open);
      else if (['Escape', 'KeyZ', 'KeyJ', 'KeyB', 'KeyT', 'Enter'].includes(e.code)) this.setOpen(false);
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
    const s = squareHere(sim, me);
    if (!s?.town) return this.setOpen(false);
    const folk = sim.townsfolk(s.town).sort((a, b) => Number(b.isHuman) - Number(a.isHuman) || a.name.localeCompare(b.name));
    const inIt = me.village === s.town;
    const captain = sim.captainOf(s.town);
    const row = (p: Player) =>
      `<li><i style="background:${hex(p.color)}"></i>${escapeHtml(p.name)}${p === me ? ' (you)' : ''}${p === captain ? ' <b>captain</b>' : ''}${p.isHuman && p !== me ? ` <button data-mute="${p.id}">${muted.has(p.id) ? 'Hear again' : 'Mute'}</button>` : ''}</li>`;
    const html =
      `<h2>${escapeHtml(s.town)}</h2>` +
      (folk.length ? `<p>${folk.length === 1 ? '1 person belongs' : `${folk.length} people belong`} here:</p><ul>${folk.map(row).join('')}</ul>` : '<p>Nobody belongs here yet.</p>') +
      `<div class="row">${inIt ? '<button data-join="0">Leave the town</button>' : `<button data-join="${s.id}" class="buy">Join ${escapeHtml(s.town)}</button>`}${!inIt ? '' : captain === me ? ' <button data-lead="0">Stop as captain</button>' : sim.canLead(me) ? ' <button data-lead="1" class="buy">Be the captain</button>' : ''}</div>` +
      `<p class="small">${captain === me ? '<kbd>O</kbd> plants a banner where you stand, and calls everyone in town to it. ' : ''}${!inIt && me.village ? `You leave ${escapeHtml(me.village)} then. ` : ''}<kbd>Enter</kbd> talks to everyone in your town, wherever they are. <kbd>E</kbd> or <kbd>Esc</kbd> closes.</p>`;
    if (html !== this.html) this.el.innerHTML = this.html = html;
  }
}
