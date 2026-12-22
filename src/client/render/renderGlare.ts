// @file Sun glare: see-through shapes (glow, rays, spikes, streaks, ghosts) drawn flat over the finished picture wherever a sun is in view.
//
// Fake on purpose: nothing is blurred or read back from the picture (no bloom). Each element of
// renderGlare.config.json (tuned in the glare lab) is one shape on the line from the sun through the middle of the
// screen. It fades as the sun is hidden and is gone once its middle is (renderGlareProbe) or leaves the screen. All shapes of all suns: one draw.
import * as THREE from 'three';
import config from './renderGlare.config.json';
import type { RenderGlareProbe } from './renderGlareProbe';
import { renderGlareProbe_create, renderGlareProbe_hide, renderGlareProbe_ORDER, renderGlareProbe_update } from './renderGlareProbe';
import { renderGlareShader_material, renderGlareShader_SHAPES } from './renderGlareShader';

export interface RenderGlareElement {
  /** Only for people. */
  name: string;
  /** disc; polygon; star (thin spikes: 2 sides = a streak); rays (uneven, like light through lashes). */
  shape: (typeof renderGlareShader_SHAPES)[number];
  /** Where: 0 on the sun, 1 the middle of the screen, 2 the opposite side (more: beyond). */
  at: number;
  /** Radius, in screen heights, plus this many times the sun's own radius as seen. */
  size: number;
  sunSize: number;
  /** Corners, spikes or rays (not for discs). */
  sides: number;
  /** Disc, polygon: 0 filled, else the outline's half width. Star: a spike's half width at its root. Rays: share of its wedge a ray fills. Share of the radius. */
  width: number;
  /** 0 hard edge … 1 fades all the way in from the edge. */
  softness: number;
  /** Degrees; with follow 1, counted from the line to the middle of the screen, so it turns as the sun moves. */
  turn: number;
  follow: number;
  color: string;
  /** 0 its own color … 1 the sun's. */
  sunTint: number;
  opacity: number;
  /** 0 covers what is behind, like paint … 1 only adds light. */
  add: number;
  /** Red and blue edges pulled apart (share of the radius; 0 none). */
  fringe: number;
}

export interface RenderGlareLook {
  /** Every element's opacity, times this (0 = no glare). */
  strength: number;
  /** The glare fades over this far from the screen's edge (0…1 = the middle). */
  edgeFade: number;
  /** How long it takes to come and go as the sun is uncovered or hidden. */
  fadeSeconds: number;
  elements: RenderGlareElement[];
}

/** A drawn sun, in the scene's frame. */
export interface RenderGlareSun {
  position: readonly [number, number, number];
  radius: number;
  color: number;
}

/** Suns with glare at once, and shapes in all (more are not drawn). */
const MAX_SUNS = 3;
const MAX_SHAPES = 120;

let look = config as RenderGlareLook;
let quads: THREE.Mesh<THREE.InstancedBufferGeometry> | null = null;
let probes: RenderGlareProbe[] = [];
/** How much of each sun shows now, 0…1 (eased). */
const shown = new Array<number>(MAX_SUNS).fill(0);
const center = new THREE.Vector3();
const point = new THREE.Vector3();
const color = new THREE.Color();
const sunColor = new THREE.Color();

/** Another look at once (the glare lab). */
export function renderGlare_setLook(next: RenderGlareLook): void {
  look = next;
}

function renderGlare_create(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.Mesh<THREE.InstancedBufferGeometry> {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size] of [['aPlace', 4], ['aShape', 4], ['aLight', 4], ['aMore', 3]] as const) {
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(MAX_SHAPES * size), size).setUsage(THREE.DynamicDrawUsage));
  }
  const mesh = new THREE.Mesh(geometry, renderGlareShader_material());
  mesh.name = 'glare';
  mesh.frustumCulled = false;
  mesh.renderOrder = renderGlareProbe_ORDER + 1;
  probes = Array.from({ length: MAX_SUNS }, () => renderGlareProbe_create(renderer, scene));
  scene.add(mesh);
  return mesh;
}

/** Each frame, once the camera is placed and before the scene is drawn: the glare of these suns. */
export function renderGlare_update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, suns: readonly RenderGlareSun[], dt: number): void {
  quads ??= renderGlare_create(renderer, scene);
  camera.updateMatrixWorld();
  let count = 0;
  probes.forEach((probe, i) => {
    const sun = suns[i];
    const strength = sun ? renderGlare_strength(probe, i, renderer, camera, sun, dt) : 0;
    if (!sun) renderGlareProbe_hide(probe);
    if (!sun) shown[i] = 0;
    if (sun && strength > 0.002) count = renderGlare_place(camera, sun, strength, count);
  });
  quads.visible = count > 0;
  quads.geometry.instanceCount = count;
  if (count > 0) for (const name of ['aPlace', 'aShape', 'aLight', 'aMore']) quads.geometry.getAttribute(name).needsUpdate = true;
}

/** How strong a sun's glare is now; leaves its place on the screen (-1…1) in `point`. */
function renderGlare_strength(probe: RenderGlareProbe, i: number, renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, sun: RenderGlareSun, dt: number): number {
  center.set(...(sun.position as [number, number, number]));
  const ahead = point.copy(center).applyMatrix4(camera.matrixWorldInverse).z < 0;
  point.applyMatrix4(camera.projectionMatrix);
  const inside = 1 - Math.max(Math.abs(point.x), Math.abs(point.y));
  if (!ahead || inside <= 0 || look.strength <= 0) {
    renderGlareProbe_hide(probe);
    shown[i] = 0;
    return 0;
  }
  const seen = renderGlareProbe_update(probe, renderer, camera, center, sun.radius);
  shown[i] += (seen - shown[i]) * (1 - Math.exp(-dt / Math.max(look.fadeSeconds, 0.001)));
  return look.strength * shown[i] * THREE.MathUtils.smoothstep(inside, 0, Math.max(look.edgeFade, 0.001));
}

/** Writes one sun's shapes from `count` on; returns the new count. */
function renderGlare_place(camera: THREE.PerspectiveCamera, sun: RenderGlareSun, strength: number, count: number): number {
  const attributes = (quads as THREE.Mesh<THREE.InstancedBufferGeometry>).geometry;
  const away = center.distanceTo(camera.position);
  // The sun's radius as seen, in screen heights.
  const apparent = sun.radius / Math.max(away, 0.001) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / 2;
  const toMiddle = Math.atan2(-point.y, -point.x * camera.aspect);
  for (const e of look.elements) {
    if (count >= MAX_SHAPES) break;
    if (e.opacity <= 0) continue;
    const half = (e.size + e.sunSize * apparent) * 2;
    const turn = THREE.MathUtils.degToRad(e.turn) + (e.follow ? toMiddle : 0);
    // Blended as the screen shows them (like the stars' picture), so the colors are screen values.
    color.set(e.color).lerp(sunColor.set(sun.color), e.sunTint).convertLinearToSRGB();
    attributes.getAttribute('aPlace').setXYZW(count, point.x * (1 - e.at), point.y * (1 - e.at), half / camera.aspect, half);
    attributes.getAttribute('aShape').setXYZW(count, Math.max(0, renderGlareShader_SHAPES.indexOf(e.shape)), e.sides, e.width, e.softness);
    attributes.getAttribute('aLight').setXYZW(count, color.r, color.g, color.b, e.opacity * strength);
    attributes.getAttribute('aMore').setXYZ(count, turn, e.add, Math.min(0.5, Math.max(0, e.fringe)));
    count++;
  }
  return count;
}
