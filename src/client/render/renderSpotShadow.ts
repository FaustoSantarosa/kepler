// @file The stand-in for shadow maps (toaster quality): a soft dark spot on the ground under everything near the viewer, so one still sees where a thing stands and how high a jump is. One draw call.
import * as THREE from 'three';
import { renderCells_floors, renderCells_ground, renderCells_typeSize } from './renderCells';
import { renderUpload_first } from './renderUpload';

interface RenderSpotShadowThing {
  id: number;
  typeKey: string;
  holder: number;
}

const MOST = 512;
/** Things farther than this from the viewer have none (world units). */
const SIGHT = 11;
/** Its radius: this share of the thing's reach sideways, between these (world units). */
const WIDE = { share: 0.95, least: 0.14, most: 4 };
/** This far over the ground; a thing this high over it has none left; one this far under it stands in a cave, out of sight. */
const LIFT = 0.04;
const HIGH = 7;
const UNDER = 0.6;
/** How dark by night and by day. */
const DARK = { night: 0.25, day: 0.5 };

let mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
/** Each thing's spot (null: none), made again only when it moved: most things never do. */
const spots = new Map<number, { at: THREE.Vector3; typeKey: string; matrix: THREE.Matrix4 | null }>();
let floors: Float32Array | null = null;
const UP = new THREE.Vector3(0, 1, 0);
const [up, place, scale, turn] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()];

/** Each frame, once things are placed. `things` null: none are shown (another quality, space). `objectOf`: a thing as placed in `parent`. */
export function renderSpotShadow_update(parent: THREE.Object3D, things: readonly RenderSpotShadowThing[] | null, objectOf: (id: number) => THREE.Object3D | undefined, viewer: THREE.Vector3 | undefined, daylight: number): void {
  if (!things || !viewer) {
    if (mesh) mesh.visible = false;
    if (!things) spots.clear();
    return;
  }
  mesh ??= renderSpotShadow_create(); // only made in this quality: the others do not even compile it
  if (mesh.parent !== parent) parent.add(mesh);
  if (spots.size > MOST * 8 || floors !== renderCells_floors()) spots.clear(); // another planet, or in or out of a cave
  floors = renderCells_floors();
  let n = 0;
  for (const thing of things) {
    if (n >= MOST) break;
    const object = thing.holder === 0 ? objectOf(thing.id) : undefined;
    if (!object || object.position.distanceToSquared(viewer) > SIGHT * SIGHT) continue;
    let spot = spots.get(thing.id);
    if (!spot || !spot.at.equals(object.position) || spot.typeKey !== thing.typeKey) {
      spot = { at: object.position.clone(), typeKey: thing.typeKey, matrix: renderSpotShadow_place(object.position, thing.typeKey) };
      spots.set(thing.id, spot);
    }
    if (spot.matrix) mesh.setMatrixAt(n++, spot.matrix);
  }
  mesh.count = n;
  mesh.visible = n > 0;
  mesh.material.uniforms.uDark.value = DARK.night + (DARK.day - DARK.night) * daylight;
  renderUpload_first(n, mesh.instanceMatrix);
}

/** Flat on the ground under `position`, smaller the higher it is; null = too high, or out of sight in a cave. */
function renderSpotShadow_place(position: THREE.Vector3, typeKey: string): THREE.Matrix4 | null {
  const ground = renderCells_ground(position);
  if (ground === null) return null;
  const high = position.length() - ground;
  if (high > HIGH || high < -UNDER) return null;
  const wide = THREE.MathUtils.clamp(renderCells_typeSize(typeKey).footprint * WIDE.share, WIDE.least, WIDE.most) * (1 - Math.max(0, high) / HIGH);
  up.copy(position).normalize();
  return new THREE.Matrix4().compose(place.copy(up).multiplyScalar(ground + LIFT), turn.setFromUnitVectors(UP, up), scale.set(wide, 1, wide));
}

function renderSpotShadow_create(): THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    uniforms: { uDark: { value: 0 } },
    vertexShader: /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uDark;
varying vec2 vAt;
void main() {
  gl_FragColor = vec4(0.0, 0.0, 0.0, uDark * (1.0 - smoothstep(0.35, 1.0, length(vAt))));
}`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const made = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), material, MOST);
  made.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  made.frustumCulled = false;
  made.renderOrder = -1; // before every other see-through thing
  made.raycast = () => {}; // never blocks the camera
  made.count = 0;
  return made;
}
