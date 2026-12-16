import * as THREE from 'three';

/**
 * How wide you can see everything, around where you look. In the 90 degrees right behind
 * you only the fixed world (ground, trees, bushes, rocks, buildings) shows, faded like a
 * ghost: nothing that moves, such as players, arrows or balls, is drawn there.
 */
export const VIEW_CONE_ANGLE = Math.PI * 1.5;
/**
 * The cone starts this far behind the player, so the player's own body, shield and
 * weapon (which the camera behind them looks at) stay inside it.
 */
export const VIEW_CONE_BACK = 1.2;
/** The colour the ghostly world behind you fades towards: a pale, slightly blue grey, close to the sky and the fog. */
const VOID_COLOR = new THREE.Color(0xd3e2ec);

/**
 * Whether a point is inside the view cone of a player at `apex` looking along `yaw`
 * (direction (sin yaw, cos yaw) on the ground). Only the ground plane counts: the cone
 * is a wedge, open all the way up and down.
 */
export function inViewCone(apex: { x: number; z: number }, yaw: number, x: number, z: number): boolean {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const dx = x - (apex.x - fx * VIEW_CONE_BACK);
  const dz = z - (apex.z - fz * VIEW_CONE_BACK);
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return true;
  return (dx * fx + dz * fz) / len >= Math.cos(VIEW_CONE_ANGLE / 2);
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
        cosHalf: { value: Math.cos(VIEW_CONE_ANGLE / 2) },
        voidColor: { value: VOID_COLOR },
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
        uniform float cosHalf;
        uniform vec3 voidColor;
        varying vec2 vUv;
        void main() {
          vec4 col = texture2D(tColor, vUv);
          float depth = texture2D(tDepth, vUv).x;
          // Where this pixel's surface is in the world (the far plane for the sky).
          vec4 view = projInv * vec4(vUv * 2.0 - 1.0, min(depth, 0.999999) * 2.0 - 1.0, 1.0);
          vec3 world = (camWorld * vec4(view.xyz / view.w, 1.0)).xyz;
          vec2 d = world.xz - apex;
          float len = length(d);
          float c = len < 1e-4 ? 1.0 : dot(d / len, forward);
          // A soft edge of several degrees, so the ghostly part fades in rather than cutting off.
          float inside = smoothstep(cosHalf - 0.1, cosHalf + 0.06, c);
          // Behind you: only the fixed world, washed out and pale like a ghost.
          vec3 fixedCol = texture2D(tFixed, vUv).rgb;
          float lum = dot(fixedCol, vec3(0.299, 0.587, 0.114));
          vec3 ghost = mix(mix(fixedCol, vec3(lum), 0.5), voidColor, 0.32);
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
    (u.apex.value as THREE.Vector2).set(apex.x - fx * VIEW_CONE_BACK, apex.z - fz * VIEW_CONE_BACK);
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
