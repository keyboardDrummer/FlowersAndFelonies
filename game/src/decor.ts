import { Player, Sim } from './sim/sim';
import {
  DECOR_COLORS,
  DECOR_MAX,
  DECORATIONS,
  DecorKind,
} from './sim/decorations';
import { hex } from './buildings/format';
import { purseHtml } from './purse';
import { decorPictures } from './render/decorations';

/** The window in which you choose a decoration and its colour (from the building menu). Then you put them down, one after the other. */
export class DecorPanel {
  private readonly el = document.getElementById('decor')!;
  private open = false;
  private html = '';
  /** Kept while you play. */
  color = 6;
  /** One is chosen, to be put down. */
  onChoose: (kind: DecorKind, color: number) => void = () => {};
  /** It opens: the other menus should close. */
  onOpen: () => void = () => {};

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
  ) {
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.color) {
        this.color = Number(b.dataset.color);
        this.update();
      }
      if (b.dataset.decor) {
        this.close();
        this.onChoose(b.dataset.decor as DecorKind, this.color);
      }
    });
    window.addEventListener('keydown', (e) => {
      if (!this.open || e.repeat || e.target instanceof HTMLInputElement) return;
      if (['Escape', 'KeyX', 'KeyZ', 'KeyJ', 'KeyB', 'KeyT'].includes(e.code)) this.close();
      const n = Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]);
      if (DECOR_COLORS[n - 1]) this.color = n - 1;
    });
  }

  get isOpen() {
    return this.open;
  }

  show() {
    if (this.me.ghost) return;
    this.onOpen();
    this.open = true;
    if (document.pointerLockElement) document.exitPointerLock();
    this.el.style.display = 'block';
    this.update();
  }

  private close() {
    this.open = false;
    this.el.style.display = 'none';
  }

  /** Call every frame. */
  update() {
    if (!this.open) return;
    if (this.me.ghost) return this.close();
    const { me, sim, color } = this;
    const pictures = decorPictures(color);
    const html =
      `<div class="head"><h2>Decorations</h2>${purseHtml(sim, me, 'monuments')}</div>` +
      `<div class="colors">${DECOR_COLORS.map((c, i) => `<button data-color="${i}" title="${c.name}"${i === color ? ' class="on"' : ''} style="background:${hex(c.color)}"></button>`).join('')}</div>` +
      `<div class="grid">${DECORATIONS.map((d) => {
        const picture = pictures.get(`${d.id}${color}`);
        return `<button data-decor="${d.id}"${!sim.canPay(me, d.cost, 'monuments') ? ' disabled' : ''}>${picture ? `<img src="${picture}" alt="">` : ''}<span>${d.name}</span><span class="price">◉ ${d.cost}</span></button>`;
      }).join('')}</div>` +
      `<p class="small">Just for looks: they sell nothing, pay nothing and are in nobody's way for long. One hit of anything breaks one, yours too. ` +
      `You have ${sim.decorCount(me)} of at most ${DECOR_MAX} standing. <kbd>1</kbd>–<kbd>${DECOR_COLORS.length}</kbd> choose the colour, <kbd>Esc</kbd> closes.</p>`;
    if (html !== this.html) this.el.innerHTML = this.html = html;
  }
}
