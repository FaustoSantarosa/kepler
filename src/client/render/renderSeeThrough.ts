// @file Things between the camera and the followed astronaut turn see-through: part of their pixels are left out near the line of sight.
//
// The camera does not dodge trees, rocks or ships (decision 0055). A fine fixed pattern of pixels is skipped instead of
// blending: it needs no sorting, works on instanced things and shared materials, and follows the line smoothly as it
// sweeps over a thing. Low graphics quality gives it up (renderQuality 'seeThrough'): its materials then use the plain
// shader and renderPopOut hides what is in the way. The ground is not in it (the camera moves for cliffs), and shadows stay whole.
// The astronaut itself, with what it holds, goes the same way when the camera is almost at it or inside it (rock pushed it in).
import * as THREE from 'three';
import { renderQuality_on } from './renderQuality';

/** Where the line of sight ends: the astronaut's middle above its feet (world units). */
const MIDDLE = 0.7;
/** Around the line (world units): see-through up to `inner`, solid from `outer` on. */
const REACH = { inner: 0.9, outer: 1.9 };
/** Only what is this much nearer than the astronaut (from … fully), so it, what it holds and what it stands by stay solid. */
const BEFORE = { from: 0.6, full: 1.1 };
/** Share of the pixels left at the most see-through. */
const LEFT = 0.13;
/** Whatever is this close to the camera goes too, wherever it is (inside a tree's crown or the ship): nothing left … solid. */
const CLOSE = { none: 1.6, solid: 3.4 };
/** The astronaut itself, by the camera's distance to its body's axis (which runs between these heights over its feet): nothing left … solid. The ducked camera (1.7 away) must see it whole. */
const OWN = { none: 0.9, solid: 1.5, low: 0.3, high: 1.2 };
/** What counts as the astronaut: all this near its middle (with what it holds) … nothing. */
const OWN_REACH = { inner: 1.1, outer: 1.5 };

/** The astronaut's middle in the camera's space (w: 0 off, 1 on … 2 with the astronaut itself gone), shared by every material. */
const target = { value: new THREE.Vector4(0, 0, -1, 0) };
/** The same for clouds: also on aboard the landed ship, which they must not cover either. */
const cloudTarget = { value: new THREE.Vector4(0, 0, -1, 0) };
/** Every material that can, and whether they do now. */
const materials = new Set<THREE.Material>();
let on = true;
/** The line of sight this frame (scene space); null = nothing followed on the ground. */
let sight: RenderSeeThroughSight | null = null;
let cloudSight: RenderSeeThroughSight | null = null;
const middle = new THREE.Vector3();
const turn = new THREE.Quaternion();

export interface RenderSeeThroughSight {
  camera: THREE.Vector3;
  feet: THREE.Vector3;
  /** How much the astronaut itself goes, the camera being this near it: 0 solid … 1 gone. */
  own: number;
}

/** Where a material's shader takes the see-through pieces: after these lines; `place`: the point in the camera's space. */
interface RenderSeeThroughMarks {
  vertexHead: string;
  vertexEnd: string;
  place: string;
  fragmentHead: string;
  fragmentStart: string;
}

/** three.js's own materials. */
const MARKS: RenderSeeThroughMarks = {
  vertexHead: '#include <common>', vertexEnd: '#include <project_vertex>', place: 'mvPosition.xyz', fragmentHead: '#include <common>', fragmentStart: '#include <clipping_planes_fragment>',
};

/** Each frame, once the camera stands: the followed thing's place (scene space; its feet), or null for none (space, overview). `ship`: it is the landed ship itself, which only clouds make way for. */
export function renderSeeThrough_set(camera: THREE.Camera, feet: THREE.Vector3 | null, ship = false): void {
  renderSeeThrough_use(renderQuality_on('seeThrough'));
  if (!feet) {
    sight = cloudSight = null;
    target.value.w = cloudTarget.value.w = 0;
    return;
  }
  cloudSight ??= { camera: new THREE.Vector3(), feet: new THREE.Vector3(), own: 0 };
  cloudSight.camera.copy(camera.position);
  cloudSight.feet.copy(feet);
  sight = ship ? null : cloudSight;
  cloudSight.own = ship ? 0 : renderSeeThrough_own(camera.position, feet);
  middle.copy(feet).setLength(feet.length() + MIDDLE).sub(camera.position).applyQuaternion(turn.copy(camera.quaternion).invert());
  cloudTarget.value.set(middle.x, middle.y, middle.z, 1);
  target.value.set(middle.x, middle.y, middle.z, ship ? 0 : 1 + cloudSight.own);
}

/** How much the astronaut itself goes (0 … 1), by the camera's distance to its body's axis. */
function renderSeeThrough_own(camera: THREE.Vector3, feet: THREE.Vector3): number {
  const foot = feet.length();
  const height = THREE.MathUtils.clamp(camera.dot(feet) / foot - foot, OWN.low, OWN.high);
  return 1 - THREE.MathUtils.smoothstep(middle.copy(feet).setLength(foot + height).distanceTo(camera), OWN.none, OWN.solid);
}

/** Where the camera and the followed astronaut's feet were when last set (scene space), or null. */
export const renderSeeThrough_sight = (): RenderSeeThroughSight | null => sight;
/** The same for clouds (aboard the landed ship: the ship's place). */
export const renderSeeThrough_cloudSight = (): RenderSeeThroughSight | null => cloudSight;

export const renderSeeThrough_isOn = (): boolean => on;

/** Switches all materials to the see-through shader or the plain one (also by renderWarm, to make both ready). */
export function renderSeeThrough_use(next: boolean): void {
  if (next === on) return;
  on = next;
  for (const material of materials) material.needsUpdate = true;
}

/** Lets a cloud's material turn see-through; `marks` for a shader of its own. As renderSeeThrough_add. */
export function renderSeeThrough_addCloud<T extends THREE.Material>(material: T, marks: RenderSeeThroughMarks = MARKS): T {
  return renderSeeThrough_add(material, marks, cloudTarget);
}

/** Lets a material turn see-through; returns it. Call once, before it is first drawn. */
export function renderSeeThrough_add<T extends THREE.Material>(material: T, marks: RenderSeeThroughMarks = MARKS, toward = target): T {
  material.onBeforeCompile = (shader) => {
    // In the plain shader too: three.js keeps the uniforms of the version compiled last, whichever it draws with.
    shader.uniforms.seeThroughTarget = toward;
    if (!on) return;
    shader.vertexShader = shader.vertexShader
      .replace(marks.vertexHead, `${marks.vertexHead}\nvarying vec3 vSeeThrough;`)
      .replace(marks.vertexEnd, `${marks.vertexEnd}\nvSeeThrough = ${marks.place};`);
    shader.fragmentShader = shader.fragmentShader
      .replace(marks.fragmentHead, `${marks.fragmentHead}\nvarying vec3 vSeeThrough;\nuniform vec4 seeThroughTarget;`)
      .replace(marks.fragmentStart, `${marks.fragmentStart}
if (seeThroughTarget.w > 0.5) {
  float sightLength = length(seeThroughTarget.xyz);
  vec3 sight = seeThroughTarget.xyz / sightLength;
  float along = dot(vSeeThrough, sight);
  float off = length(vSeeThrough - sight * clamp(along, 0.0, sightLength));
  float before = smoothstep(${BEFORE.from.toFixed(2)}, ${BEFORE.full.toFixed(2)}, sightLength - along);
  float hiding = (1.0 - smoothstep(${REACH.inner.toFixed(2)}, ${REACH.outer.toFixed(2)}, off)) * before;
  float close = (1.0 - smoothstep(${CLOSE.none.toFixed(2)}, ${CLOSE.solid.toFixed(2)}, length(vSeeThrough))) * before;
  float own = (1.0 - smoothstep(${OWN_REACH.inner.toFixed(2)}, ${OWN_REACH.outer.toFixed(2)}, length(vSeeThrough - seeThroughTarget.xyz))) * (seeThroughTarget.w - 1.0);
  float keep = mix(1.0, ${LEFT.toFixed(2)}, hiding) * (1.0 - close) * (1.0 - own);
  // Interleaved gradient noise: an even, fine pattern.
  if (keep < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= keep) discard;
}`);
  };
  material.customProgramCacheKey = () => (on ? 'seeThrough' : 'seeThroughOff');
  materials.add(material);
  return material;
}
