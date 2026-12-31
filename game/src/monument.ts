import { Player, Sim } from './sim/sim';
import { HumanInput } from './input';
import {
  cleanText,
  DONATIONS,
  FINISHES,
  MONUMENT_MAX,
  MONUMENT_MIN,
  MONUMENT_STEP,
  MONUMENT_TEXT_MAX,
  monumentCost,
  MonumentDesign,
  monumentHp,
  POSES,
} from './sim/monuments';
import { escapeHtml } from './buildings/format';
import { MonumentPhoto } from './render/monuments';
import { eBusyHere } from './shack';
import { purseHtml } from './purse';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/**
 * Monuments, in two windows that are never open together: designing your own (from the building menu), and someone
 * reading one and putting coins in its donation box (E next to it).
 */
export class MonumentPanel {
  private readonly el = document.getElementById('monument')!;
  private mode: 'design' | 'visit' | null = null;
  /** Kept while you play, so a second try starts from the first. */
  private readonly design: MonumentDesign = { size: MONUMENT_MIN, pose: 'proud', finish: 'gold', text: '' };
  private photo: MonumentPhoto | null = null;
  private html = '';
  private notes = '';
  /** The design is ready to be placed. */
  onPlace: (d: MonumentDesign) => void = () => {};
  /** It opens: the other menus should close. */
  onOpen: () => void = () => {};

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
    private readonly input: HumanInput,
  ) {
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.pose) this.design.pose = b.dataset.pose as MonumentDesign['pose'];
      if (b.dataset.finish) this.design.finish = b.dataset.finish as MonumentDesign['finish'];
      if (b.dataset.pose || b.dataset.finish) this.redraw();
      if (b.dataset.give) {
        const s = this.sim.monumentAt(this.me);
        if (s) this.input.donate({ to: s.id, amount: Number(b.dataset.give) });
      }
      if (b.dataset.do === 'place') this.place();
      if (b.dataset.do === 'close') this.close();
    });
    this.el.addEventListener('input', (e) => {
      const i = e.target as HTMLInputElement;
      if (i.type === 'range') this.design.size = Number(i.value);
      else this.design.text = cleanText(i.value);
      this.redraw();
    });
    // Let go of the slider, so the keys steer the game again.
    this.el.addEventListener('change', (e) => (e.target as HTMLInputElement).type === 'range' && (e.target as HTMLInputElement).blur());
    this.el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
      if (e.key === 'Enter' && (e.target as HTMLInputElement).type === 'text') this.place();
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyE' && this.mode !== 'design' && this.here() && !eBusyHere(this.sim, this.me, !!this.mode)) this.mode ? this.close() : this.open('visit');
      else if (this.mode && ['Escape', 'KeyZ', 'KeyJ', 'KeyB', 'KeyT'].includes(e.code)) this.close();
    });
  }

  get isOpen() {
    return this.mode !== null;
  }

  /** The monument E opens here: a shop within reach goes first. */
  private here() {
    return this.sim.shackAt(this.me) ? undefined : this.sim.monumentAt(this.me);
  }

  openDesign() {
    if (!this.me.ghost) this.open('design');
  }

  private open(mode: 'design' | 'visit') {
    this.onOpen();
    this.mode = mode;
    this.html = this.notes = '';
    this.el.className = mode;
    this.el.style.display = 'block';
    if (document.pointerLockElement) document.exitPointerLock();
    if (mode === 'design') this.drawDesign();
    this.update();
  }

  private close() {
    if (!this.mode) return;
    this.mode = null;
    (document.activeElement as HTMLElement | null)?.blur();
    this.el.style.display = 'none';
    this.el.innerHTML = '';
    this.photo?.close();
    this.photo = null;
  }

  private place() {
    if (!this.sim.canPay(this.me, monumentCost(this.design.size), 'monuments')) return;
    const d = { ...this.design };
    this.close();
    this.onPlace(d);
  }

  /** Call every frame. */
  update() {
    if (!this.mode) return;
    if (this.me.ghost || (this.mode === 'visit' && !this.here())) return this.close();
    if (this.mode === 'design') this.drawNotes();
    else this.drawVisit();
  }

  /** The designer is built once: its slider and text box must live on while you use them. */
  private drawDesign() {
    const d = this.design;
    this.el.innerHTML =
      '<div class="head"><h2>Your monument</h2><div class="purse"></div></div>' +
      '<div class="cols"><canvas width="440" height="560"></canvas><div class="choices">' +
      `<label>Size <b class="size"></b><input type="range" min="${MONUMENT_MIN}" max="${MONUMENT_MAX}" step="${MONUMENT_STEP}" value="${d.size}"></label>` +
      `<div class="what">Pose</div><div class="row">${POSES.map((p) => `<button data-pose="${p.id}">${p.name}</button>`).join('')}</div>` +
      `<div class="what">Made of</div><div class="row">${FINISHES.map((f) => `<button data-finish="${f.id}"><span class="dot${f.shine ? ' shiny' : ''}" style="background-color:${hex(f.color)}"></span>${f.name}</button>`).join('')}</div>` +
      `<label>Your text<input type="text" maxlength="${MONUMENT_TEXT_MAX}" placeholder="Under your name, for all to read" value="${escapeHtml(d.text)}"></label>` +
      '<div class="notes"></div>' +
      '<div class="row"><button data-do="place" class="buy"></button><button data-do="close">Cancel</button></div></div></div>' +
      '<p class="small">It wears what you wear now. Others can put coins in its donation box: they are yours at once.</p>';
    this.photo = new MonumentPhoto(this.el.querySelector('canvas')!);
    this.redraw();
  }

  private redraw() {
    const d = this.design;
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('button[data-pose], button[data-finish]')) b.classList.toggle('on', b.dataset.pose === d.pose || b.dataset.finish === d.finish);
    this.drawNotes();
    this.photo?.draw({ ...d, outfit: this.me.outfit }, this.me.name);
  }

  /** What changes with your coins and the size. */
  private drawNotes() {
    const { size } = this.design;
    const cost = monumentCost(size);
    const short = cost - this.sim.funds(this.me, 'monuments');
    const key = `${size}/${this.me.coins}/${short}`;
    if (key === this.notes) return;
    this.notes = key;
    this.el.querySelector('.purse')!.innerHTML = purseHtml(this.sim, this.me, 'monuments');
    this.el.querySelector('.size')!.textContent = `${size} m`;
    this.el.querySelector('.notes')!.innerHTML = `Takes <b>${monumentHp(size)} hits</b> to bring down.${short > 0 ? `<br><span class="warn">You are ◉ ${short} short.</span>` : ''}`;
    const b = this.el.querySelector<HTMLButtonElement>('button[data-do="place"]')!;
    b.innerHTML = `Choose a place · ◉ ${cost}`;
    b.disabled = short > 0;
  }

  private drawVisit() {
    const { sim, me } = this;
    const s = this.here()!;
    const m = s.monument!;
    const own = s.owner === me.id;
    const problem = sim.donateProblem(me, s);
    const html =
      `<div class="head"><h2>${escapeHtml(s.ownerName)}</h2><div class="coins">◉ <b>${me.coins}</b> coins</div></div>` +
      (m.text ? `<blockquote>${escapeHtml(m.text)}</blockquote>` : '') +
      `<p>${own ? 'Your donation box has brought you' : 'Donated so far:'} <b>◉ ${m.donated}</b>.</p>` +
      (own ? '' : problem && me.coins > 0 ? `<p class="warn">You cannot donate: ${escapeHtml(problem)}.</p>` : `<p>Put coins in the donation box, for ${escapeHtml(s.ownerName)}:</p>`) +
      (own ? '' : `<div class="row">${DONATIONS.map((n) => `<button data-give="${n}" class="buy"${sim.donateProblem(me, s, n) ? ' disabled' : ''}>◉ ${n}</button>`).join('')}</div>`) +
      `<p class="small">${m.size} m high · ${s.hp} of ${monumentHp(m.size)} hits left · <kbd>E</kbd> or <kbd>Esc</kbd> closes</p>`;
    if (html !== this.html) this.el.innerHTML = this.html = html;
  }
}
