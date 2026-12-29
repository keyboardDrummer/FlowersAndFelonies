/**
 * How a saved world knows its players again. The host gives each a random secret for that world, which their browser keeps; the host keeps
 * only a hash of it. It is never in the state that is sent to everyone, unlike the client id and the friend tag: those prove nothing.
 */

const K: number[] = [];
const START: number[] = [];
/** The first 32 bits of the fraction of a root. */
const bits = (x: number) => ((x - Math.floor(x)) * 2 ** 32) | 0;
for (let n = 2; K.length < 64; n++) {
  if ([...Array(n).keys()].some((d) => d > 1 && n % d === 0)) continue;
  if (START.length < 8) START.push(bits(Math.sqrt(n)));
  K.push(bits(Math.cbrt(n)));
}

/** SHA-256 of a text, in hex. (The browser's own only works on https, and only later: not while a friend is being let in.) */
export function sha256(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const data = new DataView(new ArrayBuffer((((bytes.length + 8) >> 6) + 1) * 64));
  bytes.forEach((b, i) => data.setUint8(i, b));
  data.setUint8(bytes.length, 0x80);
  data.setUint32(data.byteLength - 4, bytes.length * 8);
  const turn = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const h = [...START];
  for (let at = 0; at < data.byteLength; at += 64) {
    const w = Array.from({ length: 16 }, (_, i) => data.getInt32(at + i * 4));
    for (let i = 16; i < 64; i++) {
      const [a, b] = [w[i - 15], w[i - 2]];
      w.push((w[i - 16] + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + w[i - 7] + (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10))) | 0);
    }
    let [a, b, c, d, e, f, g, last] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (last + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [a, b, c, d, e, f, g, last] = [(t1 + t2) | 0, a, b, c, (d + t1) | 0, e, f, g];
    }
    [a, b, c, d, e, f, g, last].forEach((x, i) => (h[i] = (h[i] + x) | 0));
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

/** A random text of this many bytes, in hex. */
export const randomHex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const isSecret = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{32}$/.test(x);
export const newSecret = () => randomHex(16);

// ---- the worlds of others, in the browser of a player -----------------------------

/** What a player's browser knows of a saved world that they play in. */
export interface Pass {
  secret: string;
  /** The name of the world. */
  world: string;
  /** What they are called there. */
  name: string;
}

const KEY = 'wop-passes';

function passes(): Record<string, Pass> {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return x && typeof x === 'object' ? (x as Record<string, Pass>) : {};
  } catch {
    return {};
  }
}

/** The pass for the world with this invite code. */
export function passFor(code: string): Pass | undefined {
  const p = Object.hasOwn(passes(), code) ? passes()[code] : undefined;
  return p && isSecret(p.secret) ? { secret: p.secret, world: String(p.world), name: String(p.name) } : undefined;
}

export function keepPass(code: string, pass: Pass) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...passes(), [code]: pass }));
  } catch {
    /* Storage can be blocked: then they are someone new the next time. */
  }
}
