/**
 * Friends. This browser has a friend code (a UUID, kept for good), and a list of
 * friends' codes with a name you gave them. Share your code with someone and add
 * theirs; then your Sixth sense can tell whether they are in the same game, and
 * where (see Sim.senseFriends).
 *
 * The code itself never goes over the network: a player only shows others a tag
 * made from it (a hash), so seeing someone in a game is not enough to friend
 * them. You need the code they chose to give you.
 */

const CODE_KEY = 'wop-friend-code';
const LIST_KEY = 'wop-friends';
/** More would make the sensing message big for nothing. */
export const MAX_FRIENDS = 100;

export interface Friend {
  code: string;
  /** What you call them (their in-game name can change every game). */
  name: string;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** The friend code in some text (a pasted message, say), or null. */
export function parseFriendCode(text: string): string | null {
  const m = UUID.exec(text);
  return m ? m[0].toLowerCase() : null;
}

/** A tag is 16 hex digits: what the game is sent instead of the code. */
export const isTag = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{16}$/.test(x);

/** The tag others see for a friend code: two 32-bit FNV-1a hashes of it (with different seeds). */
export function friendTag(code: string): string {
  const fnv = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < code.length; i++) {
      h ^= code.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    // Mix the last bits around a little more.
    h = (h ^ (h >>> 15)) >>> 0;
    h = Math.imul(h, 0x2c1b3c6d) >>> 0;
    h = (h ^ (h >>> 12)) >>> 0;
    return h.toString(16).padStart(8, '0');
  };
  return fnv(0x811c9dc5) + fnv(0x9747b28c);
}

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = (Math.random() * 256) | 0;
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

let fallbackCode: string | null = null;

/** This browser's friend code, made the first time it is asked for. */
export function myFriendCode(): string {
  try {
    const kept = parseFriendCode(localStorage.getItem(CODE_KEY) ?? '');
    if (kept) return kept;
    const code = newUuid();
    localStorage.setItem(CODE_KEY, code);
    return code;
  } catch {
    // No storage: a code for this visit only.
    return (fallbackCode ??= newUuid());
  }
}

export const myTag = () => friendTag(myFriendCode());

export function loadFriends(): Friend[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(LIST_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    const out: Friend[] = [];
    for (const f of raw) {
      const code = parseFriendCode(String(f?.code ?? ''));
      if (!code || out.some((o) => o.code === code)) continue;
      out.push({ code, name: String(f?.name ?? '').slice(0, 24) });
    }
    return out.slice(0, MAX_FRIENDS);
  } catch {
    return [];
  }
}

function saveFriends(list: Friend[]) {
  try {
    localStorage.setItem(LIST_KEY, JSON.stringify(list));
  } catch {
    /* storage can be blocked; then the list lasts only this visit */
  }
}

/** Adds a friend (or renames one already on the list). Returns why not, or null when added. */
export function addFriend(text: string, name: string): string | null {
  const code = parseFriendCode(text);
  if (!code) return 'That is not a friend code. A friend code looks like 1b4e28ba-2fa1-41d2-883f-0016d3cca427.';
  if (code === myFriendCode()) return 'That is your own friend code.';
  const list = loadFriends();
  const nick = name.replace(/\s+/g, ' ').trim().slice(0, 24) || `Friend ${list.length + 1}`;
  const known = list.find((f) => f.code === code);
  if (known) known.name = nick;
  else if (list.length >= MAX_FRIENDS) return `You can have up to ${MAX_FRIENDS} friends.`;
  else list.push({ code, name: nick });
  saveFriends(list);
  return null;
}

export function removeFriend(code: string) {
  saveFriends(loadFriends().filter((f) => f.code !== code));
}

/** Your friends by tag, as the game knows them. */
export function friendsByTag(): Map<string, Friend> {
  return new Map(loadFriends().map((f) => [friendTag(f.code), f]));
}
