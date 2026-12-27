// @file One body's ring: flat crowns with chamfered edges that meet in one sharp edge (no side face), smooth normals, and
// their material: flat color bands (renderRingColor), its own light, dimmer away from the sun, its body's shadow,
// see-through bands denser and brighter seen edge on, washed into a bright sky.
//
// Its light is not the scene's: a ring in its body's orbit plane has the sun exactly edge on and would always be black.
// See-through bands are drawn apart from the solid ones, twice: behind the body's air, and in front of it.
import * as THREE from 'three';
import { renderRingColor_MOST, renderRingColor_bands, renderRingColor_points, renderRingColor_CONFIG } from './renderRingColor';
import { renderSkyDome_GLSL, renderSkyDome_WASH_GLSL, renderSkyDome_uniforms } from './renderSkyDome';

/** A ring as the game hands it over (worldRing): lengths in tenths of a world unit. */
export interface RenderRingLook {
  plane: 'equator' | 'orbit' | 'twilight';
  /** 0 = round. Else its sides: radii go to the middle of a side. */
  sides: number;
  crowns: [number, number][];
  thickness: number;
  air: string;
  seed: number;
}

/** Pieces a round ring is made of. */
const ROUND = 128;
/** Drawing order of the see-through bands behind and in front of the airs (3, renderBodiesAir). */
const BEHIND = 2.8;
const BEFORE = 3.2;

const VERTEX = /* glsl */ `
uniform vec3 uToSun;
attribute float aAcross;
varying vec3 vAxis;
varying vec3 vSun;
varying float vAcross;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vCenter;
void main() {
  vAcross = aAcross;
  vLocal = position;
  vNormal = normal;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vCenter = modelMatrix[3].xyz;
  vAxis = normalize(modelMatrix[1].xyz);
  vSun = normalize(mat3(modelMatrix) * uToSun);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
${renderSkyDome_GLSL}
${renderSkyDome_WASH_GLSL}
uniform vec4 uBands[${renderRingColor_MOST}];
uniform vec4 uMean;
uniform int uSteps;
uniform bool uSmooth;
uniform int uPart;
uniform vec3 uToSun;
uniform vec3 uSunColor;
uniform vec2 uLight;
uniform vec3 uShadow;
uniform vec4 uSunside;
uniform vec4 uEdgeOn;
uniform float uSpan;
uniform float uBody;
varying vec3 vAxis;
varying vec3 vSun;
varying float vAcross;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vCenter;
vec4 ringBand(int i) { return uBands[clamp(i, 0, uSteps - 1)]; }
// The light from the end away from the sun (0) to the end toward it (1), in flat steps whose edges are one pixel soft.
float ringSunside(float along) {
  float x = smoothstep(uSunside.y, uSunside.z, along / uSpan);
  if (uSunside.w < 2.0) return x;
  float f = x * uSunside.w;
  float i = floor(f);
  float w = fwidth(f);
  float level = min(i + smoothstep(1.0 - min(w, 1.0), 1.0, f - i), uSunside.w - 1.0) / (uSunside.w - 1.0);
  return mix(level, x, smoothstep(1.0, 3.0, w));
}
void main() {
  // The bands: flat, their edges one pixel soft; seen so flat that several share a pixel, their mean.
  float f = clamp(vAcross, 0.0, 1.0) * float(uSteps);
  float w = max(fwidth(f), 1e-5);
  if (uSmooth) f -= 0.5;
  float i = floor(f);
  vec4 band = mix(ringBand(int(i)), ringBand(int(i) + 1), uSmooth ? f - i : smoothstep(1.0 - min(w, 1.0), 1.0, f - i));
  band = mix(band, uMean, smoothstep(1.0, 4.0, w));
  // Worked out before anything is discarded: it compares neighboring pixels. A ring facing the sun has no far end.
  float along = dot(vLocal, uToSun);
  float side = mix(1.0, mix(uSunside.x, 1.0, ringSunside(along)), length(uToSun.xz));
  // Solid bands leave their depth; see-through ones come later, those behind the body's middle before its air.
  vec3 eye = vWorld - cameraPosition;
  vec3 middle = vCenter - cameraPosition;
  bool solid = band.a > 0.99;
  if (solid != (uPart == 0)) discard;
  if (uPart != 0 && (dot(eye, middle) > dot(middle, middle)) != (uPart == 1)) discard;
  // The shadow's edge widens behind the body; its middle is as dark at the dim end as anywhere.
  float off = length(vLocal - uToSun * along);
  float soft = uShadow.y + uShadow.z * max(0.0, -along) / uBody;
  float open = along < 0.0 ? smoothstep(uBody * max(0.0, 1.0 - soft), uBody * (1.0 + soft), off) : 1.0;
  float lit = (uLight.x + uLight.y * dot(normalize(vNormal), uToSun)) * mix(min(uShadow.x, side), side, open);
  vec3 dir = normalize(eye);
  if (!solid) {
    float flatSeen = pow(1.0 - abs(dot(dir, normalize(vAxis))), uEdgeOn.x);
    float behind = max(0.0, dot(dir, normalize(vSun)));
    band.a = mix(band.a, 1.0, uEdgeOn.y * flatSeen);
    lit *= 1.0 + flatSeen * (uEdgeOn.z + uEdgeOn.w * behind * behind) * open;
  }
  gl_FragColor = vec4(renderSkyDome_wash(band.rgb * uSunColor * lit, dir), band.a);
  #include <colorspace_fragment>
}`;

/** A ring lying flat (facing +Y), its body's center at the origin, in world units; `ground`: the body's radius (its shadow). */
export function renderRing_build(look: RenderRingLook, ground: number): THREE.Group {
  const bands = renderRingColor_bands(renderRingColor_points(look.air, look.seed));
  const mean = bands.reduce((sum, b) => sum.add(b), new THREE.Vector4()).divideScalar(bands.length);
  const { light, shadow, sunside, edgeOn } = renderRingColor_CONFIG;
  const shared = {
    ...renderSkyDome_uniforms,
    uBands: { value: Array.from({ length: renderRingColor_MOST }, (_, k) => bands[Math.min(k, bands.length - 1)]) },
    uMean: { value: mean },
    uSteps: { value: bands.length },
    uSmooth: { value: renderRingColor_CONFIG.steps < 2 },
    uToSun: { value: new THREE.Vector3(1, 0, 0) },
    uSunColor: { value: new THREE.Color(0xffffff) },
    uLight: { value: new THREE.Vector2(light.flat, light.sun) },
    uShadow: { value: new THREE.Vector3(shadow.dark, shadow.edge, shadow.widen) },
    uSunside: { value: new THREE.Vector4(sunside.far, sunside.range[0], Math.max(sunside.range[1], sunside.range[0] + 1e-3), sunside.steps) },
    uEdgeOn: { value: new THREE.Vector4(edgeOn.power, edgeOn.opaque, edgeOn.glow, edgeOn.sunBehind) },
    uSpan: { value: look.crowns[look.crowns.length - 1][1] / 10 },
    uBody: { value: ground },
  };
  const group = new THREE.Group();
  group.name = 'ring';
  group.userData.uniforms = shared;
  const geometry = renderRing_geometry(look);
  // Of several see-through bands' mean a pixel may be see-through although no band there is: only rings that have some.
  const parts = bands.some((b) => b.w < 1) ? [0, 1, 2] : [0];
  for (const part of parts) {
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...shared, uPart: { value: part } }, transparent: part > 0, depthWrite: part === 0 });
    const mesh = new THREE.Mesh(geometry, material);
    if (part > 0) mesh.renderOrder = part === 1 ? BEHIND : BEFORE;
    group.add(mesh);
  }
  return group;
}

/** Each frame, once placed: the way to the light (unit, the scene's frame), its color, and whether its body still throws a shadow. */
export function renderRing_light(group: THREE.Group, toSun: THREE.Vector3, sunColor: THREE.Color, ground: number): void {
  const u = group.userData.uniforms as Record<string, THREE.IUniform>;
  (u.uToSun.value as THREE.Vector3).copy(toSun).applyQuaternion(TURN.copy(group.quaternion).invert());
  (u.uSunColor.value as THREE.Color).copy(sunColor);
  u.uBody.value = ground;
}

const TURN = new THREE.Quaternion();

export function renderRing_free(group: THREE.Group): void {
  group.removeFromParent();
  for (const child of group.children as THREE.Mesh[]) {
    child.geometry.dispose();
    (child.material as THREE.Material).dispose();
  }
}

/**
 * Every crown in one geometry. Its cut is a flat hexagon: an edge at half its height, the top and the bottom face, joined
 * by chamfers half as wide as the crown is thick. Vertices are shared, so normals are smooth. `aAcross`: 0 at the
 * innermost edge of all crowns … 1 at the outermost, along the sides in a ring that is not round.
 */
function renderRing_geometry(look: RenderRingLook): THREE.BufferGeometry {
  const n = look.sides || ROUND;
  const corner = 1 / Math.cos(Math.PI / n);
  const half = look.thickness / 20;
  const [first, last] = [look.crowns[0][0] / 10, look.crowns[look.crowns.length - 1][1] / 10];
  const position: number[] = [];
  const across: number[] = [];
  const index: number[] = [];
  for (const crown of look.crowns) {
    const [inner, outer] = [crown[0] / 10, crown[1] / 10];
    const cut: [number, number][] = [[inner, 0], [inner + half, half], [outer - half, half], [outer, 0], [outer - half, -half], [inner + half, -half]];
    const start = position.length / 3;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      for (const [r, y] of cut) {
        position.push(Math.cos(a) * r * corner, y, Math.sin(a) * r * corner);
        across.push((r - first) / (last - first));
      }
    }
    for (let k = 0; k < n; k++) {
      for (let c = 0; c < 6; c++) {
        const [a, b] = [start + k * 6 + c, start + k * 6 + ((c + 1) % 6)];
        const [d, e] = [start + ((k + 1) % n) * 6 + c, start + ((k + 1) % n) * 6 + ((c + 1) % 6)];
        index.push(a, d, b, b, d, e);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aAcross', new THREE.Float32BufferAttribute(across, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
