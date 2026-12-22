/**
 * How well a browser can host a game. The host runs the game for everyone and sends it to every guest,
 * so it needs a steady frame rate, a visible tab (browsers stop animating hidden tabs, which would
 * freeze the game for everyone), a fast machine and a good connection.
 */

/** What a browser reports about itself, about every two seconds. */
export interface HostStats {
  /** Frames per second, averaged. */
  fps: number;
  /** The tab is in the background. */
  hidden: boolean;
  cores: number;
  /** A phone or tablet (a coarse pointer and no hover). */
  mobile: boolean;
  /** Estimated download speed in Mbit/s, when the browser tells (Chrome caps it at 10). */
  downlink?: number;
  /** On mobile data. */
  cellular?: boolean;
}

/** What the host knows about a possible next host. */
export interface Candidate extends HostStats {
  /** Round trip to the current host, in ms (for the host itself: the median of its guests'). */
  rtt: number;
  /** Seconds it has been in the game. */
  age: number;
  /** 0..1: how badly its upload kept up when it hosted before (0: fine or never hosted). */
  trouble: number;
}

let fps = 60;
/** Called every frame, to keep the frame rate average. */
export function frameTick(dt: number) {
  if (dt > 0 && dt < 1) fps += (1 / dt - fps) * Math.min(1, dt * 2);
}

/** Counts frames for the counter on screen: how many were drawn, and how long the processor and the graphics card worked on one. */
export class FpsMeter {
  private since: number | null = null;
  private frames = 0;
  private work = 0;

  /**
   * Called after every frame, with when it started and ended (ms), and how long the graphics card works on a
   * frame, when known. Twice a second it returns a new line to show, else null. When neither comes near the
   * time between two frames, something else on the computer holds the game up.
   */
  frame(start: number, end: number, gpu: number | null = null): string | null {
    // The first frame only starts the clock: what is counted is the time from one frame to the next.
    if (this.since === null) {
      this.since = start;
      return null;
    }
    this.frames++;
    this.work += end - start;
    const time = start - this.since;
    if (time < 500) return null;
    const line = `${Math.round((this.frames * 1000) / time)} fps · CPU ${(this.work / this.frames).toFixed(1)} ms${gpu === null ? '' : ` · GPU ${gpu.toFixed(1)} ms`}`;
    this.since = start;
    this.frames = this.work = 0;
    return line;
  }
}

/**
 * The graphics card's time per frame to aim for, and between which it is left alone. A little over the 16.7 ms
 * that 60 frames a second leave is fine: the card works on two frames at once, so what is measured is on the
 * high side (25 ms went with 56 frames a second).
 */
const GPU_AIM = 16;
const GPU_FINE: [number, number] = [10, 22];
/** Measurements to go by before changing anything. */
const GPU_SAMPLES = 12;
/** Pixels to start with at most, until the graphics card has shown what it can do. */
const START_PIXELS = 5e6;

/** How the player wants the picture: as sharp as the graphics card keeps up with, or always the same. */
export const PICTURES = [
  { id: 'auto', name: 'Automatic' },
  { id: 'sharp', name: 'Sharp' },
  { id: 'normal', name: 'Normal' },
  { id: 'fast', name: 'Fast' },
] as const;
export type Picture = (typeof PICTURES)[number]['id'];
/** The ratio of each fixed choice (never more than the screen has). */
const FIXED: Record<Exclude<Picture, 'auto'>, number> = { sharp: 2, normal: 1, fast: 0.7 };

export function loadPicture(): Picture {
  try {
    const kept = localStorage.getItem('wop-picture');
    return PICTURES.find((p) => p.id === kept)?.id ?? 'auto';
  } catch {
    return 'auto';
  }
}

export function savePicture(p: Picture) {
  try {
    localStorage.setItem('wop-picture', p);
  } catch {
    // Not remembered, fine.
  }
}

/**
 * How sharp to draw: pixels drawn per pixel of the page, at most what the screen has. A big, sharp screen has
 * more pixels than many graphics cards can fill in time (a 5K screen: 14.7 million), so this follows how long
 * the card takes. Never below 1, which is as sharp as an ordinary screen. Or it is what the player chose.
 */
export class Sharpness {
  ratio: number;

  constructor(private max: number, private readonly area: number, private picture: Picture = 'auto') {
    this.ratio = this.start();
  }

  choose(picture: Picture) {
    this.picture = picture;
    this.ratio = this.start();
  }

  private start() {
    if (this.picture !== 'auto') return Math.min(this.max, FIXED[this.picture]);
    return this.clamp(Math.sqrt(START_PIXELS / Math.max(1, this.area)));
  }

  /** The page moved to another screen, or was zoomed. */
  setMax(max: number) {
    this.max = max;
    this.ratio = this.picture === 'auto' ? this.clamp(this.ratio) : this.start();
  }

  /** Given the card's time per frame at the present ratio, over so many measurements: whether the ratio changed. */
  update(gpu: number | null, samples: number): boolean {
    if (this.picture !== 'auto' || gpu === null || samples < GPU_SAMPLES || (gpu >= GPU_FINE[0] && gpu <= GPU_FINE[1])) return false;
    // The time goes with the number of pixels, the square of the ratio. Up in small steps, down at once.
    const next = this.clamp(this.ratio * Math.min(1.2, Math.sqrt(GPU_AIM / gpu)));
    if (Math.abs(next - this.ratio) < 0.05) return false;
    this.ratio = next;
    return true;
  }

  private clamp(r: number) {
    return Math.min(this.max, Math.max(1, Math.round(r * 20) / 20));
  }
}

export function localStats(): HostStats {
  const nav = navigator as Navigator & { connection?: { downlink?: number; type?: string; effectiveType?: string } };
  const conn = nav.connection;
  return {
    fps: Math.round(fps),
    hidden: typeof document !== 'undefined' && document.hidden,
    cores: nav.hardwareConcurrency || 4,
    mobile: typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches,
    ...(conn?.downlink !== undefined ? { downlink: conn.downlink } : {}),
    ...(conn?.type === 'cellular' || /^(slow-)?2g|3g$/.test(conn?.effectiveType ?? '') ? { cellular: true } : {}),
  };
}

/** Higher is better; 0 means it cannot host now. */
export function hostScore(c: Candidate): number {
  if (c.hidden) return 0;
  const frames = Math.min(60, Math.max(0, c.fps)) / 60;
  const cpu = 0.5 + Math.min(8, c.cores) / 16;
  const latency = 1 / (1 + Math.max(0, c.rtt) / 150);
  const net = (c.downlink !== undefined ? 0.6 + Math.min(10, c.downlink) / 25 : 0.85) * (c.cellular ? 0.4 : 1);
  const device = c.mobile ? 0.5 : 1;
  // Someone who just arrived may leave again soon.
  const settled = c.age < 30 ? 0.7 : 1;
  return frames * frames * cpu * latency * net * device * settled * (1 - 0.8 * Math.min(1, c.trouble));
}

/** The order in which guests would take over, best first. */
export function succession(candidates: Map<string, Candidate>): string[] {
  return [...candidates.entries()]
    .map(([id, c]) => [id, hostScore(c)] as const)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

/** Better by this factor, for a while, before the game moves to another host (switching costs a short pause). */
export const SWITCH_FACTOR = 1.5;
/** Seconds between planned host switches, at least. */
export const SWITCH_COOLDOWN = 90;
