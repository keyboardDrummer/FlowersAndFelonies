/**
 * The radio. It has a few stations, each with a song of its own that everyone hears. Like clothes, more songs are
 * only for fun: they are bought with coins at the markets, and each joins the station it belongs to, which plays
 * all the songs you have for it in turn (N switches the station).
 * The music itself is generated in audio.ts, from the styles in songs.ts; this is just the catalogue.
 */

export interface Station {
  id: string;
  name: string;
  /** What it plays, shown in the shop. */
  blurb: string;
  color: number;
}

export interface Track {
  id: string;
  /** The radio station it plays on. */
  station: string;
  name: string;
  /** One line about how it sounds, shown in the shop. */
  blurb: string;
  /** 0 is the cheapest; each tier up doubles the price, as with clothes. */
  tier: number;
  /** Everyone has it from the start, and no market sells it. */
  free?: true;
  /** The colour of its record in the shop. */
  color: number;
}

/** In the order in which N goes through them. */
export const STATIONS: Station[] = [
  { id: 'meadow', name: 'Meadow FM', blurb: 'Songs of the hills and the harvest.', color: 0x7cc46a },
  { id: 'harbour', name: 'Harbour Radio', blurb: 'Accordions, fiddles and salt water.', color: 0x2f8fa8 },
  { id: 'arcade', name: 'Arcade 8-Bit', blurb: 'Beeps from an old console.', color: 0xe84a8a },
  { id: 'cafe', name: 'Café Siesta', blurb: 'Warm evenings and slow dances.', color: 0xe8a23a },
  { id: 'night', name: 'Night Owl', blurb: 'For moonlight, and for ghosts.', color: 0x6f7fd8 },
];

/** The song the radio starts with. */
export const FREE_TRACK = 'meadow';

/** By station, and per station the free song first and then from cheap to dear. */
export const TRACKS: Track[] = [
  { id: FREE_TRACK, station: 'meadow', name: 'Meadow song', blurb: 'The gentle pastoral tune of the hills.', tier: 0, free: true, color: 0x7cc46a },
  { id: 'barn-dance', station: 'meadow', name: 'Barn dance', blurb: 'A fiddle that will not sit still.', tier: 0, color: 0xc8553d },
  { id: 'harvest-song', station: 'meadow', name: 'Harvest song', blurb: 'A picked guitar and a flute at sundown.', tier: 2, color: 0xe0b84c },
  { id: 'highland-air', station: 'meadow', name: 'Highland air', blurb: 'A slow fiddle over a droning pipe.', tier: 4, color: 0x5a7d5a },

  { id: 'fishers-tune', station: 'harbour', name: "Fisher's tune", blurb: 'An accordion, rocking with the boats.', tier: 0, free: true, color: 0x7fb8c8 },
  { id: 'rum-polka', station: 'harbour', name: 'Rum polka', blurb: 'Oom-pah until the barrel is empty.', tier: 1, color: 0xa8642a },
  { id: 'sea-shanty', station: 'harbour', name: 'Sea shanty', blurb: 'A rolling accordion jig in six-eight.', tier: 2, color: 0x2f8fa8 },
  { id: 'storm-reel', station: 'harbour', name: 'Storm reel', blurb: 'A dark, driving reel in a rising wind.', tier: 4, color: 0x3a4a6a },

  { id: 'level-one', station: 'arcade', name: 'Level one', blurb: 'A cheerful hop from left to right.', tier: 0, free: true, color: 0x5ac8e8 },
  { id: 'star-map', station: 'arcade', name: 'Star map', blurb: 'Slow arpeggios drifting through space.', tier: 1, color: 0x4a3a9a },
  { id: 'pixel-march', station: 'arcade', name: 'Pixel march', blurb: 'Square-wave chiptune with racing arpeggios.', tier: 3, color: 0xe84a8a },
  { id: 'boss-fight', station: 'arcade', name: 'Boss fight', blurb: 'The last level, at full speed.', tier: 5, color: 0xd42a2a },

  { id: 'corner-table', station: 'cafe', name: 'Corner table', blurb: 'A swinging electric piano, and nowhere to be.', tier: 0, free: true, color: 0xb58a64 },
  { id: 'island-marimba', station: 'cafe', name: 'Island marimba', blurb: 'A sunny calypso on wooden bars.', tier: 1, color: 0x3ac8a0 },
  { id: 'midnight-tango', station: 'cafe', name: 'Midnight tango', blurb: 'Stern chords and a longing accordion.', tier: 3, color: 0x9a1f3f },
  { id: 'lazy-bossa', station: 'cafe', name: 'Lazy bossa', blurb: 'Swinging seventh chords and a breathy flute.', tier: 4, color: 0xe8a23a },

  { id: 'firefly-lullaby', station: 'night', name: 'Firefly lullaby', blurb: 'A sleepy music box in the dark.', tier: 0, free: true, color: 0xd8e06a },
  { id: 'moonlit-waltz', station: 'night', name: 'Moonlit waltz', blurb: 'A minor-key waltz with music-box bells.', tier: 1, color: 0x6f7fd8 },
  { id: 'crypt-shuffle', station: 'night', name: 'Crypt shuffle', blurb: 'Rattling bones, in a good mood.', tier: 3, color: 0xe8e2cc },
  { id: 'ghost-choir', station: 'night', name: 'Ghost choir', blurb: 'Eerie, airy voices for the afterlife.', tier: 5, color: 0xa8e0e8 },
];

const BY_ID = new Map(TRACKS.map((t) => [t.id, t]));
export const track = (id: string): Track | undefined => BY_ID.get(id);
export const station = (id: string): Station => STATIONS.find((s) => s.id === id)!;

/** Whether a song is one that everyone has, and no market sells. */
export const isFree = (id: string) => !!BY_ID.get(id)?.free;

/** Whether a player owns a song: a free one always, the rest once bought. */
export const ownsTrack = (owned: readonly string[], id: string) => isFree(id) || owned.includes(id);

/** The songs a station plays for a player: its free one and those they bought. */
export const stationSongs = (owned: readonly string[], id: string): Track[] =>
  TRACKS.filter((t) => t.station === id && ownsTrack(owned, t.id));

/** The song that a station plays after this one: the next that the player has, or the same if it is the only one. */
export function nextSong(owned: readonly string[], id: string): string {
  const songs = stationSongs(owned, track(id)!.station);
  if (!songs.length) return id;
  return songs[(songs.findIndex((t) => t.id === id) + 1) % songs.length].id;
}
