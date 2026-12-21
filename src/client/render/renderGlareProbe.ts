// @file How much of a sun the camera really sees (0 hidden … 1 in full view): a few invisible dots over its disc, tested by the graphics card against everything drawn.
//
// Each dot asks the card "did any of your pixels pass the depth test?" (a WebGL occlusion query), so hills, trees, the
// ship, clouds, moons and the planet's own curve all hide a sun with no list of what can. Answers come a frame or two
// later and never make the game wait.
import * as THREE from 'three';

/** Dots over a sun's disc: its middle and a ring at RING of its radius. */
const DOTS = 7;
const RING = 0.65;
/** After every see-through thing and the cave mask (whose stencil also hides suns), before the glare itself. */
export const renderGlareProbe_ORDER = 1100;

interface RenderGlareProbeDot {
  points: THREE.Points;
  query: WebGLQuery | null;
  /** Asked and not answered yet. */
  waiting: boolean;
  seen: boolean;
}

export interface RenderGlareProbe {
  dots: RenderGlareProbeDot[];
}

const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
const material = new THREE.ShaderMaterial({
  // A sun beyond the camera's far end still counts: its dot is kept just inside.
  vertexShader: `void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999999);
    gl_PointSize = 2.0;
  }`,
  fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  transparent: true, colorWrite: false, depthWrite: false,
  // Not where the cave mask paints rock (it leaves its count there).
  stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0,
});
const toEye = new THREE.Vector3();
const right = new THREE.Vector3();
const over = new THREE.Vector3();

export function renderGlareProbe_create(renderer: THREE.WebGLRenderer, scene: THREE.Scene): RenderGlareProbe {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const dots = Array.from({ length: DOTS }, () => {
    const points = new THREE.Points(geometry, material);
    const dot: RenderGlareProbeDot = { points, query: gl.createQuery(), waiting: false, seen: false };
    let asking = false;
    points.frustumCulled = false;
    points.renderOrder = renderGlareProbe_ORDER;
    points.visible = false;
    points.onBeforeRender = () => {
      asking = !dot.waiting && dot.query !== null;
      if (asking && dot.query) gl.beginQuery(gl.ANY_SAMPLES_PASSED, dot.query);
    };
    points.onAfterRender = () => {
      if (asking) gl.endQuery(gl.ANY_SAMPLES_PASSED);
      if (asking) dot.waiting = true;
      asking = false;
    };
    scene.add(points);
    return dot;
  });
  return { dots };
}

/** Each frame: reads the answers that arrived and places the dots for the next question. Returns the share of the sun seen. */
export function renderGlareProbe_update(probe: RenderGlareProbe, renderer: THREE.WebGLRenderer, camera: THREE.Camera, center: THREE.Vector3, radius: number): number {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  // Just in front of the sun's near side, so its own ball never hides the dots.
  toEye.copy(camera.position).sub(center).normalize();
  right.set(1, 0, 0).applyQuaternion(camera.quaternion);
  over.crossVectors(toEye, right).normalize();
  right.crossVectors(over, toEye);
  let seen = 0;
  probe.dots.forEach((dot, i) => {
    if (dot.waiting && dot.query && gl.getQueryParameter(dot.query, gl.QUERY_RESULT_AVAILABLE)) {
      dot.seen = !!gl.getQueryParameter(dot.query, gl.QUERY_RESULT);
      dot.waiting = false;
    }
    if (dot.seen) seen++;
    const angle = (i / (DOTS - 1)) * Math.PI * 2;
    const out = i === 0 ? 0 : radius * RING;
    dot.points.position.copy(center).addScaledVector(toEye, radius * 1.05).addScaledVector(right, Math.cos(angle) * out).addScaledVector(over, Math.sin(angle) * out);
    dot.points.visible = true;
  });
  return seen / DOTS;
}

/** No sun for this probe now (gone, or behind the camera). */
export function renderGlareProbe_hide(probe: RenderGlareProbe): void {
  for (const dot of probe.dots) {
    dot.points.visible = false;
    dot.seen = false;
  }
}
