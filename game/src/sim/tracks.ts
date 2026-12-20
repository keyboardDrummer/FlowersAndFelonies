/**
 * Background music for sale. Like clothes, songs are only for fun: they are bought
 * with coins at the markets and then play on your radio (N switches the station).
 * The music itself is generated in audio.ts; this is just the catalogue.
 */

export interface Track {
  id: string;
  name: string;
  /** One line about how it sounds, shown in the shop. */
  blurb: string;
  /** 0 is the cheapest; each tier up doubles the price, as with clothes. */
  tier: number;
  /** The colour of its record in the shop. */
  color: number;
}

/** Everyone owns this one: the radio's first station. */
export const FREE_TRACK = 'meadow';

export const TRACKS: Track[] = [
  { id: FREE_TRACK, name: 'Meadow song', blurb: 'The gentle pastoral tune of the hills.', tier: 0, color: 0x7cc46a },
  { id: 'moonlit-waltz', name: 'Moonlit waltz', blurb: 'A minor-key waltz with music-box bells.', tier: 1, color: 0x6f7fd8 },
  { id: 'sea-shanty', name: 'Sea shanty', blurb: 'A rolling accordion jig in six-eight.', tier: 2, color: 0x2f8fa8 },
  { id: 'pixel-march', name: 'Pixel march', blurb: 'Square-wave chiptune with racing arpeggios.', tier: 3, color: 0xe84a8a },
  { id: 'lazy-bossa', name: 'Lazy bossa', blurb: 'Swinging seventh chords and a breathy flute.', tier: 4, color: 0xe8a23a },
  { id: 'ghost-choir', name: 'Ghost choir', blurb: 'Eerie, airy voices for the afterlife.', tier: 5, color: 0xa8e0e8 },
];

const BY_ID = new Map(TRACKS.map((t) => [t.id, t]));
export const track = (id: string): Track | undefined => BY_ID.get(id);

/** Whether a player owns a song: the free one always, the rest once bought. */
export const ownsTrack = (owned: readonly string[], id: string) => id === FREE_TRACK || owned.includes(id);

/** The songs on a player's radio, in shop order. */
export const radioStations = (owned: readonly string[]): Track[] => TRACKS.filter((t) => ownsTrack(owned, t.id));
