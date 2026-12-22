/**
 * Rivers of lava: slabs of dark crust drifting on something very hot, with sparks rising off it. Only a
 * look: to the rules it is a stream like any other (see World.blocked), and it burns nobody.
 */
import * as THREE from 'three';
import { Rng } from '../sim/math';
import { STREAM_HALF_WIDTH, World } from '../sim/world';

/** How far to the side of a stream's course its surface is drawn: a little into the banks. */
export const SURFACE_HALF_WIDTH = STREAM_HALF_WIDTH + 0.8;
/** About how many meters of river the noise covers before it repeats. */
const NOISE_LENGTH = 14;
const SPARKS_PER_POINT = 3;

export class Lava {
  readonly group = new THREE.Group();
  private readonly time = { value: 0 };

  constructor(w: World, fogNear: number, fogFar: number, dot: THREE.Texture) {
    const mat = this.surface();
    for (const s of w.streams) {
      const geo = ribbon(s.points, s.waterY);
      // The noise fits a whole number of times (an even one: it is also drawn at half the size) along the river, so its ends meet.
      const repeats = 2 * Math.round(w.size / NOISE_LENGTH / 2);
      const uv: number[] = [];
      for (let i = 0; i < s.points.length; i++) {
        const along = (i / (s.points.length - 1)) * repeats;
        uv.push(0, along, (2 * SURFACE_HALF_WIDTH) / NOISE_LENGTH, along);
      }
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      this.group.add(new THREE.Mesh(geo, mat));
    }
    this.group.add(this.sparks(w, fogNear, fogFar, dot));
  }

  update(time: number) {
    this.time.value = time;
  }

  private surface(): THREE.Material {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        time: this.time,
        noise: { value: noiseTexture() },
        crust: { value: new THREE.Color(0x3a1410) },
        hot: { value: new THREE.Color(0xff4a0c) },
        core: { value: new THREE.Color(0xffc63d) },
      },
      fog: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        uniform sampler2D noise;
        uniform float time;
        uniform vec3 crust;
        uniform vec3 hot;
        uniform vec3 core;
        varying vec2 vUv;
        void main() {
          float across = abs(vUv.x / ${((2 * SURFACE_HALF_WIDTH) / NOISE_LENGTH).toFixed(5)} - 0.5) * 2.0;
          // The middle of the river flows faster than its sides.
          vec2 flow = vec2(0.0, fract(time * 0.02));
          float slow = texture2D(noise, vUv + flow).r;
          float swirl = texture2D(noise, vUv * 2.0 + flow * 3.0 + slow * 0.35).r;
          float heat = slow * 0.5 + swirl * 0.38 + texture2D(noise, vUv * 5.0 + flow * 5.0 + swirl * 0.3).r * 0.12;
          // It cools along the banks, and breathes a little.
          heat += 0.04 * sin(time * 0.8 + slow * 12.0) - 0.16 * across * across * across;
          vec3 col = mix(crust, hot, smoothstep(0.38, 0.47, heat));
          col = mix(col, core, smoothstep(0.5, 0.66, heat));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  }

  /** Sparks along the rivers, each rising a few meters and going out, over and over. */
  private sparks(w: World, fogNear: number, fogFar: number, dot: THREE.Texture): THREE.Points {
    const rng = new Rng(45);
    const at: number[] = [];
    const colors: number[] = [];
    const phase: number[] = [];
    const palette = [0xff7a2a, 0xffb04a, 0xff5a1a].map((c) => new THREE.Color(c));
    for (const s of w.streams) {
      s.points.forEach((p, i) => {
        for (let k = 0; k < SPARKS_PER_POINT; k++) {
          at.push(p.x + rng.range(-2.2, 2.2), s.waterY[i], p.z + rng.range(-2.2, 2.2));
          palette[rng.int(0, palette.length)].toArray(colors, colors.length);
          phase.push(rng.next());
        }
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
    // No fog: sparks are light added to the picture, so they fade to nothing with distance instead.
    const mat = new THREE.PointsMaterial({
      size: 0.22,
      map: dot,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.time = this.time;
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'uniform float time;\nattribute float phase;\nvoid main() {')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float life = fract(time * (0.18 + 0.14 * phase) + phase * 7.0);
          transformed.y += life * (2.0 + 2.5 * phase);
          transformed.x += sin(life * 6.0 + phase * 40.0) * 0.5 * life;
          transformed.z += cos(life * 5.0 + phase * 30.0) * 0.5 * life;`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vColor *= (1.0 - life) * (1.0 - smoothstep(${fogNear.toFixed(1)}, ${(fogFar * 0.8).toFixed(1)}, -mvPosition.z));`,
        );
    };
    return new THREE.Points(geo, mat);
  }
}

/** A strip along a stream's course, at the height of its surface. */
export function ribbon(points: { x: number; z: number }[], height: number[]): THREE.BufferGeometry {
  const half = SURFACE_HALF_WIDTH;
  const verts: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const tx = b.x - a.x;
    const tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    const nx = -tz / l;
    const nz = tx / l;
    const p = points[i];
    const y = height[i];
    verts.push(p.x + nx * half, y, p.z + nz * half, p.x - nx * half, y, p.z - nz * half);
    if (i > 0) {
      const k = i * 2;
      idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Cloudy noise, 0 to 1, that repeats seamlessly. */
function noiseTexture(): THREE.Texture {
  const n = 128;
  const rng = new Rng(46);
  const sum = new Float32Array(n * n);
  for (const [cells, weight] of [[4, 0.5], [8, 0.3], [16, 0.2]]) {
    const at = Array.from({ length: cells * cells }, () => rng.next());
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = (i / n) * cells;
        const y = (j / n) * cells;
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const ease = (t: number) => t * t * (3 - 2 * t);
        const v = (a: number, b: number) => at[(b % cells) * cells + (a % cells)];
        const top = THREE.MathUtils.lerp(v(x0, y0), v(x0 + 1, y0), ease(x - x0));
        const low = THREE.MathUtils.lerp(v(x0, y0 + 1), v(x0 + 1, y0 + 1), ease(x - x0));
        sum[j * n + i] += weight * THREE.MathUtils.lerp(top, low, ease(y - y0));
      }
    }
  }
  const data = new Uint8Array(n * n * 4);
  sum.forEach((s, i) => data.fill(Math.round(s * 255), i * 4, i * 4 + 4));
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
