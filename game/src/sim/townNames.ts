/** What towns are called: whoever builds a town square names it, and these are for bots, and to suggest one to a player. */
import { cleanText } from './monuments';

export const TOWN_NAMES = [
  'Bogglesworth',
  'Bumblewick',
  'Buttonhole',
  'Cheeky Magpie',
  'Crooked Tulip',
  'Crumpet Cross',
  'Fibbing-on-Stream',
  'Fluffington',
  'Giggleford',
  'Honeydew Hollow',
  'Little Pilfering',
  'Lower Mischief',
  'Marigold Mayhem',
  'Mumbleby',
  'Nether Nicking',
  'Nettle-by-Night',
  'Noodleton',
  'Petty Larkspur',
  'Pickle-under-Bush',
  'Puddlewink',
  'Rosy Rascal',
  'Shifty Daisy',
  'Sneakerton',
  'Snugglethorpe',
  'Sticky Petals',
  'Tiddlywick',
  'Upper Swindle',
  'Wigglebottom',
  'Wobbly Thistle',
  'Wonky Willow',
] as const;

/** The most characters in the name of a town. */
export const TOWN_NAME_MAX = 24;

/** The name as it will be: one short line of plain text. Empty: no name. */
export const cleanTownName = (x: unknown): string => cleanText(x, TOWN_NAME_MAX);
/** Whether two names are the same, whatever the capitals. */
export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** A name no town has yet. `pick`: from 0 to 1, which of those. */
export function suggestTownName(taken: readonly string[], pick: number): string {
  for (let names: readonly string[] = TOWN_NAMES; ; names = names.map((n) => `New ${n}`)) {
    const free = names.filter((n) => !taken.some((t) => sameName(t, n)));
    if (free.length) return free[Math.min(free.length - 1, Math.floor(pick * free.length))];
  }
}
