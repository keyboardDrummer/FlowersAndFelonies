import type { Mood } from './audio';

/**
 * How each song in sim/tracks.ts sounds: a style that audio.ts plays, with a chord loop, a scale for the
 * melodies, instruments and drum patterns.
 */

/** How the melody is played. */
export type Lead = 'pluck' | 'bell' | 'chip' | 'flute' | 'accordion' | 'voice' | 'fiddle' | 'keys' | 'marimba';
/** How the chords are played: held pads, quick console arpeggios, a picked guitar, or short stabs. */
type Chords = 'pad' | 'arp' | 'picked' | 'stab';

interface Drums {
  kick: number[];
  snare: number[];
  /** 0: none, 1: every step, 2: every step and between. */
  hats: 0 | 1 | 2;
}

/** Everything that makes one song sound like itself. */
export interface Style {
  /** 8th-note steps per bar: 8 for 4/4, 6 for 3/4 or 6/8. */
  steps: number;
  /** Steps per beat, for the tempo: 2 in 4/4 and 3/4, 3 in 6/8. */
  perBeat: number;
  tempo: Record<Mood, number>;
  /** Chords as MIDI notes, with the bass root. */
  progression: { root: number; pad: number[] }[];
  /** The melody's notes, low to high. */
  scale: number[];
  lead: Lead;
  chords: Chords;
  /** For stabs: the steps that get one. */
  chordSteps?: number[];
  bassSteps: number[];
  bassWave: OscillatorType;
  /** How long a bass note lasts, in beats. */
  bassLen: number;
  /** The chance a melody step is a rest, calm and otherwise. */
  rest: [number, number];
  /** Delay of every other step, as a share of a step: a lilt. */
  swing: number;
  drums: Record<Mood, Drums>;
  /** In calm, the kick plays only on every this many bars. */
  calmKickEvery?: number;
}

const C = { root: 48, pad: [60, 64, 67] };
const G = { root: 43, pad: [59, 62, 67] };
const Am = { root: 45, pad: [60, 64, 69] };
const F = { root: 41, pad: [60, 65, 69] };

/** Every song by its id in sim/tracks.ts. */
export const STYLES: Record<string, Style> = {
  // The original: C, G, Am, F with a pad, bass and a plucked melody.
  meadow: {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 84, hunt: 112, urgent: 126 },
    progression: [C, G, Am, F],
    scale: [72, 74, 76, 79, 81, 84, 86, 88],
    lead: 'pluck',
    chords: 'pad',
    bassSteps: [0, 4],
    bassWave: 'sine',
    bassLen: 1.6,
    rest: [0.45, 0.25],
    swing: 0,
    calmKickEvery: 2,
    drums: {
      calm: { kick: [0], snare: [], hats: 0 },
      hunt: { kick: [0, 4], snare: [2, 6], hats: 1 },
      urgent: { kick: [0, 4, 6], snare: [2, 6], hats: 2 },
    },
  },
  // Oom-pah-pah in A minor, with a music box on top.
  'moonlit-waltz': {
    steps: 6,
    perBeat: 2,
    tempo: { calm: 100, hunt: 132, urgent: 150 },
    progression: [
      { root: 45, pad: [60, 64, 69] }, // Am
      { root: 50, pad: [62, 65, 69] }, // Dm
      { root: 40, pad: [59, 64, 68] }, // E
      { root: 45, pad: [60, 64, 69] }, // Am
      { root: 41, pad: [60, 65, 69] }, // F
      { root: 50, pad: [62, 65, 69] }, // Dm
      { root: 40, pad: [59, 62, 68] }, // E7
      { root: 45, pad: [60, 64, 69] }, // Am
    ],
    scale: [69, 71, 72, 74, 76, 77, 80, 81, 83, 84],
    lead: 'bell',
    chords: 'stab',
    chordSteps: [2, 4],
    bassSteps: [0],
    bassWave: 'triangle',
    bassLen: 1.4,
    rest: [0.4, 0.2],
    swing: 0,
    drums: {
      calm: { kick: [], snare: [], hats: 0 },
      hunt: { kick: [0], snare: [2, 4], hats: 0 },
      urgent: { kick: [0, 3], snare: [2, 4], hats: 1 },
    },
  },
  // A jig in D minor, six-eight, with an accordion.
  'sea-shanty': {
    steps: 6,
    perBeat: 3,
    tempo: { calm: 76, hunt: 96, urgent: 108 },
    progression: [
      { root: 50, pad: [62, 65, 69] }, // Dm
      { root: 48, pad: [60, 64, 67] }, // C
      { root: 50, pad: [62, 65, 69] }, // Dm
      { root: 45, pad: [61, 64, 69] }, // A
    ],
    scale: [62, 64, 65, 67, 69, 72, 74, 76, 77],
    lead: 'accordion',
    chords: 'stab',
    chordSteps: [1, 2, 4, 5],
    bassSteps: [0, 3],
    bassWave: 'triangle',
    bassLen: 1,
    rest: [0.3, 0.15],
    swing: 0,
    drums: {
      calm: { kick: [0], snare: [], hats: 0 },
      hunt: { kick: [0, 3], snare: [3], hats: 1 },
      urgent: { kick: [0, 2, 3, 5], snare: [3], hats: 2 },
    },
  },
  // Chiptune: square waves, fast arpeggios and a busy beat.
  'pixel-march': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 108, hunt: 132, urgent: 150 },
    progression: [C, Am, F, G],
    scale: [72, 74, 76, 79, 81, 84, 86, 88, 91],
    lead: 'chip',
    chords: 'arp',
    bassSteps: [0, 2, 4, 6],
    bassWave: 'square',
    bassLen: 0.8,
    rest: [0.3, 0.15],
    swing: 0,
    drums: {
      calm: { kick: [0, 4], snare: [], hats: 0 },
      hunt: { kick: [0, 3, 4], snare: [2, 6], hats: 1 },
      urgent: { kick: [0, 3, 4, 7], snare: [2, 6], hats: 2 },
    },
  },
  // Seventh chords, a swinging bass and a soft flute.
  'lazy-bossa': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 92, hunt: 116, urgent: 128 },
    progression: [
      { root: 48, pad: [59, 64, 67] }, // Cmaj7
      { root: 45, pad: [60, 64, 67] }, // Am7
      { root: 50, pad: [60, 65, 69] }, // Dm7
      { root: 43, pad: [59, 65, 67] }, // G7
    ],
    scale: [71, 72, 74, 76, 79, 81, 83, 84, 86],
    lead: 'flute',
    chords: 'stab',
    chordSteps: [0, 3, 6],
    bassSteps: [0, 3, 4, 7],
    bassWave: 'sine',
    bassLen: 0.8,
    rest: [0.5, 0.3],
    swing: 0.3,
    drums: {
      calm: { kick: [0, 3], snare: [], hats: 1 },
      hunt: { kick: [0, 3, 4, 7], snare: [2, 5], hats: 1 },
      urgent: { kick: [0, 3, 4, 7], snare: [2, 5, 6], hats: 2 },
    },
  },
  // Slow and airy in E minor: long pads and a wordless, wavering voice.
  'ghost-choir': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 66, hunt: 92, urgent: 108 },
    progression: [
      { root: 40, pad: [59, 64, 67] }, // Em
      { root: 36, pad: [60, 64, 67] }, // C
      { root: 45, pad: [60, 64, 69] }, // Am
      { root: 47, pad: [59, 63, 66] }, // B
    ],
    scale: [64, 66, 67, 71, 72, 74, 76, 79],
    lead: 'voice',
    chords: 'pad',
    bassSteps: [0],
    bassWave: 'sine',
    bassLen: 3.5,
    rest: [0.6, 0.4],
    swing: 0,
    drums: {
      calm: { kick: [], snare: [], hats: 0 },
      hunt: { kick: [0, 4], snare: [6], hats: 0 },
      urgent: { kick: [0, 4, 6], snare: [2, 6], hats: 1 },
    },
  },
  // A G major reel for a fiddle over off-beat strums.
  'barn-dance': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 100, hunt: 126, urgent: 140 },
    progression: [
      { root: 43, pad: [59, 62, 67] }, // G
      { root: 48, pad: [60, 64, 67] }, // C
      { root: 43, pad: [59, 62, 67] }, // G
      { root: 50, pad: [57, 62, 66] }, // D
    ],
    scale: [67, 69, 71, 74, 76, 79, 81, 83],
    lead: 'fiddle',
    chords: 'stab',
    chordSteps: [1, 3, 5, 7],
    bassSteps: [0, 4],
    bassWave: 'triangle',
    bassLen: 0.8,
    rest: [0.3, 0.15],
    swing: 0.12,
    drums: {
      calm: { kick: [0, 4], snare: [], hats: 0 },
      hunt: { kick: [0, 4], snare: [2, 6], hats: 1 },
      urgent: { kick: [0, 2, 4, 6], snare: [2, 6], hats: 2 },
    },
  },
  // A picked guitar in D major with a flute above it.
  'harvest-song': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 76, hunt: 104, urgent: 118 },
    progression: [
      { root: 50, pad: [57, 62, 66] }, // D
      { root: 47, pad: [59, 62, 66] }, // Bm
      { root: 43, pad: [59, 62, 67] }, // G
      { root: 45, pad: [57, 61, 64] }, // A
    ],
    scale: [66, 69, 71, 74, 76, 78, 81],
    lead: 'flute',
    chords: 'picked',
    bassSteps: [0, 4],
    bassWave: 'sine',
    bassLen: 1.6,
    rest: [0.55, 0.35],
    swing: 0,
    drums: {
      calm: { kick: [], snare: [], hats: 0 },
      hunt: { kick: [0, 4], snare: [6], hats: 1 },
      urgent: { kick: [0, 3, 4], snare: [2, 6], hats: 2 },
    },
  },
  // Six-eight in A mixolydian: a fiddle over a drone that never leaves A.
  'highland-air': {
    steps: 6,
    perBeat: 3,
    tempo: { calm: 54, hunt: 78, urgent: 92 },
    progression: [
      { root: 45, pad: [57, 64, 69] }, // A, open
      { root: 45, pad: [57, 61, 64] }, // A
      { root: 43, pad: [57, 62, 67] }, // G over the drone
      { root: 45, pad: [57, 64, 69] }, // A, open
    ],
    scale: [69, 71, 73, 74, 76, 78, 79, 81],
    lead: 'fiddle',
    chords: 'pad',
    bassSteps: [0],
    bassWave: 'triangle',
    bassLen: 1.8,
    rest: [0.4, 0.25],
    swing: 0,
    drums: {
      calm: { kick: [], snare: [], hats: 0 },
      hunt: { kick: [0, 3], snare: [2, 5], hats: 0 },
      urgent: { kick: [0, 3], snare: [2, 4, 5], hats: 1 },
    },
  },
  // Harbour Radio's own: an accordion rocking in three.
  'fishers-tune': {
    steps: 6,
    perBeat: 2,
    tempo: { calm: 104, hunt: 134, urgent: 152 },
    progression: [
      { root: 43, pad: [59, 62, 67] }, // G
      { root: 50, pad: [57, 62, 66] }, // D
      { root: 40, pad: [59, 64, 67] }, // Em
      { root: 48, pad: [60, 64, 67] }, // C
    ],
    scale: [67, 69, 71, 74, 76, 78, 79],
    lead: 'accordion',
    chords: 'stab',
    chordSteps: [2, 4],
    bassSteps: [0],
    bassWave: 'triangle',
    bassLen: 1.4,
    rest: [0.45, 0.25],
    swing: 0,
    drums: {
      calm: { kick: [0], snare: [], hats: 0 },
      hunt: { kick: [0], snare: [2, 4], hats: 0 },
      urgent: { kick: [0, 3], snare: [2, 4], hats: 1 },
    },
  },
  // Oom-pah, oom-pah in F.
  'rum-polka': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 112, hunt: 138, urgent: 154 },
    progression: [
      { root: 41, pad: [60, 65, 69] }, // F
      { root: 48, pad: [58, 64, 67] }, // C7
      { root: 48, pad: [60, 64, 70] }, // C7
      { root: 41, pad: [60, 65, 69] }, // F
    ],
    scale: [65, 67, 69, 70, 72, 74, 76, 77],
    lead: 'accordion',
    chords: 'stab',
    chordSteps: [1, 3, 5, 7],
    bassSteps: [0, 2, 4, 6],
    bassWave: 'triangle',
    bassLen: 0.45,
    rest: [0.3, 0.15],
    swing: 0,
    drums: {
      calm: { kick: [0, 4], snare: [], hats: 0 },
      hunt: { kick: [0, 2, 4, 6], snare: [1, 5], hats: 0 },
      urgent: { kick: [0, 2, 4, 6], snare: [1, 3, 5, 7], hats: 1 },
    },
  },
  // A dark, driving reel in E minor.
  'storm-reel': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 108, hunt: 136, urgent: 152 },
    progression: [
      { root: 40, pad: [59, 64, 67] }, // Em
      { root: 40, pad: [59, 64, 67] }, // Em
      { root: 38, pad: [57, 62, 66] }, // D
      { root: 47, pad: [59, 62, 66] }, // Bm
    ],
    scale: [64, 67, 69, 71, 74, 76, 79, 81],
    lead: 'fiddle',
    chords: 'picked',
    bassSteps: [0, 3, 6],
    bassWave: 'triangle',
    bassLen: 0.7,
    rest: [0.25, 0.1],
    swing: 0,
    drums: {
      calm: { kick: [0, 3, 6], snare: [], hats: 0 },
      hunt: { kick: [0, 3, 6], snare: [4], hats: 1 },
      urgent: { kick: [0, 2, 3, 6], snare: [4, 7], hats: 2 },
    },
  },
  // The arcade station's own: a cheerful two-chord hop.
  'level-one': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 96, hunt: 122, urgent: 138 },
    progression: [F, G, C, C],
    scale: [67, 69, 72, 74, 76, 79, 81, 84],
    lead: 'chip',
    chords: 'stab',
    chordSteps: [2, 6],
    bassSteps: [0, 3, 4],
    bassWave: 'square',
    bassLen: 0.5,
    rest: [0.45, 0.25],
    swing: 0.15,
    drums: {
      calm: { kick: [0, 4], snare: [], hats: 0 },
      hunt: { kick: [0, 4], snare: [2, 6], hats: 1 },
      urgent: { kick: [0, 3, 4], snare: [2, 6], hats: 2 },
    },
  },
  // Slow arpeggios drifting through space, with bells for the stars.
  'star-map': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 70, hunt: 100, urgent: 116 },
    progression: [
      { root: 41, pad: [57, 60, 64] }, // Fmaj7
      { root: 43, pad: [59, 62, 67] }, // G
      { root: 40, pad: [59, 64, 67] }, // Em
      { root: 45, pad: [60, 64, 69] }, // Am
    ],
    scale: [76, 79, 81, 83, 84, 88, 91],
    lead: 'bell',
    chords: 'arp',
    bassSteps: [0],
    bassWave: 'triangle',
    bassLen: 3,
    rest: [0.6, 0.4],
    swing: 0,
    drums: {
      calm: { kick: [], snare: [], hats: 0 },
      hunt: { kick: [0, 4], snare: [6], hats: 1 },
      urgent: { kick: [0, 3, 4], snare: [2, 6], hats: 2 },
    },
  },
  // The last level: D minor at full speed.
  'boss-fight': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 124, hunt: 148, urgent: 166 },
    progression: [
      { root: 38, pad: [62, 65, 69] }, // Dm
      { root: 46, pad: [62, 65, 70] }, // Bb
      { root: 43, pad: [62, 67, 70] }, // Gm
      { root: 45, pad: [61, 64, 69] }, // A
    ],
    scale: [69, 70, 74, 76, 77, 81, 82, 86],
    lead: 'chip',
    chords: 'arp',
    bassSteps: [0, 1, 2, 3, 4, 5, 6, 7],
    bassWave: 'square',
    bassLen: 0.35,
    rest: [0.35, 0.15],
    swing: 0,
    drums: {
      calm: { kick: [0, 4], snare: [], hats: 1 },
      hunt: { kick: [0, 3, 4, 6], snare: [2, 6], hats: 1 },
      urgent: { kick: [0, 2, 4, 6], snare: [2, 5, 6], hats: 2 },
    },
  },
  // The café's own: a swinging electric piano over ii-V-I-vi.
  'corner-table': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 88, hunt: 114, urgent: 128 },
    progression: [
      { root: 50, pad: [60, 65, 69] }, // Dm7
      { root: 43, pad: [59, 65, 67] }, // G7
      { root: 48, pad: [59, 64, 67] }, // Cmaj7
      { root: 45, pad: [60, 64, 67] }, // Am7
    ],
    scale: [67, 69, 72, 74, 76, 79, 81, 84],
    lead: 'keys',
    chords: 'stab',
    chordSteps: [1, 4],
    bassSteps: [0, 2, 4, 6],
    bassWave: 'sine',
    bassLen: 0.9,
    rest: [0.5, 0.3],
    swing: 0.33,
    drums: {
      calm: { kick: [], snare: [], hats: 1 },
      hunt: { kick: [0, 4], snare: [2, 6], hats: 1 },
      urgent: { kick: [0, 3, 4], snare: [2, 6], hats: 2 },
    },
  },
  // A sunny calypso on wooden bars.
  'island-marimba': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 100, hunt: 124, urgent: 138 },
    progression: [C, F, G, C],
    scale: [67, 69, 72, 74, 76, 77, 79, 81, 84],
    lead: 'marimba',
    chords: 'stab',
    chordSteps: [2, 5, 6],
    bassSteps: [0, 3, 6],
    bassWave: 'sine',
    bassLen: 0.7,
    rest: [0.25, 0.12],
    swing: 0,
    drums: {
      calm: { kick: [0, 3], snare: [], hats: 1 },
      hunt: { kick: [0, 3, 6], snare: [4], hats: 1 },
      urgent: { kick: [0, 3, 6], snare: [2, 4, 7], hats: 2 },
    },
  },
  // A tango in A minor: stern chords and a longing accordion.
  'midnight-tango': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 104, hunt: 126, urgent: 140 },
    progression: [
      { root: 45, pad: [60, 64, 69] }, // Am
      { root: 50, pad: [62, 65, 69] }, // Dm
      { root: 40, pad: [59, 62, 68] }, // E7
      { root: 45, pad: [60, 64, 69] }, // Am
    ],
    scale: [64, 68, 69, 71, 72, 74, 76, 77],
    lead: 'accordion',
    chords: 'stab',
    chordSteps: [0, 2, 4, 6, 7],
    bassSteps: [0, 3, 4, 6],
    bassWave: 'triangle',
    bassLen: 0.5,
    rest: [0.5, 0.3],
    swing: 0,
    drums: {
      calm: { kick: [0], snare: [], hats: 0 },
      hunt: { kick: [0, 3, 4], snare: [7], hats: 0 },
      urgent: { kick: [0, 3, 4, 6], snare: [2, 7], hats: 1 },
    },
  },
  // The night station's own: a sleepy music box in F, in three.
  'firefly-lullaby': {
    steps: 6,
    perBeat: 2,
    tempo: { calm: 76, hunt: 108, urgent: 126 },
    progression: [
      { root: 41, pad: [57, 60, 65] }, // F
      { root: 50, pad: [57, 62, 65] }, // Dm
      { root: 46, pad: [58, 62, 65] }, // Bb
      { root: 48, pad: [60, 64, 67] }, // C
    ],
    scale: [72, 74, 77, 79, 81, 84, 86],
    lead: 'bell',
    chords: 'pad',
    bassSteps: [0],
    bassWave: 'sine',
    bassLen: 2.4,
    rest: [0.5, 0.3],
    swing: 0,
    drums: {
      calm: { kick: [], snare: [], hats: 0 },
      hunt: { kick: [0], snare: [4], hats: 0 },
      urgent: { kick: [0, 3], snare: [2, 4], hats: 1 },
    },
  },
  // Bones for a marimba, shuffling along in D minor.
  'crypt-shuffle': {
    steps: 8,
    perBeat: 2,
    tempo: { calm: 92, hunt: 118, urgent: 134 },
    progression: [
      { root: 38, pad: [57, 62, 65] }, // Dm
      { root: 43, pad: [58, 62, 67] }, // Gm
      { root: 38, pad: [57, 62, 65] }, // Dm
      { root: 45, pad: [57, 61, 64] }, // A
    ],
    scale: [62, 64, 65, 69, 70, 73, 74, 77],
    lead: 'marimba',
    chords: 'stab',
    chordSteps: [2, 6],
    bassSteps: [0, 2, 4, 6],
    bassWave: 'triangle',
    bassLen: 0.6,
    rest: [0.35, 0.2],
    swing: 0.33,
    drums: {
      calm: { kick: [0], snare: [], hats: 1 },
      hunt: { kick: [0, 4], snare: [2, 6], hats: 1 },
      urgent: { kick: [0, 3, 4], snare: [2, 6], hats: 2 },
    },
  },
};
