/** Keeps a private game saved while it is played (what a save is: save.ts; where it goes: worldStore.ts). */
import type { Members } from './net';
import {
  cardOf,
  openSave,
  OpenWorld,
  parseSave,
  saveOf,
  saveText,
  WorldCard,
} from './save';
import { newSecret, randomHex, sha256 } from './secrets';
import type { AIDirector } from './sim/ai';
import type { Player, Sim } from './sim/sim';
import {
  addWorld,
  jotDown,
  keepForGood,
  lockWorld,
  readWorld,
  Slot,
  TakenError,
  takeWorld,
  writeWorld,
} from './worldStore';

/** A world saves itself this often (ms). Making a save takes a few milliseconds. */
export const SAVE_EVERY = 15000;

export const OPEN_ELSEWHERE = 'This world is open in another tab.';

/** What is saved: a game that this browser runs. */
export interface OwnGame {
  sim: Sim;
  ai: AIDirector;
  me: Player;
}

export class WorldKeeper implements Members {
  /** Only this visit writes the world. */
  private readonly writer = randomHex(12);
  private timer: ReturnType<typeof setInterval> | undefined;
  private over = false;
  /** The time in the game when it was last saved: nothing happens while it is paused. */
  private savedTime = -1;
  /** When it was last saved (ms since 1970). */
  savedAt = 0;
  /** Why it could not be saved, if it could not. */
  problem = '';

  private constructor(
    private readonly game: OwnGame,
    readonly card: WorldCard,
    private readonly unlock: () => void,
  ) {}

  /** Makes a world of a game that is being played, and saves it for the first time. */
  static async begin(game: OwnGame, code: string, name: string): Promise<WorldKeeper> {
    const card: WorldCard = { id: randomHex(12), code, name, zone: game.sim.world.zone.id as WorldCard['zone'], createdAt: Date.now(), members: [] };
    const k = new WorldKeeper(game, card, (await lockWorld(card.id)) ?? (() => {}));
    const [text, savedAt] = k.write();
    try {
      await addWorld({ ...card, savedAt }, text, k.writer);
    } catch (err) {
      k.unlock();
      throw err;
    }
    void keepForGood();
    k.start(savedAt);
    return k;
  }

  /** Opens a saved world to play on: from its last save, or from the one before that. Throws, and changes nothing, if it cannot be opened. */
  static async open(id: string, from: Slot = 'now'): Promise<{ keeper: WorldKeeper; world: OpenWorld }> {
    const unlock = await lockWorld(id);
    if (!unlock) throw new TakenError(OPEN_ELSEWHERE);
    try {
      const save = parseSave((await readWorld(id, from)) ?? '');
      const world = openSave(save);
      const keeper = new WorldKeeper(world, cardOf(save), unlock);
      await takeWorld(id, from, keeper.writer);
      void keepForGood();
      keeper.start(save.savedAt);
      return { keeper, world };
    } catch (err) {
      unlock();
      throw err;
    }
  }

  private start(savedAt: number) {
    this.savedAt = savedAt;
    this.timer = setInterval(() => void this.save(), SAVE_EVERY);
  }

  get world() {
    return this.card.name;
  }

  /** The player whose secret this is. */
  whoHas(secret: string): number | undefined {
    const key = sha256(secret);
    return this.card.members.find((m) => m.key === key)?.id;
  }

  /** Makes someone a member: the secret by which they are known from now on. */
  welcome({ id, name }: { id: number; name: string }): string {
    const secret = newSecret();
    const m = this.card.members.find((x) => x.id === id);
    if (m) m.key = sha256(secret);
    else this.card.members.push({ id, name, at: Date.now(), key: sha256(secret) });
    // Soon: their browser has it already.
    this.savedTime = -1;
    setTimeout(() => void this.save(), 0);
    return secret;
  }

  /** The game as it is now, as text. */
  private write(): [text: string, savedAt: number] {
    const { sim, ai, me } = this.game;
    const at = Date.now();
    for (const p of sim.players) {
      if (!p.isHuman) continue;
      const m = this.card.members.find((x) => x.id === p.id);
      if (m) Object.assign(m, { name: p.name, at });
      else this.card.members.push({ id: p.id, name: p.name, at });
    }
    this.savedTime = sim.time;
    const save = saveOf(this.card, sim, ai, me);
    return [saveText(save), save.savedAt];
  }

  /** Saves the world, if anything happened since the last time. */
  async save() {
    if (this.over || this.game.sim.time === this.savedTime) return;
    try {
      const [text, savedAt] = this.write();
      await writeWorld({ ...this.card, savedAt }, text, this.writer);
      this.savedAt = savedAt;
      this.problem = '';
    } catch (err) {
      this.savedTime = -1;
      if (err instanceof TakenError) {
        this.stop();
        this.problem = `${err.message} This one does not save it any more.`;
      } else this.problem = (err as Error).name === 'QuotaExceededError' ? 'There is no room left in this browser to save it.' : `It could not be saved: ${(err as Error).message}`;
    }
  }

  /** The tab closes: there is no time to wait for a save, so this one is done when it returns. */
  saveNow() {
    if (this.over) return;
    const [text, savedAt] = this.write();
    jotDown({ ...this.card, savedAt }, text, this.writer);
  }

  /** Stops saving, and lets other tabs open the world. */
  stop() {
    this.over = true;
    clearInterval(this.timer);
    this.unlock();
  }
}
