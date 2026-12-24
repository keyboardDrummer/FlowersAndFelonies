/** What the windows of all shops share: who built it and what it asks, and for its owner the buttons that set the prices. */
import { escapeHtml, pct } from './buildings/format';
import { Shack, shackSpec, TOWN_BOOST } from './sim/shacks';
import {
  goodsCost,
  PRICE_MAX,
  PRICE_STEP,
  priceMin,
} from './sim/shops';

/** "the usual prices", "10% dearer than usual". */
export function priceText(level: number): string {
  const off = Math.round((level - 1) * 100);
  return off === 0 ? 'the usual prices' : `${Math.abs(off)}% ${off > 0 ? 'dearer' : 'cheaper'} than usual`;
}

/** The lines on top of a shop's window, for a player at it. */
export function keeperHtml(s: Shack, me: number): string {
  const what = shackSpec(s.kind).name.toLowerCase();
  if (s.owner < 0) return `<p class="small">Nobody built this ${what}, so nobody earns anything on what you buy. It goes once a player builds one.</p>`;
  if (s.owner !== me) return `<p class="small">Built by <b>${escapeHtml(s.ownerName)}</b>, who sets the prices: <b>${priceText(s.price)}</b>.</p>`;
  // (In a town it earns a bit more.)
  const keeps = (Math.max(0, s.price - goodsCost(s.kind)) / s.price) * (s.village ? TOWN_BOOST : 1);
  const button = (by: number, label: string, off: boolean) => `<button data-price="${s.price + by}" ${off ? 'disabled' : ''}>${label}</button>`;
  return (
    `<p class="small">You built this ${what}: others spent <b>◉ ${s.sales}</b> here, which earned you <b>◉ ${Math.floor(s.earned + 1e-6)}</b> so far. What you buy here yourself earns nothing.</p>` +
    `<div class="pricing"><span>Your prices: <b>${priceText(s.price)}</b></span>` +
    `${button(-PRICE_STEP, '− 5%', s.price <= priceMin(s.kind))}${button(PRICE_STEP, '+ 5%', s.price >= PRICE_MAX)}` +
    `<small>You keep ${pct(keeps)} of every sale; the rest pays for the goods.${s.village ? ` That is ${pct(TOWN_BOOST - 1)} more than elsewhere, thanks to the town square of ${escapeHtml(s.village)}.` : ''} Cheaper draws customers from further away.</small></div>`
  );
}
