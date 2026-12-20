import * as THREE from 'three';
import { BLIND_SPOT_ANGLE } from '../sim/constants';

export { BLIND_SPOT_ANGLE };
/**
 * How wide you can see everything, around where you look. In the blind spot behind you
 * only the fixed world (ground, trees, bushes, rocks, buildings) shows, faded like a
 * ghost: nothing that moves, such as players, arrows or balls, is drawn there.
 */
export const VIEW_CONE_ANGLE = Math.PI * 2 - BLIND_SPOT_ANGLE;
/**
 * How far behind the player the blind spot's (sharp) corner is: right under them. Their
 * own character is always drawn in full, so it is not cut in half.
 */
export const VIEW_CONE_BACK = 0;
/**
 * The corner of the blind spot, near the player, is rounded off with this radius (in
 * metres), so it curves around the player instead of ending in a sharp point.
 */
export const VIEW_CONE_ROUNDING = 2.5;
/** The colour the ghostly world behind you is lightly tinted with, unless the zone has its own (see zoneLooks.ts): a pale, slightly blue grey, close to the sky and the fog. */
const VOID_COLOR = new THREE.Color(0xd3e2ec);

/** Half the angle of the blind spot behind you. */
const BLIND_HALF = Math.PI - VIEW_CONE_ANGLE / 2;

/**
 * How far a point is outside the blind spot behind a player at `apex` looking along `yaw`
 * (direction (sin yaw, cos yaw) on the ground), in metres: negative inside it. Only the
 * ground plane counts: the blind spot is a wedge, open all the way up and down, with its
 * corner rounded off.
 */
export function blindSpotDistance(apex: { x: number; z: number }, yaw: number, x: number, z: number): number {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  // The sharp wedge, moved back so that rounding its corner leaves its sides in place.
  const back = VIEW_CONE_BACK + VIEW_CONE_ROUNDING / Math.sin(BLIND_HALF);
  const dx = x - (apex.x - fx * back);
  const dz = z - (apex.z - fz * back);
  const u = -(dx * fx + dz * fz); // backwards
  const v = Math.abs(dx * fz - dz * fx); // sideways
  const along = u * Math.cos(BLIND_HALF) + v * Math.sin(BLIND_HALF);
  const out = along < 0 ? Math.hypot(u, v) : v * Math.cos(BLIND_HALF) - u * Math.sin(BLIND_HALF);
  return out - VIEW_CONE_ROUNDING;
}

/** Whether a point is in full view, that is, outside the blind spot behind the player (see blindSpotDistance). */
export function inViewCone(apex: { x: number; z: number }, yaw: number, x: number, z: number): boolean {
  return blindSpotDistance(apex, yaw, x, z) >= 0;
}

/**
 * Draws the scene twice into offscreen buffers: in full, and (at half size) with
 * everything that moves left out. Then it copies the full picture to the screen,
 * except where a pixel's surface lies behind the player: there the picture without
 * moving things shows instead, faded and pale. The choice is made per pixel from the
 * depth buffer, so a player half in the blind spot is cut off at its edge.
 */
export class ViewConePass {
  private readonly target: THREE.WebGLRenderTarget;
  /** The world without anything that moves, for behind the player. Half size: it is shown faded anyway. */
  private readonly fixedTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private readonly quad: THREE.Mesh;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 4,
      depthTexture: new THREE.DepthTexture(1, 1),
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        tFixed: { value: this.fixedTarget.texture },
        projInv: { value: new THREE.Matrix4() },
        camWorld: { value: new THREE.Matrix4() },
        apex: { value: new THREE.Vector2() },
        forward: { value: new THREE.Vector2(0, 1) },
        blindHalf: { value: BLIND_HALF },
        rounding: { value: VIEW_CONE_ROUNDING },
        voidColor: { value: VOID_COLOR.clone() },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform sampler2D tFixed;
        uniform mat4 projInv;
        uniform mat4 camWorld;
        uniform vec2 apex;
        uniform vec2 forward;
        uniform float blindHalf;
        uniform float rounding;
        uniform vec3 voidColor;
        varying vec2 vUv;
        void main() {
          vec4 col = texture2D(tColor, vUv);
          float depth = texture2D(tDepth, vUv).x;
          // Where this pixel's surface is in the world (the far plane for the sky).
          vec4 view = projInv * vec4(vUv * 2.0 - 1.0, min(depth, 0.999999) * 2.0 - 1.0, 1.0);
          vec3 world = (camWorld * vec4(view.xyz / view.w, 1.0)).xyz;
          // How far outside the blind spot (see blindSpotDistance), in metres.
          vec2 d = world.xz - apex;
          float u = -dot(d, forward);
          float v = abs(d.x * forward.y - d.y * forward.x);
          float along = u * cos(blindHalf) + v * sin(blindHalf);
          float out_ = (along < 0.0 ? length(vec2(u, v)) : v * cos(blindHalf) - u * sin(blindHalf)) - rounding;
          // A soft edge, wider further away, so the ghostly part fades in rather than cutting off.
          float soft = 0.6 + 0.06 * length(d);
          float inside = smoothstep(-soft, soft * 0.5, out_);
          // Behind you: only the fixed world, a little faded and lightly tinted, like seeing through a veil.
          vec3 fixedCol = texture2D(tFixed, vUv).rgb;
          float lum = dot(fixedCol, vec3(0.299, 0.587, 0.114));
          vec3 ghost = mix(mix(fixedCol, vec3(lum), 0.1), voidColor, 0.07);
          gl_FragColor = vec4(mix(ghost, col.rgb, inside), 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** The colour the world behind you is tinted with. */
  setVeil(color: number) {
    (this.material.uniforms.voidColor.value as THREE.Color).set(color);
  }

  setSize(w: number, h: number) {
    const pr = this.renderer.getPixelRatio();
    this.target.setSize(Math.floor(w * pr), Math.floor(h * pr));
    this.fixedTarget.setSize(Math.max(1, Math.floor((w * pr) / 2)), Math.max(1, Math.floor((h * pr) / 2)));
  }

  /**
   * Renders `scene` for a player at `apex` looking along `yaw`: behind them, the `movers`
   * (everything that moves) are left out and the rest is drawn like a ghost.
   */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, apex: { x: number; z: number }, yaw: number, movers: THREE.Object3D[]) {
    const u = this.material.uniforms;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    (u.forward.value as THREE.Vector2).set(fx, fz);
    const back = VIEW_CONE_BACK + VIEW_CONE_ROUNDING / Math.sin(BLIND_HALF);
    (u.apex.value as THREE.Vector2).set(apex.x - fx * back, apex.z - fz * back);
    // The camera was just moved: bring its matrix up to date now, not only inside render(),
    // or the blind spot would be placed with last frame's camera and judder while turning.
    camera.updateMatrixWorld();
    (u.projInv.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (u.camWorld.value as THREE.Matrix4).copy(camera.matrixWorld);

    // The fixed world: hide whatever moves (its shadows go too), then put it back.
    const shown = movers.filter((o) => o.visible);
    for (const o of shown) o.visible = false;
    this.renderer.setRenderTarget(this.fixedTarget);
    this.renderer.render(scene, camera);
    for (const o of shown) o.visible = true;

    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCamera);
  }
}
