// @file The one model and shader of a body's rain, snow and far curtains: one instance = a shower of DROPS drops or flakes under one puff, or one curtain.
//
// The vertex shader places, drops, sways and lights every drop from its shower's few numbers, so JavaScript writes
// showers, never drops (decision 0058). A model vertex carries three shapes, one per kind: its place in a streak, in a
// flake, and (the first six only) in a curtain's rectangle; the kind picks one, the others fold to a point.
import * as THREE from 'three';
import { renderWeatherCurtain_FRAGMENT } from './renderWeatherCurtain';
import { renderWeatherFallLight_FRAGMENT, renderWeatherFallLight_VERTEX, renderWeatherFallLight_uniforms } from './renderWeatherFallLight';

/** Drops or flakes in one instance. */
export const renderWeatherFallShader_DROPS = 8;
export const renderWeatherFallShader_KIND = { rain: 0, snow: 1, rainCurtain: 2, snowCurtain: 3 } as const;

export type RenderWeatherFallShaderUniforms = ReturnType<typeof renderWeatherFallShader_uniforms>;

/** One layer's numbers (each body has its own liquid and clock); set each frame by renderWeatherFall. */
export function renderWeatherFallShader_uniforms() {
  return {
    uRainColor: { value: new THREE.Color() },
    uSnowColor: { value: new THREE.Color() },
    uRainOpacity: { value: 0.45 },
    uSnowOpacity: { value: 0.9 },
    /** Width and length of a streak, size of a flake, how far flakes sway. */
    uShape: { value: new THREE.Vector4() },
    /** The sway's angle now. */
    uSwing: { value: 0 },
    /** Where the viewer stands (curtains turn to it); w 0 = nowhere. */
    uViewer: { value: new THREE.Vector4() },
    uTime: { value: 0 },
    uCurtainOpacity: { value: 1 },
    uRainSpeed: { value: 9 },
    uSnowSpeed: { value: 1.6 },
    uColumns: { value: 6 },
    uDots: { value: 5 },
  };
}

const VERTEX = /* glsl */ `
${renderWeatherFallLight_VERTEX}
// aFrom: a puff's disc (middle, radius) or a curtain's top middle and width. aWay: the way down (unit) and its length.
// aKind: kind, seed, drops in it (curtain: how dense), how far down they are (0 ... 1).
attribute vec4 aFrom;
attribute vec4 aWay;
attribute vec4 aKind;
attribute vec3 streak;
attribute vec3 sheet;
attribute float number;
uniform vec4 uShape;
uniform float uSwing;
uniform vec4 uViewer;
varying float vKind;
varying float vAlong;
varying vec3 vLit;
varying vec3 vGlow;
varying vec2 vUv;
varying vec4 vSheet;
vec4 fallHash(float p) {
  vec4 q = fract(vec4(p) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}
void main() {
  vec3 way = aWay.xyz;
  vec3 at = aFrom.xyz;
  vKind = aKind.x;
  vAlong = 0.5;
  vUv = vec2(0.0);
  vSheet = vec4(0.0);
  vLit = vec3(1.0);
  vGlow = vec3(0.0);
  if (aKind.x > 1.5) {
    vec3 across = uViewer.w > 0.5 ? cross(way, uViewer.xyz - at) : vec3(0.0);
    if (dot(across, across) < 1e-8) across = cross(vec3(1.0, 0.0, 0.0), way);
    across = normalize(across);
    // Always its front to the eye: its corners change sides when seen from behind.
    vec3 eye = (vec4(cameraPosition - (modelMatrix * vec4(at, 1.0)).xyz, 0.0) * modelMatrix).xyz;
    float side = dot(cross(across, way), eye) < 0.0 ? -sheet.x : sheet.x;
    vUv = vec2(side + 0.5, sheet.y);
    vSheet = vec4(aKind.z, aKind.y, aFrom.w, aWay.w);
    at += (across * side * aFrom.w + way * sheet.y * aWay.w) * sheet.z;
  } else {
    bool snow = aKind.x > 0.5;
    vec3 up = normalize(at);
    vec3 east = normalize(cross(abs(up.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), up));
    vec3 north = cross(east, up);
    vec4 dice = fallHash(aKind.y + number);
    float turn = dice.y * 6.2831853;
    // Starts at the cloud's level, under its puff (its top end at the center's height at phase 0).
    at += (east * cos(turn) + north * sin(turn)) * sqrt(dice.x) * aFrom.w;
    at += way * (fract(aKind.w + dice.z) * aWay.w + (snow ? uShape.z : uShape.y) * 0.5);
    if (snow) {
      float swing = uSwing + dice.w * 62.831853;
      at += (east * sin(swing) + north * cos(swing * 0.7)) * uShape.w;
    }
    fallLight((modelMatrix * vec4(at, 1.0)).xyz, snow ? 0.0 : 1.0, vLit, vGlow);
    vAlong = streak.y + 0.5;
    if (number < aKind.z) {
      vec3 shape = snow ? position * uShape.z : streak * uShape.xyx;
      vec3 a = normalize(cross(way, north));
      at += a * shape.x + way * shape.y + cross(a, way) * shape.z;
    }
  }
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(at, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uRainColor;
uniform vec3 uSnowColor;
uniform float uRainOpacity;
uniform float uSnowOpacity;
varying float vKind;
varying float vAlong;
varying vec3 vLit;
varying vec3 vGlow;
varying vec2 vUv;
varying vec4 vSheet;
${renderWeatherFallLight_FRAGMENT}
${renderWeatherCurtain_FRAGMENT}
void main() {
  bool snow = vKind > 2.5 || (vKind > 0.5 && vKind < 1.5);
  vec3 tint = snow ? uSnowColor : uRainColor;
  float solid = snow ? uSnowOpacity : uRainOpacity;
  if (vKind > 1.5) {
    gl_FragColor = curtainColor(snow, tint, solid, vUv, vSheet);
    return;
  }
  gl_FragColor = fallColor(tint, solid, vLit, vGlow, vAlong, snow ? 0.0 : 1.0);
  #include <colorspace_fragment>
}
`;

export function renderWeatherFallShader_material(own: RenderWeatherFallShaderUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: { ...renderWeatherFallLight_uniforms, ...own }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false });
}

/** The model, with room for `most` instances (none shown). */
export function renderWeatherFallShader_model(most: number): THREE.InstancedBufferGeometry {
  const streak = renderWeatherFallShader_points(new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1, true));
  const flake = renderWeatherFallShader_points(new THREE.OctahedronGeometry(0.5, 0));
  const corners = Math.max(streak.length, flake.length) / 3;
  const sheet = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 0], [0.5, 1], [-0.5, 1]];
  const lists = { position: [] as number[], streak: [] as number[], sheet: [] as number[], number: [] as number[] };
  for (let k = 0; k < renderWeatherFallShader_DROPS; k++) {
    for (let i = 0; i < corners; i++) {
      for (let a = 0; a < 3; a++) {
        lists.position.push(flake[i * 3 + a] ?? 0);
        lists.streak.push(streak[i * 3 + a] ?? 0);
      }
      const corner = k === 0 ? sheet[i] : undefined;
      lists.sheet.push(...(corner ? [...corner, 1] : [0, 0, 0]));
      lists.number.push(k);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  for (const [name, list] of Object.entries(lists)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, name === 'number' ? 1 : 3));
  for (const name of ['aFrom', 'aWay', 'aKind']) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}

/** A shape's corners, triangle by triangle. */
function renderWeatherFallShader_points(shape: THREE.BufferGeometry): number[] {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  return [...flat.getAttribute('position').array];
}
