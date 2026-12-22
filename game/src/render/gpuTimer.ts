/** What EXT_disjoint_timer_query_webgl2 adds; TypeScript does not know it. */
interface TimerExt {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

/**
 * How long the graphics card works on a frame. The answer comes some frames later, so one frame at a time is
 * measured, and the others go by unmeasured. Not every browser tells.
 */
export class GpuTimer {
  /** Milliseconds, averaged over the last measured frames; null while unknown. */
  ms: number | null = null;
  /** How many frames were measured since the last reset. */
  samples = 0;
  private readonly ext: TimerExt | null;
  private query: WebGLQuery | null = null;
  private running = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
  }

  /** Start afresh: what is drawn changed. A frame still being measured does not count. */
  reset() {
    if (this.query && !this.running) this.gl.deleteQuery(this.query);
    if (!this.running) this.query = null;
    this.ms = null;
    this.samples = 0;
  }

  begin() {
    if (!this.ext) return;
    this.read();
    if (this.query) return; // Still waiting for an earlier frame's answer.
    this.query = this.gl.createQuery();
    if (!this.query) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.query);
    this.running = true;
  }

  end() {
    if (!this.running) return;
    this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT);
    this.running = false;
  }

  private read() {
    const { gl, ext, query } = this;
    if (!query || !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return;
    // After a hiccup such as a sleeping laptop the time means nothing.
    if (!gl.getParameter(ext!.GPU_DISJOINT_EXT)) {
      const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
      this.samples++;
      this.ms = this.ms === null ? ms : this.ms + (ms - this.ms) * 0.2;
    }
    gl.deleteQuery(query);
    this.query = null;
  }
}
