// @file Star trails in a warp (from when the view starts widening to 1 s before the jump ends): the star field goes into a picture that only fades, so moving stars streak.
//
// Each frame the picture fades a little (TRAIL_FADE) and the stars are drawn into it again (max blending: overdraw
// never brightens), with a line from where each star was on screen the frame before, so fast stars leave whole
// streaks, not dots; still stars leave none. When the view stops widening the trails have faded: every star is in
// its place. The picture is the scene's background (stars are always behind everything), so nothing else is
// touched. It fades to the background color, never past it, so the sky behind the stars keeps one color all along;
// afterwards the last trails fade out while the normal star field shows again. Half floats: faint trails fade out fully.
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
  uniform vec3 base;
  void main() {
    gl_FragColor = vec4(base * (1.0 - keep), keep);
  }
`;

let target: THREE.WebGLRenderTarget | null = null;
/** A full-screen quad that fades the picture toward the background color (`keep` = what is left of the trails). */
let fade: THREE.Mesh | null = null;
let lines: THREE.LineSegments | null = null;
let pointsMaterial: THREE.ShaderMaterial | null = null;
/** Drawing trails now; how much of the trails is left (1 while drawing, fading after); the stars' screen matrix last frame. */
let drawing = false;
let strength = 0;
let hasPrevious = false;
const size = new THREE.Vector2();
const now = new THREE.Matrix4();

/**
 * Each frame, before the scene is drawn: `on` = trails now (a warp, while the view widens). Returns the picture to use as the
 * background (null = none: the plain background color `base`); while `on`, the star field itself must be hidden.
 */
export function renderStarTrails_update(renderer: THREE.WebGLRenderer, stars: THREE.Points, camera: THREE.Camera, on: boolean, dt: number, base: THREE.Color): THREE.Texture | null {
  if (!on) {
    drawing = false;
    strength = Math.max(0, strength - dt * FADE);
    if (strength <= 0 || !target || !fade) return null;
    const shown = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear };
    renderer.setRenderTarget(target);
    renderer.autoClear = false;
    renderStarTrails_fade(renderer, camera, FADE, dt, base);
    renderer.autoClear = shown.autoClear;
    renderer.setRenderTarget(shown.target);
    return target.texture;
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
  };
  if (target.width !== size.x || target.height !== size.y) {
    target.setSize(size.x, size.y);
    drawing = false;
  }
  renderer.setRenderTarget(target);
  if (!drawing) {
    const clear = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 1); // for its alpha: the fade below keeps it
    renderer.clear(true, false, false);
    renderer.setClearColor(clear, alpha);
    hasPrevious = false;
  }
  strength = 1;
  renderer.autoClear = false;
  // The first frame keeps nothing of the old picture: the plain background color.
  renderStarTrails_fade(renderer, camera, drawing ? TRAIL_FADE : Infinity, dt, base);
  drawing = true;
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
  renderer.setRenderTarget(before.target);
  return target.texture;
}

/** Fades the picture (the current render target) toward `base`, at `rate` per s (Infinity = all of it). */
function renderStarTrails_fade(renderer: THREE.WebGLRenderer, camera: THREE.Camera, rate: number, dt: number, base: THREE.Color): void {
  if (!fade) return;
  const u = (fade.material as THREE.ShaderMaterial).uniforms;
  u.keep.value = rate === Infinity ? 0 : Math.exp(-rate * Math.min(dt, 0.1));
  (u.base.value as THREE.Color).copy(base);
  renderer.render(fade, camera);
}

/** The quad that fades the picture: old × keep + base × (1 − keep) (blending: one × new + source alpha × old), its alpha kept. */
function renderStarTrails_fadeQuad(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader: FADE_VERTEX,
    fragmentShader: FADE_FRAGMENT,
    uniforms: { keep: { value: 1 }, base: { value: new THREE.Color() } },
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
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
