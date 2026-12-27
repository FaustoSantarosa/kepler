// @file The light stand-in for see-through things (renderSeeThrough) when graphics quality gives them up: whatever covers the followed astronaut is not drawn at all.
//
// A few rays from the camera to the astronaut, a few times a second, on the things' real shapes. A thing goes when it
// covers a good part of the astronaut and comes back only once it has been clear of it for a moment, so nothing flickers.
// Its shadow goes with it. Only drawing: the thing is still there for the game. Astronauts and held things always show,
// but for the followed one when the camera is almost at it or inside it.
import * as THREE from 'three';
import { renderBatches_shape } from './renderBatches';
import { type RenderSeeThroughSight, renderSeeThrough_cloudSight, renderSeeThrough_isOn, renderSeeThrough_sight } from './renderSeeThrough';

/** A drawn thing, as much as this needs (renderThings' entries). */
export interface RenderPopOutThing {
  object: THREE.Object3D;
  typeKey: string;
  instanced: boolean;
  dirty: boolean;
  thing: { id: number; typeKey: string; holder: number };
}

/** Seconds between looks, and how long a thing must be out of the way before it shows again. */
const EVERY = 0.1;
const BACK = 0.4;
/** Points on the astronaut the rays go to: height over its feet and sideways (world units). Covering this many hides a thing. */
const POINTS = [[1.25, 0], [0.75, 0], [0.25, 0], [0.8, 0.35], [0.8, -0.35]];
const COVERS = 2;
/** The rays stop this short of the astronaut: what it stands by is not in the way. */
const SHORT = 0.6;
/** Things farther than this from the line are not looked at (the largest thing's reach, world units). */
const REACH = 12;

/** Clouds stay this far from the camera, and from the line of sight at the astronaut's end (world units). */
const CLOUD_ROOM = { camera: 1.6, astronaut: 0.9 };

/** The followed astronaut goes when it would be this much see-through, and comes back under `back` (renderSeeThrough's `own`). */
const OWN = { gone: 0.6, back: 0.2 };
/** It stands this near the sight's feet (world units). */
const OWN_NEAR = 0.5;
/** Its meshes wait in this layer, which no camera draws. Not `visible`: its lamp must go on shining. */
const OWN_LAYER = 31;

/** Its meshes (and those of what it holds) not drawn now. */
const ownHidden: THREE.Object3D[] = [];
/** Hidden things and the seconds each has been clear of the astronaut. */
const hidden = new Map<THREE.Object3D, number>();
let sinceLook = 0;
const rays = POINTS.map(() => new THREE.Raycaster());
const target = new THREE.Vector3();
const up = new THREE.Vector3();
const side = new THREE.Vector3();
const probe = new THREE.Mesh();
const hits: THREE.Intersection[] = [];

/** Each frame, once things are placed (the camera as it stood last frame). Returns the instanced things to draw. */
export function renderPopOut_update<T extends RenderPopOutThing>(things: readonly T[], dt: number): T[] {
  const sight = renderSeeThrough_isOn() ? null : renderSeeThrough_sight();
  renderPopOut_own(things, sight);
  sinceLook += dt;
  if (!sight) {
    for (const object of hidden.keys()) object.visible = true;
    hidden.clear();
  } else if (sinceLook >= EVERY) {
    renderPopOut_look(things, sight.camera, sight.feet, sinceLook);
    sinceLook = 0;
  }
  return things.filter((t) => {
    if (!t.instanced) return false;
    if (!hidden.has(t.object)) return true;
    if (t.dirty) (t.object.updateMatrix(), t.object.updateMatrixWorld()); // moving while hidden: the rays and bubbles read it
    return false;
  });
}

/** The followed astronaut and what it holds: not drawn while the camera is almost at it or inside it. */
function renderPopOut_own(things: readonly RenderPopOutThing[], sight: RenderSeeThroughSight | null): void {
  const gone = !!sight && sight.own > (ownHidden.length > 0 ? OWN.back : OWN.gone);
  for (const object of ownHidden) object.layers.set(0);
  ownHidden.length = 0;
  if (!gone) return;
  const own = things.find(({ thing, object }) => thing.typeKey === 'astronaut' && object.position.distanceTo(sight.feet) < OWN_NEAR);
  if (!own) return;
  for (const { object, thing } of things) {
    if (thing !== own.thing && thing.holder !== own.thing.id) continue;
    object.traverse((o) => {
      if ((o as THREE.Light).isLight) return;
      o.layers.set(OWN_LAYER);
      ownHidden.push(o);
    });
  }
}

/** The line of sight for the clouds: from the camera (w 1: clouds shrink out of its way, 0: not) to the astronaut. */
export const renderPopOut_CLOUD_UNIFORMS = { popOutEye: { value: new THREE.Vector4() }, popOutTo: { value: new THREE.Vector3(0, 1, 0) } };

/**
 * Vertex shader piece: popOutRoom(a puff's middle, its radius) = how much of it is drawn, 0 ... 1. It shrinks as it nears
 * the line of sight, so its side never reaches it (no popping, no rays). 1 while clouds turn see-through instead.
 */
export const renderPopOut_CLOUD_GLSL = /* glsl */ `
uniform vec4 popOutEye;
uniform vec3 popOutTo;
float popOutRoom(vec3 at, float r) {
  if (popOutEye.w < 0.5) return 1.0;
  vec3 away = at - popOutEye.xyz;
  float along = clamp(dot(away, popOutTo) / dot(popOutTo, popOutTo), 0.0, 1.0);
  float room = mix(${CLOUD_ROOM.camera.toFixed(2)}, ${CLOUD_ROOM.astronaut.toFixed(2)}, along);
  return clamp((length(away - popOutTo * along) - room) / max(r, 1e-4), 0.0, 1.0);
}
`;

/** Each frame, before the clouds. */
export function renderPopOut_clouds(): void {
  const { popOutEye, popOutTo } = renderPopOut_CLOUD_UNIFORMS;
  const sight = renderSeeThrough_isOn() ? null : renderSeeThrough_cloudSight();
  popOutEye.value.w = sight ? 1 : 0;
  if (!sight) return;
  popOutEye.value.set(sight.camera.x, sight.camera.y, sight.camera.z, 1);
  popOutTo.value.copy(sight.feet).setLength(sight.feet.length() + POINTS[1][0]).sub(sight.camera);
}

function renderPopOut_look(things: readonly RenderPopOutThing[], camera: THREE.Vector3, feet: THREE.Vector3, seconds: number): void {
  up.copy(feet).normalize();
  side.subVectors(feet, camera).cross(up).normalize();
  POINTS.forEach(([height, aside], i) => {
    target.copy(feet).addScaledVector(up, height).addScaledVector(side, aside).sub(camera);
    rays[i].far = Math.max(0, target.length() - SHORT);
    rays[i].set(camera, target.normalize());
  });
  const near = (camera.distanceTo(feet) + REACH) ** 2;
  const seen = new Set<THREE.Object3D>();
  for (const { object, typeKey, instanced, thing } of things) {
    if (thing.holder !== 0 || thing.typeKey === 'astronaut') continue;
    if (object.position.distanceToSquared(camera) > near) continue;
    const was = hidden.get(object);
    const covered = renderPopOut_covers(object, instanced ? typeKey : null, was === undefined ? COVERS : 1);
    if (covered) hidden.set(object, 0);
    else if (was !== undefined && was + seconds < BACK) hidden.set(object, was + seconds);
    else continue;
    seen.add(object);
    if (!instanced) object.visible = false;
  }
  for (const object of hidden.keys()) {
    if (seen.has(object)) continue;
    object.visible = true;
    hidden.delete(object);
  }
}

/** Do at least `needed` rays hit the thing? `typeKey`: its type's shared shape (instanced), else null: its own meshes. */
function renderPopOut_covers(object: THREE.Object3D, typeKey: string | null, needed: number): boolean {
  let count = 0;
  for (let i = 0; i < rays.length && count + rays.length - i >= needed; i++) {
    hits.length = 0;
    if (typeKey === null) {
      object.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (hits.length === 0 && mesh.isMesh && !renderPopOut_clear(mesh.material)) mesh.raycast(rays[i], hits);
      });
    } else {
      for (const part of renderBatches_shape(typeKey)) {
        if (hits.length > 0) break;
        if (renderPopOut_clear(part.material)) continue;
        probe.geometry = part.geometry;
        probe.material = part.material;
        probe.matrixWorld.multiplyMatrices(object.matrix, part.matrix);
        probe.raycast(rays[i], hits);
      }
    }
    if (hits.length > 0 && ++count >= needed) return true;
  }
  return false;
}

/** Glass and glows cover nothing. */
const renderPopOut_clear = (material: THREE.Material | THREE.Material[]): boolean => (Array.isArray(material) ? material : [material]).every((m) => m.transparent);
