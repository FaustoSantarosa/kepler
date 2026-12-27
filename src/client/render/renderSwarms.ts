// @file Insect swarms near the viewer: specks of flat faces dancing round each swarm's center, parting around the viewer.
//
// The centers come from the game (gameSwarms, the same for everyone); the dance is drawing only. A planet has one insect
// kind at most: one model (a whole swarm), one instance per swarm, one draw call. The vertex shader moves every insect,
// so JavaScript only writes the near swarms' centers, once per game tick (decision 0057).
import * as THREE from 'three';
import { renderBiota_drawn, renderBiota_set } from './renderBiota';
import { renderUpload_first } from './renderUpload';

export interface RenderSwarmsKind {
  /** How many insects a swarm has, how far they spread, and how big each is (world units). */
  count: number;
  spread: number;
  size: number;
  hue: number;
  /** Flat faces per insect, 1..4. */
  faces: number;
  /** Awake by day, by night, or always: the others fade away. */
  hours: 'day' | 'night' | 'always';
}

export interface RenderSwarmsNow {
  kind: RenderSwarmsKind;
  /** Changes when the centers do. */
  tick: number;
  /** x, y, z of every swarm's middle, in the planet's frame (world units). */
  centers: Float32Array;
}

/** Room in the model: insects per swarm, and swarms drawn at once. */
const MOST_INSECTS = 45;
const MOST_SWARMS = 32;
/** Two pairs of flat triangles, wings spread. */
const FACES = 4;
/** Swarms farther than this from the viewer are not drawn; over the last stretch their insects shrink to nothing. */
const SIGHT = 8;
const SIGHT_FADE = 2;
/** They keep this far from the viewer's body. */
const PART = 0.8;
/** Every turn and wobble below repeats after this long (s): the time starts over with no jump, so it never grows too big for the shader. */
const PERIOD = 400 * Math.PI;

const VERTEX_HEAD = /* glsl */ `
attribute float insect;
uniform float uTime;
uniform float uSpread;
uniform float uPhase;
uniform vec3 uSize;
uniform vec3 uViewer;
uniform float uSight;
mat3 swarmTurn(vec3 a) {
  vec3 c = cos(a);
  vec3 s = sin(a);
  return mat3(1.0, 0.0, 0.0, 0.0, c.x, s.x, 0.0, -s.x, c.x)
    * mat3(c.y, 0.0, -s.y, 0.0, 1.0, 0.0, s.y, 0.0, c.y)
    * mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0);
}`;

const VERTEX_NORMAL = /* glsl */ `
float phase = insect * 2.399 + uPhase;
mat3 turn = swarmTurn(vec3(uTime * 3.0 + phase, phase, sin(uTime * 40.0 + phase) * 0.5));
vec3 objectNormal = turn * normalize(normal / uSize);`;

const VERTEX_PLACE = /* glsl */ `
float fast = 1.2 + mod(insect * 7.0, 5.0) * 0.35;
vec3 at = vec3(sin(uTime * fast + phase), sin(uTime * fast * 1.3 + phase * 1.7), cos(uTime * fast * 0.8 + phase * 2.3))
  * uSpread * (0.35 + 0.65 * fract(insect * 0.618));
vec3 away = instanceMatrix[3].xyz + at - uViewer;
float gap = length(away);
if (gap < ${PART.toFixed(2)} && gap > 1e-4) at += away * ((${PART.toFixed(2)} - gap) / gap);
float near = clamp((uSight - distance(instanceMatrix[3].xyz, uViewer)) / ${SIGHT_FADE.toFixed(1)}, 0.0, 1.0);
vec3 transformed = at + turn * (position * uSize * near);`;

type RenderSwarmsUniforms = ReturnType<typeof renderSwarms_uniforms>;
type RenderSwarmsMaterial = THREE.MeshLambertMaterial;

let mesh: THREE.InstancedMesh<THREE.BufferGeometry, RenderSwarmsMaterial> | null = null;
const uniforms = renderSwarms_uniforms(SIGHT);
let shownKind: RenderSwarmsKind | null = null;
let shownTick = -1;
const work = new THREE.Matrix4();
const middle = new THREE.Vector3();

export function renderSwarms_init(parent: THREE.Object3D): void {
  mesh = new THREE.InstancedMesh(renderSwarms_model(), renderSwarms_material(uniforms), MOST_SWARMS);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  shownKind = null;
  parent.add(mesh);
}

/** `viewer`: the followed thing in the planet's frame (none, or in a cave: nothing drawn). `daylight` 0 night … 1 day there. */
export function renderSwarms_update(now: RenderSwarmsNow | null, viewer: THREE.Vector3 | null, daylight: number, dt: number): void {
  if (!mesh) return;
  uniforms.uTime.value = (uniforms.uTime.value + dt) % PERIOD;
  const kind = now?.kind ?? null;
  if (kind !== shownKind) {
    shownKind = kind;
    shownTick = -1;
    if (kind) renderSwarms_look(uniforms, mesh.material, kind);
    renderBiota_set({ key: 'swarm', family: 'swarm', triangles: (kind?.count ?? 0) * FACES, draws: 1, shadow: false, total: now ? now.centers.length / 3 : 0, drawn: 0 });
  }
  const awake = !kind ? 0 : kind.hours === 'always' ? 1 : kind.hours === 'day' ? daylight : 1 - daylight;
  const insects = kind ? Math.min(MOST_INSECTS, Math.round(kind.count * Math.min(1, awake * 2))) : 0;
  if (!now || !viewer || insects === 0) {
    mesh.visible = false;
    renderBiota_drawn('swarm', 0);
    return;
  }
  uniforms.uViewer.value.copy(viewer);
  mesh.geometry.setDrawRange(0, insects * FACES * 3);
  if (now.tick !== shownTick) {
    shownTick = now.tick;
    renderSwarms_place(mesh, now.centers, viewer);
  }
  mesh.visible = mesh.count > 0;
  renderBiota_drawn('swarm', mesh.count);
}

/** Writes the centers of the swarms in sight. */
function renderSwarms_place(into: THREE.InstancedMesh, centers: Float32Array, viewer: THREE.Vector3): void {
  let n = 0;
  for (let i = 0; i < centers.length && n < MOST_SWARMS; i += 3) {
    if (middle.fromArray(centers, i).distanceToSquared(viewer) <= SIGHT * SIGHT) into.setMatrixAt(n++, work.makeTranslation(middle));
  }
  into.count = n;
  renderUpload_first(n, into.instanceMatrix);
}

function renderSwarms_uniforms(sight: number) {
  return { uTime: { value: 0 }, uSpread: { value: 1 }, uPhase: { value: 0 }, uSize: { value: new THREE.Vector3(1, 1, 1) }, uViewer: { value: new THREE.Vector3(1e6, 0, 0) }, uSight: { value: sight } };
}

/** Sets a kind's numbers; `scale` times the insects' size. */
function renderSwarms_look(into: RenderSwarmsUniforms, material: RenderSwarmsMaterial, kind: RenderSwarmsKind, scale = 1): void {
  into.uSpread.value = kind.spread;
  into.uPhase.value = kind.hue;
  // Fewer faces: a thinner insect.
  into.uSize.value.set(kind.size, kind.size, kind.size * (kind.faces / FACES)).multiplyScalar(scale);
  material.color.setHSL(kind.hue / 360, 0.6, 0.45);
}

function renderSwarms_material(from: RenderSwarmsUniforms): RenderSwarmsMaterial {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, from);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX_HEAD}`)
      .replace('#include <beginnormal_vertex>', VERTEX_NORMAL)
      .replace('#include <begin_vertex>', VERTEX_PLACE);
  };
  material.customProgramCacheKey = () => 'swarms';
  return material;
}

/** A whole swarm at rest: every insect's wings at the origin, each vertex knowing its insect's number (the shader does the rest). */
function renderSwarms_model(): THREE.BufferGeometry {
  const renderSwarms_wing = (x: number, z: number): number[] => [0, 0, 0, x, 0.35, z, x * 0.7, 0.1, z + 0.6];
  const wings = [...renderSwarms_wing(1, 0.2), ...renderSwarms_wing(-1, 0.2), ...renderSwarms_wing(0.8, -0.8), ...renderSwarms_wing(-0.8, -0.8)];
  const insects = Array.from({ length: MOST_INSECTS }, (_, i) => i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(insects.flatMap(() => wings), 3));
  g.setAttribute('insect', new THREE.Float32BufferAttribute(insects.flatMap((i) => new Array<number>(FACES * 3).fill(i)), 1));
  g.computeVertexNormals();
  return g;
}

/** One still swarm of a kind, centered on the origin (the story lab's Models view): its insects frozen mid-dance, `scale` times their size. */
export function renderSwarms_specimen(kind: RenderSwarmsKind, scale = 1): THREE.Group {
  const still = renderSwarms_uniforms(1e9); // seen from any distance
  const material = renderSwarms_material(still);
  renderSwarms_look(still, material, kind, scale);
  const geometry = renderSwarms_model();
  geometry.setDrawRange(0, Math.min(MOST_INSECTS, kind.count) * FACES * 3);
  geometry.boundingBox = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3().setScalar(2 * (kind.spread + kind.size * scale)));
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
  const one = new THREE.InstancedMesh(geometry, material, 1);
  one.setMatrixAt(0, work.identity());
  one.name = 'insects';
  const group = new THREE.Group();
  group.add(one);
  return group;
}
