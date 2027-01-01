import { escapeHtml, pct } from './buildings/format';
import {
  PLANNED_TOWN_GAP,
  TOWN_BOOST,
  TOWN_COST,
  TOWN_REACH,
} from './sim/shacks';
import { Player, Sim } from './sim/sim';
import { purseHtml } from './purse';
import { cleanTownName, TOWN_NAME_MAX } from './sim/townNames';

/** The window in which you name a town, before you choose where its square will be (from the building menu). */
export class TownPanel {
  private readonly el = document.getElementById('town')!;
  private open = false;
  private shown = '';
  /** Kept while you play, so a second try starts from the first. */
  private name = '';
  /** It has a name, and is ready to be placed. */
  onPlace: (name: string) => void = () => {};
  /** It opens: the other menus should close. */
  onOpen: () => void = () => {};

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
  ) {
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => {
      const what = (e.target as HTMLElement).closest('button')?.dataset.do;
      if (what === 'place') this.place();
      if (what === 'close') this.close();
      if (what === 'other') {
        this.name = this.box.value = this.sim.freeTownName(Math.random());
        this.update();
      }
    });
    this.el.addEventListener('input', () => {
      this.name = cleanTownName(this.box.value);
      this.update();
    });
    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
      if (e.key === 'Enter' && e.target === this.box) this.place();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.open || e.repeat || e.target instanceof HTMLInputElement) return;
      if (['Escape', 'KeyZ', 'KeyJ', 'KeyB', 'KeyT'].includes(e.code)) this.close();
    });
  }

  get isOpen() {
    return this.open;
  }

  private get box() {
    return this.el.querySelector('input')!;
  }

  show() {
    if (this.me.ghost) return;
    this.onOpen();
    this.open = true;
    this.shown = '';
    if (!this.name || this.sim.townNameProblem(this.name)) this.name = this.sim.freeTownName(Math.random());
    if (document.pointerLockElement) document.exitPointerLock();
    this.el.innerHTML =
      '<div class="head"><h2>Your town</h2><div class="purse"></div></div>' +
      `<label>Its name<input type="text" maxlength="${TOWN_NAME_MAX}" value="${escapeHtml(this.name)}"></label>` +
      '<p class="warn"></p>' +
      `<p class="small">It stays as long as the town square stands. Every shop within ${TOWN_REACH} m earns its owner ${pct(TOWN_BOOST - 1)} more, and roads run to it. Town squares keep ${PLANNED_TOWN_GAP} m apart.</p>` +
      `<div class="row"><button data-do="place" class="buy">Choose a place · ◉ ${TOWN_COST}</button><button data-do="other">Another name</button><button data-do="close">Cancel</button></div>`;
    this.el.style.display = 'block';
    this.box.focus();
    this.box.select();
    this.update();
  }

  private close() {
    if (!this.open) return;
    this.open = false;
    (document.activeElement as HTMLElement | null)?.blur();
    this.el.style.display = 'none';
    this.el.innerHTML = '';
  }

  /** Why it cannot be placed now; null when it can. */
  private problem(): string | null {
    const short = TOWN_COST - this.sim.funds(this.me, 'building');
    return this.sim.townNameProblem(this.name) ?? (short > 0 ? `you are ◉ ${short} short` : null);
  }

  private place() {
    if (this.problem()) return;
    const { name } = this;
    this.close();
    this.onPlace(name);
  }

  /** Call every frame. */
  update() {
    if (!this.open) return;
    if (this.me.ghost) return this.close();
    const problem = this.problem();
    const purse = purseHtml(this.sim, this.me, 'building');
    const key = `${purse}/${problem}`;
    if (key === this.shown) return;
    this.shown = key;
    this.el.querySelector('.purse')!.innerHTML = purse;
    const warn = this.el.querySelector<HTMLElement>('.warn')!;
    warn.textContent = problem ? `${problem[0].toUpperCase()}${problem.slice(1)}.` : '';
    this.el.querySelector<HTMLButtonElement>('button[data-do="place"]')!.disabled = !!problem;
  }
}
