/** What villages are called. Each keeps its name as long as a shop of it stands. */
export const VILLAGE_NAMES = [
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

/** A name nobody uses yet: which one depends on the shop's number and the map. */
export function newVillageName(id: number, seed: number, taken: ReadonlySet<string | undefined>): string {
  const free = VILLAGE_NAMES.filter((n) => !taken.has(n));
  const from = free.length ? free : VILLAGE_NAMES;
  const hash = Math.imul(id + 1, 2654435761) ^ Math.imul(seed + 7, 1597334677);
  return from[((hash >>> 8) ^ (hash >>> 20)) % from.length];
}
