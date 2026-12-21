// @file The far star field: stars of different sizes, some blinking, each fading by how bright its own patch of sky is.
import * as THREE from 'three';
import { renderSkyDome_GLSL, renderSkyDome_uniforms } from './renderSkyDome';

const COUNT = 1500;
const DISTANCE = 1800;
/** All star sizes multiplied by this (pixels before the device's pixel ratio). */
const SIZE_SCALE = 1.6;
/** Share of stars that blink. */
const BLINKING = 0.15;
/**
 * Sky brightness (renderSkyDome_brightness, 0 black … ~1 white) where every star shows and where the last one goes.
 * Between them the stars fade one by one, the biggest last: dusk and dawn show the bright ones first, and only
 * where the sky is still dark (overhead, away from the sun).
 */
const ALL_SHOW = 0.1;
const NONE_SHOW = 0.42;
/** Near the horizon a star shines through more air: dimmed by up to this share (with full air). */
const HORIZON_DIM = 0.6;

const VERTEX = /* glsl */ `
  attribute float size;
  attribute float rank;
  attribute float blink;
  uniform float time;
  uniform float space;
  uniform float pixelRatio;
  varying float vAlpha;
  ${renderSkyDome_GLSL}
  void main() {
    // fade 1 = all stars, 0 = none, from this star's patch of sky; a star with a higher rank (bigger) stays longer.
    vec3 dir = normalize(position);
    float sky = 1.0 - smoothstep(${ALL_SHOW.toFixed(3)}, ${NONE_SHOW.toFixed(3)}, renderSkyDome_brightness(dir));
    float air = 1.0 - ${HORIZON_DIM.toFixed(3)} * uSkyHaze * (1.0 - smoothstep(0.0, 0.3, dot(dir, uSkyUp)));
    float fade = space > 0.5 ? 1.0 : sky * air;
    float show = clamp((fade - (1.0 - rank) * 0.8) / 0.2, 0.0, 1.0);
    float twinkle = blink > 0.0 ? 0.55 + 0.45 * sin(time * blink + rank * 91.0) : 1.0;
    vAlpha = show * twinkle;
    gl_PointSize = size * pixelRatio * (0.75 + 0.25 * twinkle);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = vAlpha * smoothstep(1.0, 0.3, d);
    if (a <= 0.003) discard;
    gl_FragColor = vec4(vec3(1.0), a);
  }
`;

export function renderStars_create(): THREE.Points {
  const positions = new Float32Array(COUNT * 3);
  const sizes = new Float32Array(COUNT);
  const ranks = new Float32Array(COUNT);
  const blinks = new Float32Array(COUNT);
  let s = 12345;
  const renderStars_next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < COUNT; i++) {
    const v = new THREE.Vector3(renderStars_next() * 2 - 1, renderStars_next() * 2 - 1, renderStars_next() * 2 - 1).normalize().multiplyScalar(DISTANCE);
    positions.set([v.x, v.y, v.z], i * 3);
    // Mostly small stars, a few big ones.
    const rank = Math.pow(renderStars_next(), 3);
    ranks[i] = rank;
    sizes[i] = (1.2 + rank * 3.3) * SIZE_SCALE;
    blinks[i] = renderStars_next() < BLINKING ? 1.5 + renderStars_next() * 4 : 0;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('rank', new THREE.BufferAttribute(ranks, 1));
  geometry.setAttribute('blink', new THREE.BufferAttribute(blinks, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { ...renderSkyDome_uniforms, time: { value: 0 }, space: { value: 0 }, pixelRatio: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

/**
 * Each frame: follow the eye (the field is "infinitely" far) and blink. The fade reads the sky's shared uniforms
 * (renderSkyDome_update); in space every star shows.
 */
export function renderStars_update(points: THREE.Points, eye: THREE.Vector3, dt: number, space: boolean, pixelRatio: number): void {
  points.position.copy(eye);
  const u = (points.material as THREE.ShaderMaterial).uniforms;
  u.time.value += dt;
  u.pixelRatio.value = pixelRatio;
  u.space.value = space ? 1 : 0;
}
