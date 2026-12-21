// @file Star trails in a warp (from when the view starts widening to 1 s before the jump ends): the star field goes into a picture that only fades, so moving stars streak.
//
// Each frame the picture fades a little (TRAIL_FADE) and the stars are drawn into it again (max blending: overdraw
// never brightens), with a line from where each star was on screen the frame before, so fast stars leave whole
// streaks, not dots; still stars leave none. When the view stops widening the trails have faded: every star is in
// its place. The picture is the scene's background (stars are always behind everything), so nothing else is
// touched. Afterwards it fades out while the normal star field shows again. Half floats: faint trails fade to zero.
import * as THREE from 'three';
import { renderStars_MAX_BLEND, renderStars_trailMaterial } from './renderStars';

/** How fast trails fade (per s: what is left after t seconds is e^(−TRAIL_FADE·t)), and the picture once trails are over. */
const TRAIL_FADE = 10;
const FADE = 4;

const LINE_VERTEX = /* glsl */ `
  attribute float end;
  attribute float rank;
  attribute float blink;
  uniform float time;
  uniform mat4 previous;
  varying float vAlpha;
  void main() {
    float twinkle = blink > 0.0 ? 0.55 + 0.45 * sin(time * blink + rank * 91.0) : 1.0;
    vAlpha = (0.35 + 0.65 * rank) * twinkle;
    gl_Position = end < 0.5 ? previous * vec4(position, 1.0) : projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LINE_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    gl_FragColor = vec4(vec3(vAlpha), 1.0);
  }
`;

const FADE_VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FADE_FRAGMENT = /* glsl */ `
  uniform float keep;
  void main() {
    gl_FragColor = vec4(0.0, 0.0, 0.0, keep);
  }
`;

let target: THREE.WebGLRenderTarget | null = null;
/** A full-screen quad that multiplies the picture by `keep`. */
let fade: THREE.Mesh | null = null;
let lines: THREE.LineSegments | null = null;
let pointsMaterial: THREE.ShaderMaterial | null = null;
/** Drawing trails now; the picture's strength (1 while drawing, fading after); the stars' screen matrix last frame. */
let drawing = false;
let strength = 0;
let hasPrevious = false;
const size = new THREE.Vector2();
const now = new THREE.Matrix4();

/** The picture's strength now (scene.backgroundIntensity while it is the background). */
export function renderStarTrails_strength(): number {
  return strength;
}

/**
 * Each frame, before the scene is drawn: `on` = trails now (a warp, while the view widens). Returns the picture to use as the
 * background (null = none: the plain background color); while `on`, the star field itself must be hidden.
 */
export function renderStarTrails_update(renderer: THREE.WebGLRenderer, stars: THREE.Points, camera: THREE.Camera, on: boolean, dt: number): THREE.Texture | null {
  if (!on) {
    drawing = false;
    strength = Math.max(0, strength - dt * FADE);
    return strength > 0 && target ? target.texture : null;
  }
  renderer.getDrawingBufferSize(size);
  if (!target || !pointsMaterial) {
    target = new THREE.WebGLRenderTarget(size.x, size.y, { depthBuffer: false, type: THREE.HalfFloatType });
    target.texture.colorSpace = THREE.SRGBColorSpace; // stars write screen values: shown as they are
    pointsMaterial = renderStars_trailMaterial(stars);
    fade = renderStarTrails_fadeQuad();
  }
  if (!lines || lines.userData.seed !== stars.userData.seed) {
    lines?.geometry.dispose();
    lines = renderStarTrails_lines(stars); // a new game's stars
    lines.userData.seed = stars.userData.seed;
  }
  const before = {
    target: renderer.getRenderTarget(), autoClear: renderer.autoClear, material: stars.material, visible: stars.visible,
    clear: renderer.getClearColor(new THREE.Color()), clearAlpha: renderer.getClearAlpha(),
  };
  if (target.width !== size.x || target.height !== size.y) {
    target.setSize(size.x, size.y);
    drawing = false;
  }
  renderer.setRenderTarget(target);
  if (!drawing) {
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, false, false);
    hasPrevious = false;
    drawing = true;
  }
  strength = 1;
  renderer.autoClear = false;
  if (fade) {
    (fade.material as THREE.ShaderMaterial).uniforms.keep.value = Math.exp(-TRAIL_FADE * Math.min(dt, 0.1));
    renderer.render(fade, camera);
  }
  camera.updateMatrixWorld();
  stars.visible = true;
  stars.material = pointsMaterial;
  renderer.render(stars, camera);
  lines.position.copy(stars.position);
  lines.quaternion.copy(stars.quaternion);
  lines.updateMatrixWorld();
  now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(lines.matrixWorld);
  const previous = (lines.material as THREE.ShaderMaterial).uniforms.previous.value as THREE.Matrix4;
  if (!hasPrevious) previous.copy(now);
  renderer.render(lines, camera);
  previous.copy(now);
  hasPrevious = true;
  stars.material = before.material;
  stars.visible = before.visible;
  renderer.autoClear = before.autoClear;
  renderer.setClearColor(before.clear, before.clearAlpha);
  renderer.setRenderTarget(before.target);
  return target.texture;
}

/** The quad that fades the picture: its colors × keep (blending: zero × new + source alpha × old), its alpha kept. */
function renderStarTrails_fadeQuad(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader: FADE_VERTEX,
    fragmentShader: FADE_FRAGMENT,
    uniforms: { keep: { value: 1 } },
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcAlphaFactor,
    // Alpha stays 1: the background is drawn with blending, a faded alpha would let the clear color through.
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  return quad;
}

/** One line per star, from where it was drawn last frame (end 0) to where it is now (end 1). */
function renderStarTrails_lines(stars: THREE.Points): THREE.LineSegments {
  const from = stars.geometry;
  const count = from.getAttribute('position').count;
  const geometry = new THREE.BufferGeometry();
  const renderStarTrails_double = (name: string, width: number) => {
    const source = from.getAttribute(name).array as Float32Array;
    const out = new Float32Array(count * 2 * width);
    for (let i = 0; i < count; i++) for (let j = 0; j < width; j++) out[i * 2 * width + j] = out[(i * 2 + 1) * width + j] = source[i * width + j];
    geometry.setAttribute(name, new THREE.BufferAttribute(out, width));
  };
  renderStarTrails_double('position', 3);
  renderStarTrails_double('rank', 1);
  renderStarTrails_double('blink', 1);
  const end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) end[i * 2 + 1] = 1;
  geometry.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: LINE_VERTEX,
    fragmentShader: LINE_FRAGMENT,
    uniforms: { time: (stars.material as THREE.ShaderMaterial).uniforms.time, previous: { value: new THREE.Matrix4() } },
    ...renderStars_MAX_BLEND,
  });
  const made = new THREE.LineSegments(geometry, material);
  made.frustumCulled = false;
  return made;
}
