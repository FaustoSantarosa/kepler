// @file All of one CB's grass kinds as one tuft model: a shared layout of blades and tip faces, the kinds' own corners in a texture (decision 0062).
//
// An instanced object has one model, but a CB has up to three grass kinds. So the model holds only corner numbers and
// how corners make triangles: room for the most blades, levels and tips any of the kinds has. The vertex shader looks up
// where the tuft's own kind puts that corner. What a kind has no use for falls on one point and is never drawn.
// The model has two parts, drawn one after the other: the full tuft, and the simple one for tufts far from the eye
// (renderGrassFar, decision 0064). Placed by an instanced matrix and `kind` (its row); the wind is renderGrassWind's.
import * as THREE from 'three';
import type { RenderGrassFarCorner, RenderGrassFarMade, RenderGrassFarTuft } from './renderGrassFar';
import { renderGrassFar_make } from './renderGrassFar';
import type { RenderGrassShapeKind } from './renderGrassShape';
import { renderGrassShape_build } from './renderGrassShape';
import { renderGrassTuft_materials } from './renderGrassTuft';
import { renderGrassWind_BEND, renderGrassWind_HEAD, renderGrassWind_UNIFORMS, renderGrassWind_sway } from './renderGrassWind';

/** Texels per corner: place + bend by the wind, normal + roughness, color + own light; and far away: place + bend, normal. */
const TEXELS = 5;
/** A tuft turns into its simple shape between these distances from the eye (world units). */
const FAR_FROM = 5;
export const renderGrassModel_FAR = 8;

export interface RenderGrassModel {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  /** What it writes into the sun's shadow map: only tufts near `cast`, shrinking toward the edge of its reach. */
  depth: THREE.MeshDepthMaterial;
  corners: THREE.DataTexture;
  /** The way from the CB's middle to the viewer (unit), and the CB's radius. */
  cast: { value: THREE.Vector4 };
  /** The eye (world); w 0: not known yet, all tufts full. */
  eye: { value: THREE.Vector4 };
  /** The first instances are drawn full, by the first part of the model: the second leaves them out. */
  full: { value: number };
  /** Triangles of each kind's own full tuft. */
  triangles: number[];
}

/** One kind's tuft taken apart, and what it needs to be drawn. */
interface RenderGrassModelParts {
  tuft: RenderGrassFarTuft;
  far: RenderGrassFarMade;
  /** Color [r, g, b], roughness and own light of blades and of tip faces; blades darken toward the root. */
  looks: { tone: THREE.Color; roughness: number; light: number }[];
  /** Per blade corner, its shade. */
  shades: number[][];
  triangles: number;
}

const renderGrassModel_run = (from: number, n: number): number[] => Array.from({ length: n }, (_, i) => from + i);

/** A blade = 2 corners per level and its end; a tip face = its middle and the outline (as renderGrassShape builds them, its tip right after its blade). */
function renderGrassModel_parts(kind: RenderGrassShapeKind): RenderGrassModelParts {
  const geometry = renderGrassShape_build(kind);
  const index = geometry.index!.array;
  const { position, normal, color, along } = geometry.attributes;
  const sway = renderGrassWind_sway(kind);
  const renderGrassModel_read = (i: number): RenderGrassFarCorner =>
    [position.getX(i), position.getY(i), position.getZ(i), along.getX(i) ** 2 * sway, normal.getX(i), normal.getY(i), normal.getZ(i)];
  const [bladeGroup, tipGroup] = geometry.groups;
  const outlines = new Map<number, number[]>(); // by the tip face's middle: its triangles all start there
  for (let i = tipGroup.start; i < tipGroup.start + tipGroup.count; i += 3) outlines.set(index[i], [...(outlines.get(index[i]) ?? [index[i]]), index[i + 1]]);
  const corners = 2 * Math.max(2, Math.min(8, kind.levels)) + 1;
  const tuft: RenderGrassFarTuft = { blades: [], tips: [] };
  const shades: number[][] = [];
  for (let i = 0; i < bladeGroup.count; i += (corners - 2) * 3) {
    const blade = renderGrassModel_run(index[i], corners);
    tuft.blades.push(blade.map(renderGrassModel_read));
    tuft.tips.push(outlines.get(index[i] + corners)?.map(renderGrassModel_read));
    shades.push(blade.map((c) => color.getX(c)));
  }
  const materials = renderGrassTuft_materials(kind);
  const looks = materials.map((m, group) => ({ tone: m.color, roughness: m.roughness, light: group === 0 ? 0 : 0.03 })); // tip faces shine a little by themselves
  geometry.dispose();
  for (const m of materials) m.dispose();
  return { tuft, far: renderGrassFar_make(tuft), looks, shades, triangles: index.length / 3 };
}

/** What stands in each place of the layout: a blade's or tip face's corners now and far away, per kind (none: it lacks it). */
interface RenderGrassModelSlot {
  own: { now: RenderGrassFarCorner[]; to: RenderGrassFarCorner[]; look: RenderGrassModelParts['looks'][number]; shade?: number[] }[];
  /** 'blade', 'fan' (a tip face with its middle) or 'diamond' (without). */
  shape: 'blade' | 'fan' | 'diamond';
}

function renderGrassModel_slots(parts: RenderGrassModelParts[], shape: RenderGrassModelSlot['shape'], list: (part: RenderGrassModelParts) => RenderGrassModelSlot['own']): RenderGrassModelSlot[] {
  const lists = parts.map(list);
  return renderGrassModel_run(0, Math.max(...lists.map((l) => l.length))).map((i) => ({ shape, own: lists.map((l) => l[i]) }));
}

export function renderGrassModel_build(kinds: RenderGrassShapeKind[], radius: number, reach: number, fade: number): RenderGrassModel {
  const parts = kinds.map(renderGrassModel_parts);
  const full = [
    ...renderGrassModel_slots(parts, 'blade', (p) => p.tuft.blades.map((now, i) => ({ now, to: p.far.to.blades[i], look: p.looks[0], shade: p.shades[i] }))),
    ...renderGrassModel_slots(parts, 'fan', (p) => p.tuft.tips.flatMap((now, i) => (now ? [{ now, to: p.far.to.tips[i]!, look: p.looks[1] }] : []))),
  ];
  const simple = [
    ...renderGrassModel_slots(parts, 'blade', (p) => p.far.blades.map((now) => ({ now, to: now, look: p.looks[0], shade: renderGrassModel_simpleShade(p) }))),
    ...renderGrassModel_slots(parts, 'diamond', (p) => p.far.tips.map((now) => ({ now, to: now, look: p.looks[1] }))),
  ];
  const index: number[] = [];
  const texels: { slot: RenderGrassModelSlot; corner: number }[] = [];
  let split = 0;
  let fullCorners = 0;
  [full, simple].forEach((slots, part) => {
    for (const slot of slots) {
      const corners = Math.max(...slot.own.map((o) => o?.now.length ?? 0));
      renderGrassModel_triangles(index, texels.length, corners, slot.shape);
      for (let corner = 0; corner < corners; corner++) texels.push({ slot, corner });
    }
    if (part === 0) [split, fullCorners] = [index.length, texels.length];
  });
  const count = texels.length;
  const data = new Float32Array(count * TEXELS * 4 * kinds.length);
  texels.forEach(({ slot, corner }, i) => kinds.forEach((_, k) => renderGrassModel_write(data, (k * count + i) * TEXELS * 4, slot, k, corner)));
  const corners = new THREE.DataTexture(data, count * TEXELS, kinds.length, THREE.RGBAFormat, THREE.FloatType);
  corners.needsUpdate = true;
  const geometry = new THREE.BufferGeometry();
  // x: the corner's number; y: 1 in the simple tuft.
  const numbers = new THREE.Float32BufferAttribute(renderGrassModel_run(0, count).flatMap((i) => [i, i < fullCorners ? 0 : 1, 0]), 3);
  geometry.setAttribute('position', numbers);
  geometry.setAttribute('normal', numbers); // never read, but without one three.js shades every face flat
  geometry.setIndex(index);
  geometry.addGroup(0, split, 0);
  geometry.addGroup(split, index.length - split, 1);
  const own = { uCorners: { value: corners }, uCast: { value: new THREE.Vector4(0, 1, 0, radius) }, uEye: { value: new THREE.Vector4() }, uFull: { value: 1e9 } };
  return { geometry, corners, cast: own.uCast, eye: own.uEye, full: own.uFull, triangles: parts.map((p) => p.triangles), ...renderGrassModel_materials(own, reach, fade) };
}

/** A simple blade's shades: its root's, its middle's, its end's (all blades of a kind have the same). */
function renderGrassModel_simpleShade(part: RenderGrassModelParts): number[] {
  const shade = part.shades[0];
  const middle = Math.max(1, Math.round((shade.length - 1) / 4)) * 2;
  return [shade[0], shade[1], shade[middle], shade[middle + 1], shade[shade.length - 1]];
}

/** A slot's triangles; its corners start at `at`. */
function renderGrassModel_triangles(index: number[], at: number, corners: number, shape: RenderGrassModelSlot['shape']): void {
  if (shape === 'blade') {
    const end = at + corners - 1;
    for (let a = at; a + 3 < end; a += 2) index.push(a, a + 1, a + 3, a, a + 3, a + 2);
    index.push(end - 2, end - 1, end);
  } else if (shape === 'fan') {
    for (let k = 1; k < corners; k++) index.push(at, at + k, at + (k % (corners - 1)) + 1);
  } else index.push(at, at + 1, at + 2, at, at + 2, at + 3);
}

/** Writes one corner of a kind (nothing: it lacks the blade or face, so all zeros). */
function renderGrassModel_write(data: Float32Array, at: number, slot: RenderGrassModelSlot, k: number, corner: number): void {
  const own = slot.own[k];
  if (!own) return;
  // Spare levels all lie at the blade's end, spare outline corners at its first.
  const last = own.now.length - 1;
  const i = corner <= last ? corner : slot.shape === 'blade' ? last : 1;
  const { tone, roughness, light } = own.look;
  const shade = own.shade?.[i] ?? 1; // tip faces are one flat color
  const [now, to] = [own.now[i], own.to[i]];
  data.set([...now, roughness, tone.r * shade, tone.g * shade, tone.b * shade, light, ...to, 0], at);
}

const HEAD = /* glsl */ `#include <common>
${renderGrassWind_HEAD}
uniform highp sampler2D uCorners;
uniform vec4 uEye;
uniform float uFull;
attribute float kind;
float grassFar; // 0 the full tuft ... 1 its simple shape
vec4 grassTexel(int texel) { return texelFetch(uCorners, ivec2(int(position.x + 0.5) * ${TEXELS} + texel, int(kind + 0.5)), 0); }
void grassStart() {
  float away = distance((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz, uEye.xyz);
  grassFar = position.y > 0.5 ? 0.0 : uEye.w * smoothstep(${FAR_FROM.toFixed(1)}, ${renderGrassModel_FAR.toFixed(1)}, away);
}
bool grassGone() { return position.y > 0.5 && float(gl_InstanceID) < uFull; } // drawn full already
vec4 grassPlace() { return grassFar > 0.0 ? mix(grassTexel(0), grassTexel(3), grassFar) : grassTexel(0); }
`;

function renderGrassModel_materials(uniforms: Record<string, THREE.IUniform>, reach: number, fade: number): Pick<RenderGrassModel, 'material' | 'depth'> {
  const own = { ...renderGrassWind_UNIFORMS, ...uniforms };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `${HEAD}varying vec2 vGrass;`)
      .replace('#include <color_vertex>', 'grassStart();\nvec4 grassTone = grassTexel(2);\nvColor = vec4(grassTone.rgb, 1.0);')
      .replace('#include <beginnormal_vertex>', `vec4 grassNormal = grassTexel(1);
        vGrass = vec2(grassNormal.w, grassTone.a);
        vec3 objectNormal = grassFar > 0.0 ? mix(grassNormal.xyz, grassTexel(4).xyz, grassFar) : grassNormal.xyz;`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(0.0);
        if (!grassGone()) {
          vec4 grassAt = grassPlace();
          transformed = grassAt.xyz;
          float bends = grassAt.w;
          mat4 tuftMatrix = modelMatrix * instanceMatrix;
          ${renderGrassWind_BEND}
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGrass; // roughness, own light')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vGrass.x;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vGrass.y;');
  };
  material.customProgramCacheKey = () => 'grassField';
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `${HEAD}uniform vec4 uCast;`)
      .replace('#include <begin_vertex>', `
        // Shrunk about its root over the last stretch of the reach, so the shadowed patch has no edge; past it, nothing.
        float away = acos(clamp(dot(normalize(instanceMatrix[3].xyz), uCast.xyz), -1.0, 1.0)) * uCast.w;
        float size = clamp((${reach.toFixed(2)} - away) / ${fade.toFixed(2)}, 0.0, 1.0);
        vec3 transformed = vec3(0.0);
        if (size > 0.0) {
          grassStart();
          vec4 grassAt = grassPlace();
          transformed = grassAt.xyz;
          float bends = grassAt.w;
          mat4 tuftMatrix = modelMatrix * instanceMatrix * mat4(mat3(size));
          ${renderGrassWind_BEND}
          transformed *= size;
        }`);
  };
  depth.customProgramCacheKey = () => `grassField${reach}/${fade}`;
  return { material, depth };
}

export function renderGrassModel_free(model: RenderGrassModel): void {
  for (const part of [model.geometry, model.material, model.depth, model.corners]) part.dispose();
}
