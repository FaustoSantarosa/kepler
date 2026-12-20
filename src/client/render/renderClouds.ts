// @file Clouds: random blobs deformed in all three directions, floating over the planet, drifting and casting shadows.
//
// Drawing only (they do not touch the rules): placed from a seed so every crew member sees the same sky.
// Each cloud is a sphere pushed out into a few lobes, flattened at the bottom and warped by 3D noise, then stretched.
// Normals are projected from a sphere around each cloud's center (not the bumpy surface), so a cloud shades as one
// soft, flat mass. Its own small shader tints it by the light where the cloud is: sunlight (warm near sunset), sky
// color from below, dark at night. All clouds are one mesh (one draw call).
import * as THREE from 'three';

export interface RenderCloudsLook {
  /** How many clouds (0 = clear sky). */
  count: number;
  /** Any integer: the same seed gives the same clouds. */
  seed: number;
  /** Height above the planet's radius (world units). */
  altitude: number;
  color: number;
}

/** Degrees per second the cloud shell turns. */
const DRIFT = 0.6;
/** Sphere detail each cloud starts from (3 = 1280 triangles). */
const DETAIL = 3;

let group: THREE.Group | null = null;
let axis = new THREE.Vector3(0, 1, 0);

const uniforms = {
  uColor: { value: new THREE.Color(0xffffff) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color(0xfff4e0) },
  uSunsetColor: { value: new THREE.Color(0xff8a4a) },
  uSkyColor: { value: new THREE.Color(0x6fa8dc) },
  uNightColor: { value: new THREE.Color(0x0a0e1e) },
  /** 1 inside the air, 0 in the space view (no sky light, only the star). */
  uAir: { value: 1 },
};

const vertexShader = /* glsl */ `
attribute vec3 center;
varying vec3 vNormal;
varying vec3 vUp;
void main() {
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec3 planet = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vUp = normalize((modelMatrix * vec4(center, 1.0)).xyz - planet);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSunsetColor;
uniform vec3 uSkyColor;
uniform vec3 uNightColor;
uniform float uAir;
varying vec3 vNormal;
varying vec3 vUp;
void main() {
  vec3 n = normalize(vNormal);
  float height = dot(vUp, uSunDir);
  // Same day curve as the ground under the cloud (renderWorld), so a cloud is as lit as the land below it.
  float daylight = clamp(height * 3.0 + 0.3, 0.0, 1.0);
  float sunset = smoothstep(-0.2, 0.0, height) * (1.0 - smoothstep(0.0, 0.3, height)) * uAir;
  vec3 sun = mix(uSunColor, uSunsetColor, sunset) * mix(2.4, 0.05 + 2.3 * daylight, uAir);
  // Wrapped light: the side away from the sun still gets some, as light goes through a cloud.
  float wrap = 0.35 + 0.65 * max(dot(n, uSunDir) * 0.5 + 0.5, 0.0);
  float skyward = 0.55 + 0.45 * dot(n, vUp);
  vec3 sky = mix(uNightColor * 2.5, uSkyColor, daylight) * uAir + vec3(0.12) * (1.0 - uAir);
  vec3 ambient = sky * (0.3 + 0.65 * daylight) * skyward * 1.6;
  vec3 light = sun * wrap + ambient;
  gl_FragColor = vec4(uColor * light * 0.42, 1.0);
  #include <colorspace_fragment>
}
`;

/** Builds the clouds for a planet (replacing the previous ones). */
export function renderClouds_build(parent: THREE.Object3D, radius: number, look: RenderCloudsLook | null): void {
  if (group) {
    parent.remove(group);
    group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
  group = null;
  if (!look || look.count <= 0) return;
  let seed = (Math.abs(look.seed) % 2147483646) + 1;
  const renderClouds_rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  uniforms.uColor.value.set(look.color);

  const sphere = new THREE.IcosahedronGeometry(1, DETAIL);
  const base = sphere.getAttribute('position');
  const perCloud = base.count;
  const positions = new Float32Array(perCloud * look.count * 3);
  const normals = new Float32Array(positions.length);
  const centers = new Float32Array(positions.length);
  const d = new THREE.Vector3();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < look.count; i++) {
    const size = 0.7 + renderClouds_rand() * 1.1;
    const stretch = new THREE.Vector3(size * (0.8 + renderClouds_rand() * 0.7), size * (0.3 + renderClouds_rand() * 0.2), size * (0.5 + renderClouds_rand() * 0.45));
    // Lobes: directions the outline bulges toward (mostly sideways and up), each with its own strength and width.
    const lobes = Array.from({ length: 3 + Math.floor(renderClouds_rand() * 4) }, () => ({
      dir: new THREE.Vector3(renderClouds_rand() * 2 - 1, renderClouds_rand() * 1.2 - 0.2, renderClouds_rand() * 2 - 1).normalize(),
      amount: 0.25 + renderClouds_rand() * 0.55,
      sharp: 2 + renderClouds_rand() * 4,
    }));
    const noise = renderClouds_noise(Math.floor(renderClouds_rand() * 1e9));
    const warp = 0.35 + renderClouds_rand() * 0.35;
    const freq = 1.1 + renderClouds_rand() * 0.8;
    const floor = -0.25 - renderClouds_rand() * 0.25;

    const up = new THREE.Vector3(renderClouds_rand() * 2 - 1, renderClouds_rand() * 2 - 1, renderClouds_rand() * 2 - 1).normalize();
    const center = up.clone().multiplyScalar(radius + look.altitude + renderClouds_rand() * 1.5);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), renderClouds_rand() * Math.PI * 2));

    for (let v = 0; v < perCloud; v++) {
      d.fromBufferAttribute(base, v);
      let r = 1;
      for (const lobe of lobes) r += lobe.amount * Math.max(0, d.dot(lobe.dir)) ** lobe.sharp;
      p.copy(d).multiplyScalar(r);
      if (p.y < floor) p.y = floor + (p.y - floor) * 0.2; // flatter underside
      // Warp in all three directions: three noise fields displace the point, so the silhouette is irregular.
      const x = p.x * freq, y = p.y * freq, z = p.z * freq;
      p.x += (noise(x, y, z) - 0.5) * warp * 2;
      p.y += (noise(x + 17.3, y + 5.1, z - 9.7) - 0.5) * warp * 1.4;
      p.z += (noise(x - 3.9, y + 21.7, z + 13.1) - 0.5) * warp * 2;
      p.multiply(stretch);
      // Normal projected from a sphere around the cloud's center: soft and flat, no bumps shown.
      n.copy(p).normalize().applyQuaternion(turn);
      p.applyQuaternion(turn).add(center);
      const k = (i * perCloud + v) * 3;
      positions.set([p.x, p.y, p.z], k);
      normals.set([n.x, n.y, n.z], k);
      centers.set([center.x, center.y, center.z], k);
    }
  }
  sphere.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('center', new THREE.BufferAttribute(centers, 3));
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader }));
  mesh.castShadow = true;
  group = new THREE.Group();
  group.add(mesh);
  axis = new THREE.Vector3(renderClouds_rand() - 0.5, 1, renderClouds_rand() - 0.5).normalize();
  parent.add(group);
}

/** Each frame: the clouds drift around the planet. */
export function renderClouds_update(dt: number): void {
  if (group) group.rotateOnAxis(axis, THREE.MathUtils.degToRad(DRIFT) * dt);
}

/** Each frame: the light the clouds take their tint from (world sun direction, sky colors; space = no air light). */
export function renderClouds_setLight(sunDir: THREE.Vector3, sunColor: THREE.Color, skyColor: THREE.Color, nightColor: THREE.Color, space: boolean): void {
  uniforms.uSunDir.value.copy(sunDir).normalize();
  uniforms.uSunColor.value.copy(sunColor);
  uniforms.uSkyColor.value.copy(skyColor);
  uniforms.uNightColor.value.copy(nightColor);
  uniforms.uAir.value = space ? 0 : 1;
}

/** Smooth 3D value noise in 0..1 from a seed (lattice hashed, trilinear with smoothstep). */
function renderClouds_noise(seed: number): (x: number, y: number, z: number) => number {
  const renderClouds_hash = (x: number, y: number, z: number): number => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const renderClouds_fade = (t: number) => t * t * (3 - 2 * t);
  return (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = renderClouds_fade(x - xi), v = renderClouds_fade(y - yi), w = renderClouds_fade(z - zi);
    const renderClouds_lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const renderClouds_corner = (dx: number, dy: number, dz: number) => renderClouds_hash(xi + dx, yi + dy, zi + dz);
    return renderClouds_lerp(
      renderClouds_lerp(renderClouds_lerp(renderClouds_corner(0, 0, 0), renderClouds_corner(1, 0, 0), u), renderClouds_lerp(renderClouds_corner(0, 1, 0), renderClouds_corner(1, 1, 0), u), v),
      renderClouds_lerp(renderClouds_lerp(renderClouds_corner(0, 0, 1), renderClouds_corner(1, 0, 1), u), renderClouds_lerp(renderClouds_corner(0, 1, 1), renderClouds_corner(1, 1, 1), u), v),
      w,
    );
  };
}
