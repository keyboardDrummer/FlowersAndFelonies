/**
 * Decorations: small things anyone can put down to make the place prettier. They are for looking at only. They sell nothing, pay
 * nothing and stop nothing: no building, road, totem or game takes them into account (whatever is built on their spot replaces them), an
 * arrow flies on through them, and between two solid ones there is always room to walk. One hit of anything breaks one.
 *
 * What the kinds are is here; what they do in the game is in rules/decorations.ts, how bots use them in decorator.ts, and how
 * they look in ../render/decorations.ts.
 */
import type { Vec2 } from './math';

export type DecorKind =
  | 'arch'
  | 'bench'
  | 'birdbath'
  | 'flag'
  | 'fountain'
  | 'gnome'
  | 'lantern'
  | 'pinwheel'
  | 'planter'
  | 'scarecrow'
  | 'snowman'
  | 'stone'
  | 'topiary';

export interface DecorSpec {
  id: DecorKind;
  name: string;
  /** "a garden gnome". */
  article: string;
  cost: number;
  /** How far around its middle it is solid; 0: you walk over it, or through it. */
  radius: number;
  height: number;
  /** What gets the colour you choose. */
  dyed: string;
}

/** In the order in which the window shows them: from small to big. */
export const DECORATIONS: readonly DecorSpec[] = [
  { id: 'stone', name: 'Painted stone', article: 'a painted stone', cost: 5, radius: 0, height: 0.15, dyed: 'the paint' },
  { id: 'planter', name: 'Flower box', article: 'a flower box', cost: 10, radius: 0, height: 0.6, dyed: 'the flowers' },
  { id: 'gnome', name: 'Garden gnome', article: 'a garden gnome', cost: 15, radius: 0.22, height: 0.9, dyed: 'the hat' },
  { id: 'pinwheel', name: 'Pinwheel', article: 'a pinwheel', cost: 15, radius: 0.1, height: 1.6, dyed: 'the vanes' },
  { id: 'lantern', name: 'Lantern', article: 'a lantern', cost: 15, radius: 0.15, height: 2, dyed: 'the light' },
  { id: 'flag', name: 'Flag', article: 'a flag', cost: 15, radius: 0.12, height: 3, dyed: 'the cloth' },
  { id: 'bench', name: 'Bench', article: 'a bench', cost: 20, radius: 0.5, height: 0.9, dyed: 'the seat' },
  { id: 'topiary', name: 'Clipped bush', article: 'a clipped bush', cost: 20, radius: 0.4, height: 1.9, dyed: 'the tub' },
  { id: 'snowman', name: 'Snowman', article: 'a snowman', cost: 20, radius: 0.45, height: 1.7, dyed: 'the scarf' },
  { id: 'scarecrow', name: 'Scarecrow', article: 'a scarecrow', cost: 25, radius: 0.2, height: 1.9, dyed: 'the shirt' },
  { id: 'birdbath', name: 'Birdbath', article: 'a birdbath', cost: 25, radius: 0.35, height: 1.1, dyed: 'the rim' },
  { id: 'arch', name: 'Flower arch', article: 'a flower arch', cost: 40, radius: 0, height: 2.8, dyed: 'the flowers' },
  { id: 'fountain', name: 'Fountain', article: 'a fountain', cost: 60, radius: 0.8, height: 1.9, dyed: 'the tiles' },
];

/** The colours they come in. */
export const DECOR_COLORS: readonly { name: string; color: number }[] = [
  { name: 'Red', color: 0xe5383b },
  { name: 'Orange', color: 0xff8c2e },
  { name: 'Yellow', color: 0xffd23f },
  { name: 'Green', color: 0x4caf50 },
  { name: 'Blue', color: 0x3f8fe0 },
  { name: 'Violet', color: 0x9b5de5 },
  { name: 'Pink', color: 0xff7eb6 },
  { name: 'White', color: 0xfaf6ee },
];

const BY_ID = new Map<string, DecorSpec>(DECORATIONS.map((d) => [d.id, d]));
export const decorSpec = (kind: DecorKind): DecorSpec => BY_ID.get(kind)!;

/** One that stands somewhere. It never changes: it stands until it is broken. */
export interface Decoration {
  id: number;
  kind: DecorKind;
  /** Which of DECOR_COLORS. */
  color: number;
  pos: Vec2;
  /** Which way its front faces (a heading, in radians). */
  turn: number;
  /** Who put it down (player id). */
  owner: number;
}

/** An order to put one down: at a spot close to you, turned this way. */
export type DecorOrder = Pick<Decoration, 'kind' | 'color' | 'pos' | 'turn'>;

/** Only what belongs in an order; nothing if it makes no sense. */
export function cleanDecor(x: unknown): DecorOrder | undefined {
  const o = x as Partial<DecorOrder> | undefined;
  if (typeof o?.kind !== 'string' || !BY_ID.has(o.kind) || !Number.isInteger(o.color) || !DECOR_COLORS[o.color!]) return undefined;
  if (!Number.isFinite(o.pos?.x) || !Number.isFinite(o.pos?.z)) return undefined;
  return { kind: o.kind, color: o.color!, pos: { x: o.pos!.x, z: o.pos!.z }, turn: Number.isFinite(o.turn) ? o.turn! : 0 };
}

/** You put one down this far in front of you (bots: at most DECOR_REACH away). */
export const DECOR_DIST = 2.2;
export const DECOR_REACH = 3;
/** The most of one player that can stand at a time, and of everyone together: then the oldest goes, first of those who left the game. */
export const DECOR_MAX = 40;
export const DECOR_TOTAL = 600;
/** Two of them keep at least this far apart (meters); solid ones enough to walk between. */
export const DECOR_GAP = 0.6;
/** What flies lower than this over a low one hits it too, so that a stone from close by does. */
export const DECOR_HIT_HEIGHT = 1.5;
/** How far around its middle something hits one: thin ones are easier to hit than they look, and an arch is wide. */
export const decorWidth = (kind: DecorKind) => (kind === 'arch' ? 1.2 : Math.max(0.4, decorSpec(kind).radius));
