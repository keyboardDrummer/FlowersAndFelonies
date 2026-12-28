/**
 * Generated music and sound effects with the Web Audio API: no audio files.
 *
 * Each song (see sim/tracks.ts) is a style: a chord loop, a scale for melodies built
 * from short motifs, instruments and drum patterns. The free one is a gentle
 * pastoral loop (C, G, Am, F) with a pad, bass and a plucked melody. Every song has
 * three moods:
 * - calm: you are not in a game
 * - hunt: you are among flowers or in a running game, so it speeds up and drums come in
 * - urgent: the last 15 seconds of your game, with hi-hats on top
 */
export type Mood = 'calm' | 'hunt' | 'urgent';
export type Sfx =
  | 'bell'
  | 'bikeCrash'
  | 'horn'
  | 'puncture'
  | 'zeppelinCrash'
  | 'pick'
  | 'trample'
  | 'end'
  | 'sense'
  | 'seek'
  | 'found'
  | 'quest'
  | 'questFar'
  | 'swing'
  | 'spear'
  | 'axe'
  | 'shoot'
  | 'longbow'
  | 'crossbow'
  | 'drawLong'
  | 'crank'
  | 'raise'
  | 'kill'
  | 'cut'
  | 'pierce'
  | 'block'
  | 'clang'
  | 'thock'
  | 'stick'
  | 'disarm'
  | 'arm'
  | 'steal'
  | 'rustle'
  | 'hammer'
  | 'crack'
  | 'crash'
  | 'wreckPaid'
  | 'revive'
  | 'draw'
  | 'celebrate'
  | 'gasp'
  | 'bounce'
  | 'catch'
  | 'drop'
  | 'sling'
  | 'pigeonHit'
  | 'thud'
  | 'bonk'
  | 'bones'
  | 'flap'
  | 'loot'
  | 'glint'
  | 'golfBounce'
  | 'golfClack'
  | 'golfDrive'
  | 'golfIn'
  | 'golfStart'
  | 'golfTap'
  | 'splash'
  | 'thunder'
  | 'thunderFar'
  | 'crackle';

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/** How the melody is played. */
type Lead = 'pluck' | 'bell' | 'chip' | 'flute' | 'accordion' | 'voice';
/** How the chords are played: held pads, quick arpeggios, or short stabs. */
type Chords = 'pad' | 'arp' | 'stab';

interface Drums {
  kick: number[];
  snare: number[];
  /** 0: none, 1: every step, 2: every step and between. */
  hats: 0 | 1 | 2;
}

/** Everything that makes one song sound like itself. */
interface Style {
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

const STYLES: Record<string, Style> = {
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
};

export class Music {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noise!: AudioBuffer;
  private timer: number | null = null;
  private nextStepTime = 0;
  private step = 0; // 8th-note steps
  private motif: (number | null)[] = [];
  private motifBar = -1;
  mood: Mood = 'calm';
  private _muted = false;
  private _volume = 0.7;
  private _track = 'meadow';
  private style: Style = STYLES.meadow;

  constructor() {
    try {
      this._muted = localStorage.getItem('flowerhunt.muted') === '1';
      const v = localStorage.getItem('flowerhunt.volume');
      if (v !== null) this._volume = Math.min(1, Math.max(0, Number(v)));
      const t = localStorage.getItem('flowerhunt.track');
      if (t && STYLES[t]) this.setTrack(t, false);
    } catch {
      /* storage may be unavailable */
    }
  }

  get muted() {
    return this._muted;
  }
  get volume() {
    return this._volume;
  }
  /** The song on the radio, by id (see sim/tracks.ts). */
  get track() {
    return this._track;
  }

  /** Changes the song; it starts from the top at once. Remembered for next time. */
  setTrack(id: string, remember = true) {
    const style = STYLES[id];
    if (!style || id === this._track) return;
    this._track = id;
    this.style = style;
    this.step = 0;
    this.motifBar = -1;
    if (this.ctx) this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.05);
    if (!remember) return;
    try {
      localStorage.setItem('flowerhunt.track', id);
    } catch {
      /* ignore */
    }
  }

  /** Must be called from a user gesture (a click or key press). */
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.55;
    this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.8;
    this.sfxBus.connect(this.master);
    this.applyVolume();

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.nextStepTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    void this.ctx?.close();
    this.ctx = null;
  }

  setMuted(m: boolean) {
    this._muted = m;
    this.applyVolume();
    try {
      localStorage.setItem('flowerhunt.muted', m ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  setVolume(v: number) {
    this._volume = Math.min(1, Math.max(0, v));
    this.applyVolume();
    try {
      localStorage.setItem('flowerhunt.volume', String(this._volume));
    } catch {
      /* ignore */
    }
  }

  private applyVolume() {
    if (!this.ctx) return;
    const target = this._muted ? 0 : this._volume;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  // ---- music scheduling ----------------------------------------------------

  /** Seconds per beat in the current song and mood. */
  private get beat() {
    return 60 / this.style.tempo[this.mood];
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    while (this.nextStepTime < ctx.currentTime + 0.12) {
      const stepLen = this.beat / this.style.perBeat;
      const lilt = this.step % 2 === 1 ? this.style.swing * stepLen : 0;
      this.playStep(this.step, this.nextStepTime + lilt);
      this.nextStepTime += stepLen;
      this.step++;
    }
  }

  private playStep(step: number, t: number) {
    const s = this.style;
    const bar = Math.floor(step / s.steps);
    const inBar = step % s.steps;
    const chord = s.progression[bar % s.progression.length];
    const beat = this.beat;
    const stepLen = beat / s.perBeat;
    const barLen = stepLen * s.steps;

    if (inBar === 0) {
      // A new motif every two bars; the second bar repeats it shifted to the chord.
      if (bar % 2 === 0 && bar !== this.motifBar) {
        this.motifBar = bar;
        this.motif = this.makeMotif();
      }
    }

    // Chords.
    if (s.chords === 'pad' && inBar === 0) {
      for (const n of chord.pad) this.pad(midi(n), t, barLen);
    } else if (s.chords === 'stab' && s.chordSteps!.includes(inBar)) {
      for (const n of chord.pad) this.stab(midi(n), t, stepLen * 0.9);
    } else if (s.chords === 'arp') {
      // Up and down the chord in 16ths.
      const notes = [...chord.pad, chord.pad[0] + 12];
      for (let k = 0; k < 2; k++) {
        const i = (inBar * 2 + k) % 6;
        const n = notes[i < 4 ? i : 6 - i];
        this.chip(midi(n), t + k * stepLen / 2, stepLen * 0.4, 0.025);
      }
    }

    // Bass, with a pickup to the fifth at the end of the bar when things get going.
    if (s.bassSteps.includes(inBar)) {
      const fifth = s.bassSteps.length > 2 && s.bassSteps.indexOf(inBar) % 2 === 1;
      this.bass(midi(chord.root + (fifth ? 7 : 0)), t, beat * s.bassLen, s.bassWave);
    }
    if (this.mood !== 'calm' && inBar === s.steps - 1 && !s.bassSteps.includes(inBar)) {
      this.bass(midi(chord.root + 7), t, beat * 0.4, s.bassWave);
    }

    // Melody.
    const note = this.motif[inBar];
    if (note !== null && note !== undefined) {
      const shift = bar % 2 === 1 ? (bar % 4 === 1 ? -1 : 1) : 0;
      const idx = Math.max(0, Math.min(s.scale.length - 1, note + shift));
      this.lead(s.lead, midi(s.scale[idx]), t, beat * 0.9);
    }

    // Drums.
    const d = s.drums[this.mood];
    if (d.kick.includes(inBar)) {
      const every = this.mood === 'calm' ? (s.calmKickEvery ?? 1) : 1;
      if (bar % every === 0) this.kick(t, this.mood === 'calm' ? 0.35 : 0.6);
    }
    if (d.snare.includes(inBar)) this.snare(t);
    if (d.hats === 2) {
      this.hat(t, 0.5);
      this.hat(t + stepLen / 2, 0.3);
    } else if (d.hats === 1) {
      this.hat(t, inBar % 2 === 0 ? 0.25 : 0.4);
    }
  }

  private makeMotif(): (number | null)[] {
    const s = this.style;
    const restChance = this.mood === 'calm' ? s.rest[0] : s.rest[1];
    const out: (number | null)[] = [];
    let pos = Math.floor(Math.random() * Math.min(4, s.scale.length - 1)) + 1;
    for (let i = 0; i < s.steps; i++) {
      if (i > 0 && Math.random() < restChance) {
        out.push(null);
        continue;
      }
      pos = Math.max(0, Math.min(s.scale.length - 1, pos + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
      out.push(pos);
    }
    return out;
  }

  private lead(kind: Lead, freq: number, t: number, dur: number) {
    switch (kind) {
      case 'pluck':
        return this.pluck(freq, t, dur);
      case 'bell':
        return this.bell(freq, t, dur);
      case 'chip':
        return this.chip(freq, t, dur * 0.6, 0.05);
      case 'flute':
        return this.flute(freq, t, dur);
      case 'accordion':
        return this.accordion(freq, t, dur * 0.8);
      case 'voice':
        return this.voice(freq, t, dur * 1.6);
    }
  }

  // ---- instruments ---------------------------------------------------------

  private env(t: number, attack: number, peak: number, decay: number, bus: GainNode): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(bus);
    return g;
  }

  private osc(type: OscillatorType, freq: number, t: number, dur: number, out: AudioNode) {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  private pad(freq: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    const g = this.env(t, dur * 0.3, 0.05, dur * 0.75, this.musicBus);
    lp.connect(g);
    this.osc('triangle', freq, t, dur, lp);
    const o2 = this.osc('sine', freq * 1.003, t, dur, lp);
    o2.detune.value = 6;
  }

  private bass(freq: number, t: number, dur: number, wave: OscillatorType = 'sine') {
    const g = this.env(t, 0.01, wave === 'square' ? 0.08 : 0.22, dur, this.musicBus);
    this.osc(wave, freq, t, dur, g);
    const g2 = this.env(t, 0.01, 0.05, dur * 0.4, this.musicBus);
    this.osc('triangle', freq * 2, t, dur * 0.4, g2);
  }

  private pluck(freq: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(4000, t);
    lp.frequency.exponentialRampToValueAtTime(800, t + dur);
    const g = this.env(t, 0.005, 0.12, dur, this.musicBus);
    lp.connect(g);
    this.osc('triangle', freq, t, dur, lp);
    this.osc('square', freq * 2, t, dur * 0.3, this.env(t, 0.005, 0.015, dur * 0.3, this.musicBus));
  }

  /** A short, soft chord note: an off-beat strum or an organ stab. */
  private stab(freq: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    lp.connect(this.env(t, 0.01, 0.04, dur, this.musicBus));
    this.osc('triangle', freq, t, dur, lp);
    this.osc('sawtooth', freq, t, dur, this.env(t, 0.01, 0.008, dur, lp));
  }

  /** A music-box bell: a sine with a bright, quickly fading overtone. */
  private bell(freq: number, t: number, dur: number) {
    this.osc('sine', freq, t, dur * 1.5, this.env(t, 0.003, 0.11, dur * 1.5, this.musicBus));
    this.osc('sine', freq * 3.01, t, dur * 0.4, this.env(t, 0.002, 0.03, dur * 0.4, this.musicBus));
    this.osc('sine', freq * 5.4, t, dur * 0.15, this.env(t, 0.002, 0.012, dur * 0.15, this.musicBus));
  }

  /** A square-wave beep, as on an old console. */
  private chip(freq: number, t: number, dur: number, level: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.setValueAtTime(level, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.musicBus);
    this.osc('square', freq, t, dur, g);
  }

  /** A breathy flute with a slow vibrato. */
  private flute(freq: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const g = this.env(t, 0.06, 0.1, dur, this.musicBus);
    const o = this.osc('sine', freq, t, dur, g);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5;
    const lg = ctx.createGain();
    lg.gain.value = freq * 0.006;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
    this.noiseHit(t, 0.015, dur * 0.5, 'bandpass', freq * 2, this.musicBus);
  }

  /** An accordion: two slightly detuned reeds through a filter. */
  private accordion(freq: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
    g.gain.setValueAtTime(0.05, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.musicBus);
    lp.connect(g);
    this.osc('sawtooth', freq, t, dur, lp);
    this.osc('sawtooth', freq, t, dur, lp).detune.value = 12;
  }

  /** A wordless "ooh": a soft voice through a vowel formant, wavering. */
  private voice(freq: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 600;
    f.Q.value = 3;
    const g = this.env(t, dur * 0.3, 0.16, dur * 0.7, this.musicBus);
    f.connect(g);
    for (const det of [-8, 8]) {
      const o = this.osc('sawtooth', freq, t, dur, f);
      o.detune.value = det;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 4.5 + det / 20;
      const lg = ctx.createGain();
      lg.gain.value = 12;
      lfo.connect(lg).connect(o.detune);
      lfo.start(t);
      lfo.stop(t + dur + 0.05);
    }
  }

  private kick(t: number, level = 0.6) {
    const ctx = this.ctx!;
    const g = this.env(t, 0.003, level, 0.25, this.musicBus);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.3);
  }

  private noiseHit(t: number, level: number, decay: number, filter: BiquadFilterType, freq: number, bus: GainNode) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    const g = this.env(t, 0.002, level, decay, bus);
    src.connect(f).connect(g);
    src.start(t, Math.random() * 0.5);
    src.stop(t + decay + 0.05);
  }

  private snare(t: number) {
    this.noiseHit(t, 0.18, 0.15, 'bandpass', 1800, this.musicBus);
  }

  private hat(t: number, level: number) {
    this.noiseHit(t, 0.06 * level, 0.04, 'highpass', 7000, this.musicBus);
  }

  // ---- sound effects -------------------------------------------------------

  play(s: Sfx) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    const tone = (n: number, at: number, dur: number, type: OscillatorType = 'triangle', level = 0.25) =>
      this.osc(type, midi(n), t + at, dur, this.env(t + at, 0.005, level, dur, this.sfxBus));
    switch (s) {
      case 'bell':
        // A bicycle bell: ring-ring.
        for (const at of [0, 0.09, 0.28, 0.37]) {
          tone(100, at, 0.35, 'sine', 0.12);
          tone(107, at, 0.2, 'triangle', 0.05);
        }
        break;
      case 'bikeCrash':
        // A bike falling apart: clattering metal.
        this.noiseHit(t, 0.3, 0.2, 'bandpass', 1800, this.sfxBus);
        [79, 74, 83, 70, 76].forEach((n, i) => tone(n, 0.03 + i * 0.07, 0.15, 'square', 0.05));
        break;
      case 'horn':
        // A ship's horn, deep and proud.
        for (const n of [41, 48, 53]) tone(n, 0, 1.1, 'sawtooth', 0.05);
        break;
      case 'puncture':
        // An arrow through canvas, and air hissing out.
        this.thunk(t, 0.3);
        this.noiseHit(t + 0.03, 0.12, 0.6, 'highpass', 3500, this.sfxBus);
        break;
      case 'zeppelinCrash':
        // The gas goes up, and then the rest comes down.
        this.noiseHit(t, 0.5, 1.4, 'lowpass', 300, this.sfxBus);
        this.noiseHit(t, 0.15, 1.8, 'highpass', 2500, this.sfxBus);
        [0.9, 1.05, 1.3].forEach((d) => this.thunk(t + d, 0.45));
        break;
      case 'pick':
        tone(84, 0, 0.15);
        tone(91, 0.07, 0.3);
        break;
      case 'loot':
        // Coins clinking.
        this.ring(t, [3100, 4650, 6900], 0.05, 0.16);
        this.ring(t + 0.06, [3600, 5300], 0.04, 0.14);
        break;
      case 'glint':
        // The crown gives its wearer away: a bright, rising chime.
        this.ring(t, [2100, 3150, 4200], 0.05, 0.5);
        this.ring(t + 0.12, [2800, 4200, 5600], 0.05, 0.7);
        break;
      case 'golfDrive':
        // A full swing: the club cuts the air, a bright crack, and a deep thump under it.
        this.noiseHit(t, 0.16, 0.16, 'bandpass', 1500, this.sfxBus);
        this.noiseHit(t, 0.5, 0.025, 'highpass', 3200, this.sfxBus);
        this.ring(t, [2350, 3900], 0.09, 0.09);
        this.thunk(t, 0.4);
        tone(45, 0, 0.16, 'sine', 0.3);
        break;
      case 'golfIn':
        // The ball rattles down into the cup, and a little fanfare.
        this.ring(t, [1500, 2300], 0.09, 0.05);
        this.ring(t + 0.09, [1350, 2100], 0.08, 0.05);
        this.ring(t + 0.16, [1250, 1900], 0.07, 0.08);
        this.ring(t + 0.3, [784, 1568], 0.08, 0.3);
        this.ring(t + 0.42, [988, 1976], 0.08, 0.3);
        this.ring(t + 0.54, [1175, 2350], 0.1, 0.6);
        break;
      case 'golfStart':
        // Two short whistles and a long one.
        this.ring(t, [1760, 1775], 0.07, 0.12);
        this.ring(t + 0.2, [1760, 1775], 0.07, 0.12);
        this.ring(t + 0.4, [2350, 2370], 0.09, 0.45);
        break;
      case 'splash':
        this.noiseHit(t, 0.35, 0.3, 'bandpass', 900, this.sfxBus);
        this.noiseHit(t + 0.05, 0.2, 0.4, 'highpass', 2500, this.sfxBus);
        break;
      case 'golfTap':
        this.noiseHit(t, 0.2, 0.02, 'highpass', 2600, this.sfxBus);
        this.ring(t, [1900, 3100], 0.05, 0.06);
        this.thunk(t, 0.18);
        break;
      case 'golfBounce':
        this.noiseHit(t, 0.16, 0.05, 'lowpass', 800, this.sfxBus);
        this.thunk(t, 0.1);
        break;
      case 'golfClack':
        // Ball on ball.
        this.ring(t, [2700, 4300, 5900], 0.1, 0.07);
        this.noiseHit(t, 0.2, 0.015, 'highpass', 4000, this.sfxBus);
        break;
      case 'trample':
        this.noiseHit(t, 0.35, 0.18, 'lowpass', 600, this.sfxBus);
        tone(55, 0, 0.2, 'sine', 0.2);
        break;
      case 'sense':
        [88, 91, 96].forEach((n, i) => tone(n, i * 0.05, 0.6, 'sine', 0.08));
        break;
      case 'seek':
        // The finding spell: a slow, shimmering rise.
        [76, 81, 84, 88, 93].forEach((n, i) => tone(n, i * 0.08, 0.9, 'sine', 0.07));
        break;
      case 'found':
        // A happy little fanfare: you found a totem.
        [72, 76, 79, 84].forEach((n, i) => tone(n, i * 0.07, 0.25, 'triangle', 0.2));
        [84, 88, 91, 96].forEach((n) => tone(n, 0.32, 0.9, 'sine', 0.09));
        break;
      case 'end':
        [84, 79, 76, 72].forEach((n, i) => tone(n, i * 0.12, 0.5));
        break;
      case 'quest':
        // A low, solemn chord: you took a quest.
        [48, 55, 60, 63].forEach((n, i) => tone(n, i * 0.04, 0.9, 'sawtooth', 0.07));
        tone(72, 0.2, 0.6, 'sine', 0.12);
        break;
      case 'questFar':
        tone(60, 0, 0.6, 'sine', 0.08);
        break;
      case 'swing':
        // The sword: a quick whoosh with a thin ring of steel.
        this.whoosh(t);
        this.ring(t + 0.06, [2350, 3610, 5200], 0.035, 0.35);
        break;
      case 'spear': {
        // A short, sharp thrust, and the wooden shaft knocking in the hands.
        this.sweep(t, 0.015, 0.11, 0.4, 4, [900, 2800, 1400]);
        tone(43, 0, 0.08, 'triangle', 0.12);
        break;
      }
      case 'axe':
        // A slow, heavy sweep: deep air and a low hum of the blade's weight.
        this.sweep(t, 0.1, 0.4, 0.6, 1.5, [220, 1300, 260]);
        this.osc('sine', 70, t, 0.5, this.env(t, 0.12, 0.18, 0.4, this.sfxBus)).frequency.exponentialRampToValueAtTime(45, t + 0.5);
        this.ring(t + 0.18, [1180, 1760], 0.02, 0.5);
        break;
      case 'draw':
        this.creak(t, 0.95);
        break;
      case 'drawLong':
        // The longbow's draw is longer and deeper.
        this.creak(t, 1.45, 0.75);
        break;
      case 'crank':
        // The crossbow cocked: a ratchet of clicks, then the latch.
        for (let k = 0; k < 4; k++) this.noiseHit(t + k * 0.06, 0.18, 0.02, 'bandpass', 3200 + k * 250, this.sfxBus);
        this.noiseHit(t + 0.28, 0.3, 0.04, 'bandpass', 1800, this.sfxBus);
        tone(76, 0.28, 0.06, 'square', 0.05);
        break;
      case 'raise':
        // A shield brought up: a leather creak and a soft wooden bump.
        this.noiseHit(t, 0.25, 0.08, 'lowpass', 500, this.sfxBus);
        tone(45, 0, 0.12, 'sine', 0.18);
        this.noiseHit(t + 0.02, 0.05, 0.1, 'bandpass', 1400, this.sfxBus);
        break;
      case 'gasp':
        this.gasp(t);
        break;
      case 'celebrate':
        // A bright fanfare with bells.
        [72, 76, 79, 84].forEach((n, i) => tone(n, i * 0.08, 0.3, 'square', 0.06));
        [84, 88, 91, 96].forEach((n, i) => tone(n, 0.36 + i * 0.05, 0.9, 'triangle', 0.16));
        tone(60, 0.36, 1.0, 'sawtooth', 0.05);
        for (let k = 0; k < 8; k++) tone(96 + ((k * 5) % 12), 0.5 + k * 0.06, 0.25, 'sine', 0.06);
        break;
      case 'shoot':
        // The string's twang, then the arrow's hiss.
        this.twang(t, 220, 110, 0.2, 0.3);
        this.noiseHit(t + 0.02, 0.12, 0.35, 'highpass', 4000, this.sfxBus);
        break;
      case 'longbow':
        // A deeper, longer twang, and a longer hiss for the faster arrow.
        this.twang(t, 160, 65, 0.35, 0.35);
        this.noiseHit(t + 0.02, 0.14, 0.5, 'highpass', 3500, this.sfxBus);
        break;
      case 'crossbow':
        // The trigger's click, a short hard snap, and a bolt zipping off.
        this.noiseHit(t, 0.35, 0.02, 'highpass', 3000, this.sfxBus);
        this.twang(t + 0.015, 360, 150, 0.12, 0.3);
        tone(52, 0.015, 0.06, 'square', 0.06);
        this.sweep(t + 0.03, 0.005, 0.12, 0.18, 3, [6000, 3500, 2000]);
        break;
      case 'cut':
        // Struck down by a blade: a metal slice before the fall.
        this.sweep(t, 0.005, 0.1, 0.35, 3, [5000, 2500, 1500]);
        this.ring(t, [1900, 2870], 0.04, 0.3);
        this.play('kill');
        break;
      case 'pierce':
        // Hit by an arrow: a dull thunk before the fall.
        this.thunk(t, 0.35);
        this.play('kill');
        break;
      case 'clang':
        // A blade on a shield: a bright metal clang that rings out.
        this.noiseHit(t, 0.4, 0.05, 'bandpass', 2200, this.sfxBus);
        this.noiseHit(t, 0.3, 0.1, 'lowpass', 700, this.sfxBus);
        this.ring(t, [620, 1180, 1870, 2650, 3900], 0.09, 0.8);
        break;
      case 'thock':
        // An arrow stopped by a shield: a hard wooden knock and a little quiver.
        this.thunk(t, 0.45);
        this.quiver(t + 0.02, 0.07);
        break;
      case 'stick':
        // An arrow landing in the ground or a tree.
        this.thunk(t, 0.18);
        this.quiver(t + 0.02, 0.04);
        break;
      case 'bones':
        // A heap of dry bones: a clatter of short, hollow knocks that dies down.
        this.noiseHit(t, 0.25, 0.08, 'bandpass', 1400, this.sfxBus);
        [84, 79, 86, 77, 82, 75, 80, 72].forEach((n, i) => tone(n, 0.03 + i * 0.055 + (i % 3) * 0.012, 0.07, 'triangle', 0.13 - i * 0.012));
        break;
      case 'kill':
        this.noiseHit(t, 0.3, 0.2, 'lowpass', 500, this.sfxBus);
        this.gasp(t + 0.03);
        [67, 63, 58].forEach((n, i) => tone(n, 0.45 + i * 0.14, 0.5, 'sine', 0.1));
        break;
      case 'block':
        // A wooden knock and a ring.
        this.noiseHit(t, 0.4, 0.1, 'lowpass', 900, this.sfxBus);
        tone(88, 0, 0.4, 'square', 0.05);
        tone(95, 0.01, 0.3, 'sine', 0.08);
        break;
      case 'disarm':
        tone(79, 0, 0.12, 'square', 0.06);
        [76, 83, 88].forEach((n, i) => tone(n, 0.08 + i * 0.07, 0.4));
        break;
      case 'arm':
        // Steel drawn from a rack.
        this.noiseHit(t, 0.35, 0.25, 'highpass', 3000, this.sfxBus);
        tone(84, 0.05, 0.5, 'triangle', 0.06);
        tone(91, 0.08, 0.4, 'sine', 0.05);
        break;
      case 'rustle':
        // Cloth tugged twice, and two sharp notes: someone is at your pockets.
        [0, 0.16].forEach((d, i) => {
          this.noiseHit(t + d, 0.3, 0.12, 'bandpass', 2500, this.sfxBus);
          tone(81 + i * 6, d, 0.16, 'square', 0.07);
        });
        break;
      case 'steal':
        // A rustle of cloth, and a few coins clinking.
        this.noiseHit(t, 0.12, 0.15, 'bandpass', 2500, this.sfxBus);
        [96, 100, 98, 103].forEach((n, i) => tone(n, 0.08 + i * 0.07, 0.18, 'triangle', 0.06));
        break;
      case 'hammer':
        // Three blows on a nail, the last one the firmest.
        [0, 0.17, 0.34].forEach((d, i) => {
          this.thunk(t + d, 0.25 + i * 0.08);
          tone(86 + i, d, 0.08, 'square', 0.03);
        });
        break;
      case 'thunder':
        // A crack right overhead, then a long rumble.
        this.noiseHit(t, 0.7, 0.12, 'highpass', 2500, this.sfxBus);
        this.noiseHit(t + 0.02, 0.6, 0.5, 'lowpass', 900, this.sfxBus);
        this.noiseHit(t + 0.15, 0.5, 2.2, 'lowpass', 160, this.sfxBus);
        this.noiseHit(t + 0.6, 0.35, 1.6, 'lowpass', 110, this.sfxBus);
        break;
      case 'thunderFar':
        // A low rumble, a moment after.
        this.noiseHit(t + 0.4, 0.3, 2, 'lowpass', 140, this.sfxBus);
        this.noiseHit(t + 0.9, 0.2, 1.4, 'lowpass', 100, this.sfxBus);
        break;
      case 'crackle':
        // The air fizzes where a bolt is about to land.
        [0, 0.05, 0.13, 0.2, 0.31, 0.38, 0.5].forEach((d, i) => this.noiseHit(t + d, 0.12 + 0.02 * i, 0.03, 'highpass', 4000, this.sfxBus));
        break;
      case 'crack':
        // Wood splinters.
        this.thunk(t, 0.45);
        [0.02, 0.06, 0.11].forEach((d) => this.noiseHit(t + d, 0.3, 0.05, 'bandpass', 1500, this.sfxBus));
        break;
      case 'crash':
        // Beams snap, and everything comes down.
        this.noiseHit(t, 0.5, 0.6, 'lowpass', 450, this.sfxBus);
        [0, 0.07, 0.16, 0.24, 0.37, 0.5].forEach((d, i) => {
          this.thunk(t + d, 0.45 - i * 0.05);
          this.noiseHit(t + d, 0.28 - i * 0.03, 0.08, 'bandpass', 900 + 350 * (i % 3), this.sfxBus);
        });
        break;
      case 'wreckPaid':
        this.play('crash');
        this.play('celebrate');
        break;
      case 'revive':
        [60, 64, 67, 72, 76, 79].forEach((n, i) => tone(n, i * 0.06, 0.8, 'sine', 0.12));
        break;
      case 'bounce': {
        // A soft, hollow pop of a ball being hit.
        const g = this.env(t, 0.002, 0.3, 0.18, this.sfxBus);
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(330, t);
        o.frequency.exponentialRampToValueAtTime(140, t + 0.12);
        o.connect(g);
        o.start(t);
        o.stop(t + 0.2);
        this.noiseHit(t, 0.12, 0.05, 'bandpass', 1200, this.sfxBus);
        break;
      }
      case 'catch':
        // Your catch: the pop, and a bright little chime because it paid.
        this.play('bounce');
        tone(79, 0.05, 0.2);
        tone(86, 0.11, 0.3);
        break;
      case 'drop':
        // A dull thud on the grass and a falling sigh.
        this.noiseHit(t, 0.3, 0.15, 'lowpass', 400, this.sfxBus);
        [67, 64, 60].forEach((n, i) => tone(n, 0.1 + i * 0.1, 0.3, 'sine', 0.08));
        break;
      case 'sling': {
        // The rubber snaps forward, then the stone whirs off.
        const g = this.env(t, 0.002, 0.25, 0.12, this.sfxBus);
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(700, t);
        o.frequency.exponentialRampToValueAtTime(180, t + 0.1);
        o.connect(g);
        o.start(t);
        o.stop(t + 0.15);
        this.noiseHit(t + 0.01, 0.08, 0.2, 'bandpass', 2500, this.sfxBus);
        break;
      }
      case 'thud':
        this.noiseHit(t, 0.3, 0.08, 'lowpass', 700, this.sfxBus);
        break;
      case 'bonk':
        // A stone on someone's head: a knock, and a dizzy little warble.
        this.thunk(t, 0.4);
        [79, 83, 79, 83].forEach((n, i) => tone(n, 0.05 + i * 0.09, 0.12, 'sine', 0.08));
        break;
      case 'pigeonHit':
        // A soft thud, a puff of feathers and a happy little chime.
        this.noiseHit(t, 0.35, 0.08, 'lowpass', 700, this.sfxBus);
        this.noiseHit(t + 0.03, 0.12, 0.25, 'highpass', 5000, this.sfxBus);
        [84, 88, 91].forEach((n, i) => tone(n, 0.06 + i * 0.06, 0.3, 'triangle', 0.14));
        break;
      case 'flap':
        // Wings clapping as pigeons take off.
        for (let k = 0; k < 7; k++) this.noiseHit(t + k * 0.065, 0.16 * (1 - k / 9), 0.05, 'bandpass', 1100 + k * 60, this.sfxBus);
        break;
    }
  }

  /** A sword cutting the air: a quick sweep of filtered noise. */
  private whoosh(t: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(3500, t + 0.12);
    f.frequency.exponentialRampToValueAtTime(800, t + 0.25);
    const g = this.env(t, 0.03, 0.5, 0.22, this.sfxBus);
    src.connect(f).connect(g);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.35);
  }

  /** Filtered noise swept through three frequencies: the air a weapon cuts. */
  private sweep(t: number, attack: number, dur: number, level: number, q: number, [from, peak, to]: number[]) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(peak, t + attack + dur * 0.4);
    f.frequency.exponentialRampToValueAtTime(to, t + attack + dur);
    const g = this.env(t, attack, level, dur, this.sfxBus);
    src.connect(f).connect(g);
    src.start(t, Math.random() * 0.5);
    src.stop(t + attack + dur + 0.1);
  }

  /** Metal ringing: a few inharmonic sine partials, the higher ones fading first. */
  private ring(t: number, freqs: number[], level: number, decay: number) {
    freqs.forEach((f, i) => {
      const d = decay * (1 - i * 0.12);
      this.osc('sine', f * (1 + (Math.random() - 0.5) * 0.02), t, d, this.env(t, 0.002, level / (1 + i * 0.4), d, this.sfxBus));
    });
  }

  /** A bowstring let go: a falling plucked tone. */
  private twang(t: number, from: number, to: number, dur: number, level: number) {
    const o = this.osc('triangle', from, t, dur + 0.05, this.env(t, 0.002, level, dur + 0.05, this.sfxBus));
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
  }

  /** Something hard hitting wood or earth: a short, falling knock. */
  private thunk(t: number, level: number) {
    this.noiseHit(t, level, 0.06, 'lowpass', 1200, this.sfxBus);
    const o = this.osc('sine', 210, t, 0.12, this.env(t, 0.002, level * 0.8, 0.1, this.sfxBus));
    o.frequency.exponentialRampToValueAtTime(80, t + 0.1);
  }

  /** A shaft quivering after it sticks: a fast-wobbling low buzz. */
  private quiver(t: number, level: number) {
    const ctx = this.ctx!;
    const o = this.osc('triangle', 150, t, 0.3, this.env(t, 0.005, level, 0.28, this.sfxBus));
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 32;
    const lg = ctx.createGain();
    lg.gain.value = 25;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + 0.35);
  }

  /** A bow being drawn: a creaking, rising strain over the whole draw; `pitch` lowers it for a bigger bow. */
  private creak(t: number, dur: number, pitch = 1) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.15);
    g.gain.setValueAtTime(0.12, t + dur - 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.sfxBus);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 8;
    f.frequency.setValueAtTime(300 * pitch, t);
    f.frequency.linearRampToValueAtTime(900 * pitch, t + dur);
    f.connect(g);
    // Wood creak: a buzzy low tone with a stuttering pitch.
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70 * pitch, t);
    o.frequency.linearRampToValueAtTime(130 * pitch, t + dur);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 23;
    const lg = ctx.createGain();
    lg.gain.value = 18;
    lfo.connect(lg).connect(o.frequency);
    o.connect(f);
    o.start(t);
    lfo.start(t);
    o.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
  }

  /** A short cartoon gasp or yelp: a falling voice through two vowel formants. */
  private gasp(t: number) {
    const ctx = this.ctx!;
    const pitch = 380 + Math.random() * 260;
    const dur = 0.45 + Math.random() * 0.2;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.5, t + 0.03);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(this.sfxBus);
    for (const [freq, q, level] of [
      [800, 6, 1],
      [1250, 8, 0.6],
      [2600, 10, 0.25],
    ]) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(freq, t);
      f.frequency.linearRampToValueAtTime(freq * 0.8, t + dur);
      f.Q.value = q;
      const fg = ctx.createGain();
      fg.gain.value = level;
      f.connect(fg).connect(out);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(pitch, t);
      o.frequency.linearRampToValueAtTime(pitch * 1.25, t + 0.06);
      o.frequency.exponentialRampToValueAtTime(pitch * 0.55, t + dur);
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    // Breath.
    this.noiseHit(t, 0.12, dur * 0.6, 'bandpass', 1500, this.sfxBus);
  }
}

/** The songs this file can play, by id. Every track in sim/tracks.ts needs one. */
export const MUSIC_STYLES = Object.keys(STYLES);
