/**
 * The icons on the map, and the same ones in its legend and in the manual. Each shows what it stands for: games and totems as a
 * shape of their own, buildings as a sign on a coloured tile. They are drawn in code, so they stay sharp at any size.
 */

/** A part of an icon, as an SVG path from -8 to 8 (y down). Left out, its colour is that of the icon. */
interface Part {
  d: string;
  color?: string;
  /** A line this thick, instead of a filled shape. */
  line?: number;
  /** A detail within the others: it gets no rim. */
  inner?: boolean;
}
export type Icon = readonly Part[];

const DARK = '#2a2118';
const LIGHT = '#ffffff';
const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const around = (n: number, at: (a: number) => string) => Array.from({ length: n }, (_, i) => at((i / n) * Math.PI * 2 - Math.PI / 2)).join('');
const n1 = (x: number) => Math.round(x * 10) / 10;

/** The games, totems and other things to find. */
export const ICONS = {
  // Telekleptomania: a horseshoe magnet that pulls in a coin.
  magnet: [
    { d: 'M-4.6 -2.5V1.2A4.6 4.6 0 0 0 4.6 1.2V-2.5', line: 4 },
    { d: 'M-6.6 -6.2H-2.6V-2.8H-6.6ZM2.6 -6.2H6.6V-2.8H2.6Z', color: LIGHT },
    { d: circle(0, -4.4, 2), color: '#ffd23f', inner: true },
  ],
  flower: [
    { d: around(5, (a) => circle(n1(3.7 * Math.cos(a)), n1(3.7 * Math.sin(a)), 2.9)) },
    { d: circle(0, 0, 2.2), color: '#ffe14d', inner: true },
  ],
  // Golf, and where you start: a ball on a tee. The finish is the flag.
  golf: [
    { d: circle(0, 0, 7.4) },
    { d: 'M-2.6 3H2.6L0.9 4.4V6.6H-0.9V4.4Z', color: DARK, inner: true },
    { d: circle(0, -1.4, 4.7), color: DARK, inner: true },
    { d: circle(0, -1.4, 3.9), color: LIGHT, inner: true },
    { d: circle(-1.5, -2.3, 0.6) + circle(0.9, -3, 0.6) + circle(0, -0.6, 0.6) + circle(2.1, -1, 0.6), color: '#7d8996', inner: true },
  ],
  golfFlag: [
    { d: 'M-3 7V-7', line: 1.5 },
    { d: 'M-3 -7L6.4 -3.8L-3 -0.6Z', color: '#ff5b4f' },
    { d: 'M-6.4 6.6H1.6', line: 1.5 },
  ],
  pigeon: [
    { d: 'M-0.8 3.5V6.8M1.6 3.5V6.8', line: 1.2 },
    { d: 'M-7.6 -2.6L-5.6 -3.8A2.5 2.5 0 0 1 -1.2 -3C0 -1.4 3 -1.4 7.6 -2L4 2C2.4 5 -3 5.2 -4.8 1.6C-5.4 0.4 -5.7 -0.6 -5.6 -1.8Z' },
    { d: circle(-3.7, -3, 0.7), color: DARK, inner: true },
    { d: 'M-1.6 0.4C0 2.6 2.4 2 4.4 -0.2', color: DARK, line: 0.9, inner: true },
  ],
  ball: [
    { d: circle(0, 0, 6) },
    { d: 'M-5.9 -1C-2 -3 2 -3 5.9 -1M0 -2.5C-1.6 0.4 -1.4 3.4 0 6M-2 -5.7C-0.4 -4.8 0 -3.8 0 -2.5', color: DARK, line: 1, inner: true },
  ],
  mushroom: [
    { d: 'M-2 0L-2.6 6.4H2.6L2 0Z', color: '#fff3dc' },
    { d: 'M-7 1C-7 -8.4 7 -8.4 7 1Z' },
    { d: circle(-3.2, -2, 1.3) + circle(1, -4, 1.2) + circle(3.8, -1.2, 1.1), color: LIGHT, inner: true },
  ],
  deer: [
    { d: 'M-2 -1.6C-4.6 -2.6 -5.4 -4.6 -5 -7M-4.6 -3.8L-7 -5M2 -1.6C4.6 -2.6 5.4 -4.6 5 -7M4.6 -3.8L7 -5', line: 1.3 },
    { d: 'M-6 -0.8L-2.6 -1.8H2.6L6 -0.8L3.4 1.2L1.8 6.2H-1.8L-3.4 1.2Z' },
    { d: circle(-1.8, 1, 0.7) + circle(1.8, 1, 0.7) + 'M-1.3 4.8H1.3L0 6.2Z', color: DARK, inner: true },
  ],
  cow: [
    { d: 'M-3.4 -3.4C-6.4 -3.6 -6.8 -5.6 -6 -7.2M3.4 -3.4C6.4 -3.6 6.8 -5.6 6 -7.2', line: 1.5 },
    { d: 'M-4 -3.6H4L6.6 -1.6L3.8 -0.4L3.2 6.4H-3.2L-3.8 -0.4L-6.6 -1.6Z' },
    { d: circle(-1.9, 0, 0.8) + circle(1.9, 0, 0.8) + circle(-1.3, 4.4, 0.7) + circle(1.3, 4.4, 0.7), color: DARK, inner: true },
  ],
  // A long snout that points down, and ears straight up.
  wolf: [
    { d: 'M-5.6 -7L-1.8 -4.4H1.8L5.6 -7L5.2 -0.4L1.9 2.8L1.1 6.8H-1.1L-1.9 2.8L-5.2 -0.4Z' },
    { d: 'M-3.9 -1.8L-1.2 -0.3L-3.3 0.5ZM3.9 -1.8L1.2 -0.3L3.3 0.5Z', color: '#ffd23f', inner: true },
    { d: circle(0, 5.7, 1), color: DARK, inner: true },
  ],
  // Broad, with its horns out to the sides, and a ring in its nose.
  bull: [
    { d: 'M-3 -3C-6.2 -2.6 -7 -4.6 -6.6 -7.2M3 -3C6.2 -2.6 7 -4.6 6.6 -7.2', line: 1.9 },
    { d: 'M-4.4 -4.4H4.4L5.2 -0.4L3.2 2.4L2.8 5.4H-2.8L-3.2 2.4L-5.2 -0.4Z' },
    { d: 'M-3.6 -1.8L-1 -0.4L-3 0.6ZM3.6 -1.8L1 -0.4L3 0.6Z', color: '#ff5a36', inner: true },
    { d: circle(0, 5, 1.5), color: '#ffd23f', line: 0.9, inner: true },
  ],
  meat: [
    { d: 'M1.6 1.6L5 5', line: 2.2 },
    { d: circle(4.4, 6, 1.4) + circle(6, 4.4, 1.4), color: LIGHT },
    { d: 'M-5.8 -0.6C-6.6 -4.6 -3.6 -7 -0.4 -6.2C3.4 -5.2 4.6 -0.8 2.6 1.6C0.4 4.2 -5 3.4 -5.8 -0.6Z' },
    { d: circle(-1.6, -2, 1.5), color: '#f6d9c9', inner: true },
  ],
  devil: [
    { d: 'M-5.6 -7.2C-5.6 -5 -5 -3.8 -3.4 -3.3C-1.4 -4.5 1.4 -4.5 3.4 -3.3C5 -3.8 5.6 -5 5.6 -7.2C7.6 -4.6 7.4 -2.2 5.4 -0.8C6.2 3.4 3.4 6.8 0 6.8C-3.4 6.8 -6.2 3.4 -5.4 -0.8C-7.4 -2.2 -7.6 -4.6 -5.6 -7.2Z' },
    { d: 'M-3.8 -0.8L-0.9 0.8L-3.2 1.8ZM3.8 -0.8L0.9 0.8L3.2 1.8ZM-2.4 3.8C-1 5 1 5 2.4 3.8Z', color: DARK, inner: true },
  ],
  angel: [
    { d: 'M-1.2 1.4C-3 -3.4 -5.6 -3.6 -7.6 -3.2C-7.4 1 -5.4 4 -1.4 4.4ZM1.2 1.4C3 -3.4 5.6 -3.6 7.6 -3.2C7.4 1 5.4 4 1.4 4.4Z', color: LIGHT },
    { d: 'M0 -0.6L3 6.8H-3Z' + circle(0, -2, 2.1) },
    { d: 'M-2.6 -6.2A2.6 1.1 0 1 0 2.6 -6.2A2.6 1.1 0 1 0 -2.6 -6.2Z', line: 1.1 },
  ],
  // A thief's mask.
  thief: [
    { d: 'M-7.6 -3.4C-4.6 -4.8 -2 -4.2 0 -2.8C2 -4.2 4.6 -4.8 7.6 -3.4C7.8 1.2 5.8 4.2 3.2 4.2C1.6 4.2 0.8 2.2 0 2.2C-0.8 2.2 -1.6 4.2 -3.2 4.2C-5.8 4.2 -7.8 1.2 -7.6 -3.4Z' },
    { d: 'M-5.4 -0.6C-4.2 -1.9 -2.6 -1.6 -1.7 -0.2C-2.8 1.2 -4.6 1 -5.4 -0.6ZM5.4 -0.6C4.2 -1.9 2.6 -1.6 1.7 -0.2C2.8 1.2 4.6 1 5.4 -0.6Z', color: DARK, inner: true },
  ],
  revive: [
    { d: 'M0 6.6C-9.6 0 -7.4 -5.8 -3.6 -5.8C-1.6 -5.8 -0.5 -4.6 0 -3.4C0.5 -4.6 1.6 -5.8 3.6 -5.8C7.4 -5.8 9.6 0 0 6.6Z' },
    { d: 'M0 -2.4V3M-2.7 0.3H2.7', color: DARK, line: 1.7, inner: true },
  ],
  survival: [
    { d: 'M-7 -4.6L-3.4 -0.6L0 -6.6L3.4 -0.6L7 -4.6L5.6 5.4H-5.6Z' },
    { d: 'M-4.6 3H4.6', color: DARK, line: 1.4, inner: true },
  ],
  law: [
    { d: `M${Array.from({ length: 10 }, (_, i) => [i % 2 ? 3.1 : 7.4, (i * Math.PI) / 5 - Math.PI / 2]).map(([r, a]) => `${n1(r * Math.cos(a))} ${n1(r * Math.sin(a) + 0.5)}`).join('L')}Z` },
    { d: circle(0, 0.5, 1.5), color: LIGHT, inner: true },
  ],
  // Challenging the gods: a fist raised at a thunderbolt.
  challenge: [
    { d: 'M2.6 -7.6L-5.4 1H-1L-2.8 7.6L5.4 -1.6H1Z' },
    { d: 'M-7 -5.6V-1.6M-9 -3.6H-5M7 2V6M5 4H9', line: 1.5 },
  ],
  judge: [
    { d: 'M-0.6 -0.4L6 6.2', line: 2.4 },
    { d: 'M-6.8 -1.8L-1.8 -6.8L2.6 -2.4L-2.4 2.6Z' },
    { d: 'M-5.2 -0.2L-0.2 -5.2', color: DARK, line: 0.9, inner: true },
    { d: 'M-7 6.4H0', line: 2 },
  ],
  crate: [
    { d: 'M-6 -5H6V5.6H-6Z' },
    { d: 'M-6 -1.6H6M-6 2.2H6M-5 4.8L5 -4.2', color: DARK, line: 1, inner: true },
  ],
  storm: [
    { d: 'M-4.4 1.6A3.2 3.2 0 0 1 -4.2 -4.4A4.6 4.6 0 0 1 4 -4.8A3.3 3.3 0 0 1 4.6 1.6Z', color: '#e6ebf2' },
    { d: 'M0.8 0L-2.6 4.2H-0.4L-1.4 7.8L2.8 3H0.6L2 0Z', color: '#ffe14d' },
  ],
  contract: [
    { d: 'M-4.6 -6H3.4A1.8 1.8 0 0 1 5.2 -4.2V6.2H-2.8A1.8 1.8 0 0 1 -4.6 4.4Z' },
    { d: 'M-2 -2.8H2.6M-2 0H2.6M-2 2.8H1', color: DARK, line: 1.1, inner: true },
  ],
} satisfies Record<string, Icon>;
export type IconId = keyof typeof ICONS;

/** Their usual colours. */
export const ICON_COLORS: Record<IconId, string> = {
  magnet: '#ff3b3f', flower: '#ff5fa2', pigeon: '#ff9f40', golf: '#9be34b', golfFlag: '#e8edf3', ball: '#b388ff', mushroom: '#e8262c', deer: '#a8672f', cow: '#f2ece0', wolf: '#8f97a8', bull: '#8a4a34', meat: '#d9503f', crate: '#d9a05b', storm: '#e6ebf2', contract: '#ffe9b0',
  devil: '#ff3b30', angel: '#ffd54a', thief: '#2fd6a0', revive: '#5ff0ff', survival: '#ff8a1f', judge: '#e6ecff', law: '#4d8dff', challenge: '#c77dff',
};
/** One of these in a text. */
export const iconTag = (id: IconId) => iconSvg(ICONS[id], ICON_COLORS[id]);

/** What stands on the tile of a building: in one colour, that shows on the tile. */
export const SIGNS = {
  shirt: [{ d: 'M-2.2 -5L-6 -2.8L-4.6 0.2L-3.2 -0.6V5.2H3.2V-0.6L4.6 0.2L6 -2.8L2.2 -5C1.4 -3.6 -1.4 -3.6 -2.2 -5Z' }],
  sword: [{ d: 'M5.8 -5.8L5 -2.4L-1.2 3.8L-3.8 1.2L2.4 -5Z' }, { d: 'M-4.6 -0.4L0.4 4.6M-2.8 2.8L-5.2 5.2', line: 1.6 }],
  bow: [{ d: 'M-2.4 -5.8C5.6 -5 5.6 5 -2.4 5.8', line: 1.7 }, { d: 'M-2.4 -5.8V5.8', line: 0.7 }, { d: 'M-5.6 0H4', line: 1.2 }, { d: 'M6.4 0L3 -2.1V2.1Z' }],
  boot: [{ d: 'M-3.6 -5.6H1.4V-0.4C2.2 0.8 5.8 0.8 5.8 3.2V5H-3.6Z' }],
  bike: [{ d: circle(-3.5, 2, 2.6) + circle(3.5, 2, 2.6), line: 1.2 }, { d: 'M-3.5 2L-1.6 -2H2.2L0 2H-3.5M0 2L-2 -3.4M3.5 2L1.8 -3.6H3.6M-3.2 -3.6H-1', line: 1 }],
  map: [{ d: 'M-6.4 -3.6L-2.5 -5.2V3.8L-6.4 5.4ZM-1.8 -5.2L1.8 -3.6V5.4L-1.8 3.8ZM2.5 -3.6L6.4 -5.2V3.8L2.5 5.4Z' }],
  binoculars: [
    { d: 'M-4.9 -5H-1.6L-0.9 -1V1H0.9V-1L1.6 -5H4.9L6.6 2.4V5.2H1V2.6H-1V5.2H-6.6V2.4Z' },
  ],
  ankh: [{ d: circle(0, -3, 2.6), line: 1.7 }, { d: 'M0 -0.4V6.2M-3.8 1.6H3.8', line: 1.7 }],
  hut: [{ d: 'M0 -5.8L6.6 0.4H4.6V5.6H1.4V1.6H-1.4V5.6H-4.6V0.4H-6.6Z' }],
  barn: [{ d: 'M0 -6.2L4.6 -4L6.2 0V6H2.6V0.8H-2.6V6H-6.2V0L-4.6 -4Z' }],
  signpost: [{ d: 'M0 -6V6.2', line: 1.6 }, { d: 'M-4 -5.2H3L5.4 -3.4L3 -1.6H-4Z' }],
  // Not on the map: the decorations in the building menu.
  wall: [{ d: 'M-6 -3.6H-3.4V-1.6H-1.3V-3.6H1.3V-1.6H3.4V-3.6H6V5.6H1.9V2.6A1.9 1.9 0 0 0 -1.9 2.6V5.6H-6Z' }],
  plant: [{ d: 'M-3.6 1.6H3.6L2.6 6.2H-2.6Z' }, { d: 'M0 1.6V-1', line: 1.2 }, { d: around(5, (a) => circle(n1(2.1 * Math.cos(a)), n1(2.1 * Math.sin(a) - 3), 1.6)) }],
  portal: [{ d: circle(0, 0, 5.2), line: 1.5 }, { d: 'M0 -2.8A2.8 2.8 0 1 1 -2.8 0', line: 1.3 }, { d: circle(0, 0, 1) }],
  // (The clock is a hole: its circle goes round the other way.)
  tower: [{ d: `M0 -6.6L4 -3.4H-4ZM-3.1 -2.8H3.1V6H-3.1Z${circle(0, 0.2, 2.1)}` }, { d: 'M0 -1V0.2H1', line: 0.8 }],
  statue: [{ d: `${circle(0, -4, 1.9)}M-2 -1.6H2V3H-2ZM-4.4 3.8H4.4V6H-4.4Z` }],
} satisfies Record<string, Icon>;

const TILE = 'M-4.6 -7H4.6A2.4 2.4 0 0 1 7 -4.6V4.6A2.4 2.4 0 0 1 4.6 7H-4.6A2.4 2.4 0 0 1 -7 4.6V-4.6A2.4 2.4 0 0 1 -4.6 -7Z';
const tiles = new Map<Icon, Map<number, Icon>>();
/** A building's icon: its sign, dark or light, whichever shows best on its colour. (Kept: the map asks for it every frame.) */
export function onTile(sign: Icon, color: number): Icon {
  let made = tiles.get(sign);
  if (!made) tiles.set(sign, (made = new Map()));
  let icon = made.get(color);
  if (!icon) made.set(color, (icon = tile(sign, color)));
  return icon;
}
function tile(sign: Icon, color: number): Icon {
  const bright = 0.3 * (color >> 16) + 0.59 * ((color >> 8) & 255) + 0.11 * (color & 255);
  return [{ d: TILE }, ...sign.map((p) => ({ ...p, color: bright > 135 ? DARK : LIGHT, inner: true }))];
}

/** Made when first drawn, and kept: the browser has to read each path only once. */
const paths = new Map<string, Path2D>();
const pathOf = (d: string) => {
  let p = paths.get(d);
  if (!p) paths.set(d, (p = new Path2D(d)));
  return p;
};

/** Draws an icon with its middle at x, z, `k` pixels to a unit, with a rim around it that sets it off from the ground. */
export function drawIcon(ctx: CanvasRenderingContext2D, icon: Icon, x: number, z: number, k: number, color: string, rim = '#000', rimWidth = 1) {
  ctx.save();
  ctx.translate(x, z);
  ctx.scale(k, k);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = rim;
  for (const p of icon) {
    if (p.inner) continue;
    ctx.lineWidth = (p.line ?? 0) + 2 * rimWidth;
    ctx.stroke(pathOf(p.d));
  }
  for (const p of icon) {
    ctx.fillStyle = ctx.strokeStyle = p.color ?? color;
    ctx.lineWidth = p.line ?? 0;
    if (p.line) ctx.stroke(pathOf(p.d));
    else ctx.fill(pathOf(p.d));
  }
  ctx.restore();
}

/** The same icon in a text: for the legend and the manual. */
export function iconSvg(icon: Icon, color: string): string {
  const line = (d: string, stroke: string, width: number) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
  const rims = icon.filter((p) => !p.inner).map((p) => line(p.d, '#000', (p.line ?? 0) + 2));
  const parts = icon.map((p) => (p.line ? line(p.d, p.color ?? color, p.line) : `<path d="${p.d}" fill="${p.color ?? color}"/>`));
  return `<svg class="map-icon" viewBox="-9 -9 18 18" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${rims.join('')}${parts.join('')}</svg>`;
}
