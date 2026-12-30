/** Small pieces of text that the buildings' menus and the manual share. */
import { Icon, iconSvg, onTile } from '../mapIcons';
/** A number with at most one decimal. */
export const r1 = (n: number) => (Math.round(n * 10) / 10).toString();
export const pct = (f: number) => `${Math.round(f * 100)}%`;
/** The same, with a decimal if it has one. */
export const pct1 = (f: number) => `${r1(f * 100)}%`;
/** Seconds as "4:05". */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Something for sale: its picture (or a stand-in for that), and whether you have it now. */
export const card = (c: { picture?: string; standIn: string; name: string; blurb: string; having?: string; button: string }) =>
  `<div class="item${c.having ? ' worn' : ''}">${c.picture ? `<img src="${c.picture}" alt="">` : c.standIn}<div class="name">${c.name}</div>` +
  `<div class="blurb">${c.blurb}</div>${c.having ? `<div class="blurb">${c.having}</div>` : ''}${c.button}</div>`;
/** The icon that a building has on the map, in a text. */
export const buildingTag = (b: { color: number; sign: Icon; signBare?: boolean }) => iconSvg(b.signBare ? b.sign : onTile(b.sign, b.color), hex(b.color));
export const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;
