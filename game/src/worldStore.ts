/**
 * Where saved worlds are kept: in this browser, in IndexedDB. (A save is 100 to 400 kB: a few of those would fill localStorage.)
 *
 * Every world has a card, for the list on the start screen, and up to three kinds of saves: `now`; `before`, how it was when it was last
 * opened; and any that could not be opened, which are never overwritten. Everything a write changes is changed in one transaction, so
 * closing the tab halfway leaves the save that was there.
 */
import type { WorldCard } from './save';
import { PREVIEW_PR } from './version';

/** The preview of a pull request has worlds of its own: it might write what the game itself cannot read. */
const DB_NAME = `wop-worlds${PREVIEW_PR === undefined ? '' : `-pr${PREVIEW_PR}`}`;

export interface StoredWorld extends WorldCard {
  savedAt: number;
  /** Characters in the save. */
  size: number;
  /** The visit that has it open, or had it last. Only that one may write it. */
  writer: string;
  /** When the save in `before` was made, if there is one. */
  beforeAt?: number;
}
export type Slot = 'now' | 'before';

/** Another tab opened this world, or deleted it, so this one must not write it any more. */
export class TakenError extends Error {}

let opened: Promise<IDBDatabase> | null = null;
function database(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const ask = indexedDB.open(DB_NAME, 1);
    ask.onupgradeneeded = () => {
      ask.result.createObjectStore('cards', { keyPath: 'id' });
      ask.result.createObjectStore('saves');
    };
    ask.onsuccess = () => {
      // A later version of the game, in another tab, may want to change the database: let it.
      ask.result.onversionchange = () => {
        ask.result.close();
        opened = null;
      };
      resolve(ask.result);
    };
    ask.onerror = () => reject(ask.error);
  });
  // (It can work the next time, for example once the player allows it.)
  opened.catch(() => (opened = null));
  return opened;
}

const answer = <T>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => ((r.onsuccess = () => resolve(r.result)), (r.onerror = () => reject(r.error))));

/** Does something with the cards and saves, all of it or nothing. Resolves once it is really written. */
async function change<T>(mode: IDBTransactionMode, what: (cards: IDBObjectStore, saves: IDBObjectStore) => Promise<T>): Promise<T> {
  const tx = (await database()).transaction(['cards', 'saves'], mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('The browser did not write it.'));
  });
  done.catch(() => {});
  let out: T;
  try {
    out = await what(tx.objectStore('cards'), tx.objectStore('saves'));
  } catch (err) {
    try {
      tx.abort();
    } catch {
      // It ended by itself.
    }
    throw err;
  }
  await done;
  return out;
}

const key = (id: string, slot: string) => `${id}/${slot}`;
const allOf = (id: string) => IDBKeyRange.bound(`${id}/`, `${id}/\uffff`);

const jotKey = (id: string) => `${DB_NAME}/${id}`;

/**
 * The last save of a tab that closes. The browser does not wait for IndexedDB then, but it does for localStorage. There is room for
 * a few worlds there, so it is moved to its place as soon as someone looks (see takeIn).
 */
export function jotDown(card: WorldCard & { savedAt: number }, text: string, writer: string) {
  try {
    localStorage.setItem(jotKey(card.id), `${JSON.stringify({ card, writer })}\n${text}`);
  } catch {
    // No room, or no storage: then the last regular save is what is left.
  }
}

/** Puts what closing tabs jotted down in its place, unless there is something newer. */
async function takeIn() {
  const keys = Object.keys(globalThis.localStorage ?? {}).filter((k) => k.startsWith(`${DB_NAME}/`));
  for (const k of keys) {
    const jot = localStorage.getItem(k);
    if (!jot) continue;
    const cut = jot.indexOf('\n');
    const { card, writer } = JSON.parse(jot.slice(0, cut)) as { card: WorldCard & { savedAt: number }; writer: string };
    const old = (await change('readonly', (cards) => answer(cards.get(card.id)))) as StoredWorld | undefined;
    if (old?.writer === writer && old.savedAt < card.savedAt) await writeWorld(card, jot.slice(cut + 1), writer);
    if (localStorage.getItem(k) === jot) localStorage.removeItem(k);
  }
}

/** The worlds in this browser, last played first. */
export async function storedWorlds(): Promise<StoredWorld[]> {
  await takeIn().catch((err: unknown) => console.warn('The last moments of a world could not be read:', err));
  const all = (await change('readonly', (cards) => answer(cards.getAll()))) as StoredWorld[];
  return all.sort((a, b) => b.savedAt - a.savedAt);
}

export async function readWorld(id: string, slot: Slot): Promise<string | undefined> {
  await takeIn().catch(() => {});
  return change('readonly', (_, saves) => answer(saves.get(key(id, slot)) as IDBRequest<string | undefined>));
}

/** Puts a new world in the list: one just saved for the first time, or out of a file. A world with this id that was there stays, as the one from before. */
export const addWorld = (card: WorldCard & { savedAt: number }, text: string, writer: string) =>
  change('readwrite', async (cards, saves) => {
    const old = (await answer(cards.get(card.id))) as StoredWorld | undefined;
    if (old) saves.put(await answer(saves.get(key(card.id, 'now'))), key(card.id, 'before'));
    saves.put(text, key(card.id, 'now'));
    cards.put({ ...card, size: text.length, writer, ...(old ? { beforeAt: old.savedAt } : {}) } satisfies StoredWorld);
  });

/**
 * This visit goes on with a world: from now on only it may write it. What it was opened from stays as `before`. If that was
 * `before` itself, because `now` could not be opened, `now` is put aside.
 */
export const takeWorld = (id: string, from: Slot, writer: string) =>
  change('readwrite', async (cards, saves) => {
    const card = (await answer(cards.get(id))) as StoredWorld | undefined;
    if (!card) throw new TakenError('This world is not there any more.');
    const now = await answer(saves.get(key(id, 'now')));
    saves.put(now, key(id, from === 'now' ? 'before' : `broken-${card.savedAt}`));
    cards.put({ ...card, writer, ...(from === 'now' ? { beforeAt: card.savedAt } : {}) });
  });

/** Writes a world over its last save. Throws a TakenError, and writes nothing, if another tab has it now. */
export const writeWorld = (card: WorldCard & { savedAt: number }, text: string, writer: string) =>
  change('readwrite', async (cards, saves) => {
    const old = (await answer(cards.get(card.id))) as StoredWorld | undefined;
    if (old?.writer !== writer) throw new TakenError('This world was opened in another tab.');
    saves.put(text, key(card.id, 'now'));
    cards.put({ ...card, size: text.length, writer, ...(old.beforeAt === undefined ? {} : { beforeAt: old.beforeAt }) } satisfies StoredWorld);
  });

export const deleteWorld = (id: string) =>
  change('readwrite', async (cards, saves) => {
    cards.delete(id);
    saves.delete(allOf(id));
  });

/** Keeps other tabs of this browser out of a world, until the returned function is called or this tab closes. Null: one has it open. */
export async function lockWorld(id: string): Promise<(() => void) | null> {
  // (Only pages that came over https have locks. Without them, a second tab takes the world from the first: see TakenError.)
  if (!navigator.locks) return () => {};
  return new Promise((resolve, reject) => {
    navigator.locks
      .request(`${DB_NAME}/${id}`, { ifAvailable: true }, (lock) => {
        if (!lock) return resolve(null);
        return new Promise<void>((free) => resolve(free));
      })
      .catch(reject);
  });
}

/** Asks the browser not to clear what is kept here. Whether it promised. */
export async function keepForGood(): Promise<boolean> {
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}
