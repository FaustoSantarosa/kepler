// @file All of one body's clouds as one instanced object: one instance = a whole cloud, its puffs placed by the shader (decision 0061).
//
// JavaScript writes a cloud's shape once (each puff's place and radius, when it appears) and then a dozen numbers a frame
// (where, turned how, how grown, its color); the vertex shader works out every puff, for the picture and for the shadow
// map alike. A cloud throwing a bolt glows in the bolt's color, in the same draw. Clouds make way for the view:
// see-through (renderSeeThrough) or, in low quality, puffs shrinking (renderPopOut). The light is renderClouds'.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RenderCloudsCloud } from './renderClouds';
import { renderClouds_CONFIG, renderClouds_GAS_FRAGMENT, renderClouds_UNIFORMS } from './renderClouds';
import { renderPopOut_CLOUD_GLSL, renderPopOut_CLOUD_UNIFORMS } from './renderPopOut';
import { renderQuality_on } from './renderQuality';
import { renderSeeThrough_addCloud } from './renderSeeThrough';
import { renderUpload_first } from './renderUpload';

/** Most puffs a cloud can have (each is an attribute), and clouds on one body. */
export const renderCloudsField_PUFFS = 8;
const MOST = 128;
/** Sphere detail of each puff (2 = 320 triangles), and in toaster quality (80): the model holds both, one is drawn. */
const DETAIL = 2;
const PLAIN_DETAIL = 1;

type RenderCloudsFieldPuffs = RenderCloudsCloud['puffs'];

export interface RenderCloudsField {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** Clouds written this frame. */
  n: number;
  /** Whose shape each instance holds. */
  held: RenderCloudsFieldPuffs[];
  /** Shapes changed since the last upload. */
  changed: boolean;
  /** Where the plain puffs begin in the model's index. */
  plainFrom: number;
}

/** One cloud this frame (planet frame). */
export interface RenderCloudsFieldCloud {
  puffs: RenderCloudsFieldPuffs;
  center: THREE.Vector3;
  turn: THREE.Quaternion;
  /** How far its puffs are from its center and how big, times their own numbers. */
  reach: number;
  full: number;
  color: THREE.Color;
  /** Lit by its own bolt. */
  glows: boolean;
}

const own = { uFlatten: { value: 0.6 }, uGlow: { value: new THREE.Color(1, 1, 1) } };
const numbers = Array.from({ length: renderCloudsField_PUFFS }, (_, k) => k);

/** cloudPoint: where a corner of the model is (planet frame). */
const POINT = /* glsl */ `
${numbers.map((k) => `attribute vec4 puff${k};`).join('\n')}
attribute float number;
attribute vec4 aCenter; // its middle, reach
attribute vec4 aTurn;
attribute vec4 aTint; // color, how full (under 0: glowing)
uniform float uFlatten;
${renderPopOut_CLOUD_GLSL}
vec3 cloudTurn(vec3 v) { return v + 2.0 * cross(aTurn.xyz, cross(aTurn.xyz, v) + aTurn.w * v); }
vec3 cloudPoint(vec3 corner) {
  vec4 puff = ${numbers.slice(0, -1).map((k) => `number < ${k}.5 ? puff${k} : `).join('')}puff${renderCloudsField_PUFFS - 1};
  vec3 at = aCenter.xyz + cloudTurn(puff.xyz * aCenter.w);
  float r = puff.w * abs(aTint.w);
  r *= popOutRoom((modelMatrix * vec4(at, 1.0)).xyz, r);
  return at + cloudTurn(corner * vec3(r, r * uFlatten, r));
}
`;

const VERTEX = /* glsl */ `
${POINT}
varying vec3 vNormal;
varying vec3 vUp;
varying vec4 vTint;
void main() {
  vTint = vec4(aTint.rgb, aTint.w < 0.0 ? 2.0 : 1.0);
  vec3 local = cloudPoint(position);
  vNormal = normalize(mat3(modelMatrix) * (local - aCenter.xyz));
  vec3 planet = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vUp = normalize((modelMatrix * vec4(aCenter.xyz, 1.0)).xyz - planet);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(local, 1.0);
}
`;

const FRAGMENT = `uniform vec3 uGlow;\n${renderClouds_GAS_FRAGMENT.replace('#include <colorspace_fragment>', 'gl_FragColor = vTint.a > 1.5 ? vec4(uGlow, 1.0) : vec4(gl_FragColor.rgb, 1.0);\n  #include <colorspace_fragment>')}`;

let material: THREE.ShaderMaterial | null = null;
let depth: THREE.MeshDepthMaterial | null = null;

/** The clouds' one material, for every body. */
function renderCloudsField_material(): THREE.ShaderMaterial {
  return (material ??= renderSeeThrough_addCloud(new THREE.ShaderMaterial({ uniforms: { ...renderClouds_UNIFORMS, ...renderPopOut_CLOUD_UNIFORMS, ...own }, vertexShader: VERTEX, fragmentShader: FRAGMENT }), {
    vertexHead: 'varying vec3 vUp;', vertexEnd: 'gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(local, 1.0);',
    place: '(viewMatrix * modelMatrix * vec4(local, 1.0)).xyz', fragmentHead: 'varying vec3 vUp;', fragmentStart: 'void main() {',
  }));
}

/** What they write into the shadow maps: the same shape. */
function renderCloudsField_depth(): THREE.MeshDepthMaterial {
  if (depth) return depth;
  depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, renderPopOut_CLOUD_UNIFORMS, own);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${POINT}`).replace('#include <begin_vertex>', 'vec3 transformed = cloudPoint(position);');
  };
  depth.customProgramCacheKey = () => 'cloudsField';
  return depth;
}

/** One puff's sphere. */
function renderCloudsField_sphere(detail: number): { corners: number[]; index: number[] } {
  const round = new THREE.IcosahedronGeometry(1, detail);
  round.deleteAttribute('normal');
  round.deleteAttribute('uv');
  const sphere = mergeVertices(round, 1e-4);
  return { corners: [...sphere.getAttribute('position').array], index: [...sphere.index!.array] };
}

/** The model: every puff's sphere, each corner knowing its puff's number; then the same with plain spheres. */
function renderCloudsField_model(): { model: THREE.InstancedBufferGeometry; plainFrom: number } {
  const spheres = [DETAIL, PLAIN_DETAIL].map(renderCloudsField_sphere);
  const starts = [0, (spheres[0].corners.length / 3) * numbers.length];
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(spheres.flatMap(({ corners }) => numbers.flatMap(() => corners)), 3));
  g.setAttribute('number', new THREE.Float32BufferAttribute(spheres.flatMap(({ corners }) => numbers.flatMap((k) => new Array<number>(corners.length / 3).fill(k))), 1));
  g.setIndex(spheres.flatMap(({ corners, index }, s) => numbers.flatMap((k) => index.map((i) => i + starts[s] + (k * corners.length) / 3))));
  for (const k of numbers) g.setAttribute(`puff${k}`, new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4));
  for (const name of ['aCenter', 'aTurn', 'aTint']) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  const plainFrom = spheres[0].index.length * numbers.length;
  g.setDrawRange(0, plainFrom);
  return { model: g, plainFrom };
}

export function renderCloudsField_create(parent: THREE.Object3D): RenderCloudsField {
  const { model, plainFrom } = renderCloudsField_model();
  const mesh = new THREE.Mesh(model, renderCloudsField_material());
  mesh.customDepthMaterial = renderCloudsField_depth();
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return { mesh, n: 0, held: [], changed: false, plainFrom };
}

export function renderCloudsField_dispose(field: RenderCloudsField): void {
  field.mesh.parent?.remove(field.mesh);
  field.mesh.geometry.dispose();
}

/** Each frame, before the clouds. `glow`: the bolts' color. */
export function renderCloudsField_begin(field: RenderCloudsField, glow: THREE.Color): void {
  field.n = 0;
  own.uFlatten.value = renderClouds_CONFIG.flatten;
  own.uGlow.value.copy(glow);
}

export function renderCloudsField_put(field: RenderCloudsField, cloud: RenderCloudsFieldCloud): void {
  if (field.n >= MOST) return;
  const i = field.n++;
  const a = field.mesh.geometry.attributes as Record<string, THREE.InstancedBufferAttribute>;
  if (field.held[i] !== cloud.puffs) {
    field.held[i] = cloud.puffs;
    field.changed = true;
    for (const k of numbers) {
      const puff = cloud.puffs[k];
      if (puff) a[`puff${k}`].setXYZW(i, puff.at.x, puff.at.y, puff.at.z, puff.r);
      else a[`puff${k}`].setXYZW(i, 0, 0, 0, 0);
    }
  }
  a.aCenter.setXYZW(i, cloud.center.x, cloud.center.y, cloud.center.z, cloud.reach);
  a.aTurn.setXYZW(i, cloud.turn.x, cloud.turn.y, cloud.turn.z, cloud.turn.w);
  a.aTint.setXYZW(i, cloud.color.r, cloud.color.g, cloud.color.b, cloud.glows ? -cloud.full : cloud.full);
}

/** Each frame, after the clouds. */
export function renderCloudsField_end(field: RenderCloudsField): void {
  const g = field.mesh.geometry;
  const a = g.attributes as Record<string, THREE.InstancedBufferAttribute>;
  g.instanceCount = field.n;
  if (renderQuality_on('fullShapes')) g.setDrawRange(0, field.plainFrom);
  else g.setDrawRange(field.plainFrom, Infinity);
  renderUpload_first(field.n, a.aCenter, a.aTurn, a.aTint);
  if (!field.changed) return;
  field.changed = false;
  renderUpload_first(field.n, ...numbers.map((k) => a[`puff${k}`]));
}
