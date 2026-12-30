/**
 * Gets an object ready for quick use: it keeps the values it has.
 *
 * JavaScript engines remember for each field of a kind of object what it held so far: whole numbers, fractions, always null... and
 * compile code that counts on it. The first time a field gets something else, all compiled code that touches any object of that
 * kind is thrown away and compiled again. Players and bots have a lot of fields that start as null or 0 and change at some moment
 * during the game, so without this about a fifth of all CPU goes to compiling. Here every field gets a fraction or an object once, up front.
 */
export function settle<T extends object>(o: T): T {
  if (Object.isFrozen(o)) return o;
  const fields = o as Record<string, unknown>;
  for (const k of Object.keys(o)) {
    if (!Object.getOwnPropertyDescriptor(o, k)!.writable) continue;
    const value = fields[k];
    if (typeof value === 'number') fields[k] = 0.5;
    else {
      fields[k] = 1;
      fields[k] = {};
    }
    fields[k] = value;
  }
  return o;
}

/** Finds things in a list by their id. It remembers where in the list each was: mostly it still is there, so it need not look through all of it. */
export class ById<T extends { id: number }> {
  private readonly seats = new Map<number, number>();

  in(list: readonly T[], id: number): T | undefined {
    const seat = this.seats.get(id);
    if (seat !== undefined && seat < list.length && list[seat].id === id) return list[seat];
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) {
      if (seat !== undefined) this.seats.delete(id);
      return undefined;
    }
    this.seats.set(id, i);
    return list[i];
  }
}
