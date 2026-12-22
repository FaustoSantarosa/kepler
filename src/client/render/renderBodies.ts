// @file Celestial body meshes: a planet or moon as seen from space (outer surface, sea, atmosphere sphere, clouds; no biota).
//
// The space view draws every other planet and moon as it really is, from the same ground heights, materials and sea the
// game would build on landing (renderTerrain), plus its atmosphere sphere (a thin shell glowing at the rim, lit on the
// sun's side) and its own clouds (a renderWeather layer). The planet left behind gets the same atmosphere sphere.
// Grass, rocks, life forms and robots are never drawn here. Built once per body and kept until the game changes.
import * as THREE from 'three';
import type { RenderCloudsLook } from './renderClouds';
import type { RenderOrbitsInput } from './renderOrbits';
import { renderOrbits_bodyTurn } from './renderOrbits';
import { renderSkyDome_fadeBody } from './renderSkyDome';
import { renderSun_create } from './renderSun';
import type { RenderWorldSky } from './renderWorld';
import type { RenderGrassField } from './renderGrass';
import { renderGrass_groundTint, renderGrass_still } from './renderGrass';
import type { RenderTerrainInput } from './renderTerrain';
import type { RenderThingsThing } from './renderThings';
import { renderTerrain_build } from './renderTerrain';
import type { RenderWeatherFrame, RenderWeatherLayer } from './renderWeather';
import { renderWeather_dispose, renderWeather_drawLayer, renderWeather_layer } from './renderWeather';

/** A body's atmosphere: its height over the surface (world units) and its sky color. */
export interface RenderBodiesAir {
  height: number;
  color: number;
}

/** One planet or moon to draw from space: its surface (no grass), its air and its cloud look. */
export interface RenderBodiesScene extends RenderTerrainInput {
  /** Its index in the solar system. */
  index: number;
  air: RenderBodiesAir | null;
  clouds: RenderCloudsLook | null;
  /** Its grass field: only the ground tint under the grass is drawn (as on landing), never the grass. */
  grass?: RenderGrassField;
}

interface RenderBodiesBuilt {
  scene: RenderBodiesScene;
  group: THREE.Group;
  weather: RenderWeatherLayer;
  /** Its grass, built the first time its gravity holds the ship (undefined = not yet, null = none). */
  grass?: THREE.Group | null;
}

const built = new Map<number, RenderBodiesBuilt>();
let planetAir: THREE.Mesh | null = null;
const TURN = new THREE.Quaternion();
const AT = new THREE.Vector3();
/** The direction to the light in the drawn frame, shared by every atmosphere sphere. */
const sunUniform = { value: new THREE.Vector3(0, 1, 0) };
/** 0 on the ground … 1 in space (renderCamera_spaceShare): atmospheres are thicker seen from space. */
const spaceUniform = { value: 0 };

/** An atmosphere's opacity seen from space: across its face and added at its rim (on the ground 0.06 and 0.8). */
const ATMOSPHERE_SPACE = { face: 0.3, rim: 0.95 };

const VERTEX = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uColor;
uniform float uSpace;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec3 n = normalize(vNormal);
  // Thicker where the eye looks along the shell (the rim), faint across the face; dark on the night side.
  float rim = pow(1.0 - abs(dot(n, normalize(vView))), 2.5);
  float lit = smoothstep(-0.3, 0.35, dot(n, uSunDir));
  // Seen from space the air is thicker (less see-through); it fades between the two over take-off and landing.
  float alpha = (mix(0.06, ATMOSPHERE_FACE, uSpace) + mix(0.8, ATMOSPHERE_RIM, uSpace) * rim) * lit;
  gl_FragColor = vec4(uColor * (0.7 + 0.6 * rim), alpha);
}`;

/** An atmosphere sphere of this outer radius and color (seen from outside only: invisible from within the air). */
export function renderBodies_atmosphere(radius: number, color: number): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uSunDir: sunUniform, uColor: { value: new THREE.Color(color) }, uSpace: spaceUniform },
    defines: { ATMOSPHERE_FACE: ATMOSPHERE_SPACE.face.toFixed(3), ATMOSPHERE_RIM: ATMOSPHERE_SPACE.rim.toFixed(3) },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 5), material);
  mesh.renderOrder = 3; // after the sea
  return mesh;
}

/** Keeps exactly these bodies built (new ones built under `parent`, missing ones freed). Same scene object = kept. */
export function renderBodies_set(parent: THREE.Object3D, scenes: readonly RenderBodiesScene[]): void {
  const wanted = new Map(scenes.map((scene) => [scene.index, scene]));
  for (const [index, body] of built) {
    if (wanted.get(index) === body.scene) continue;
    renderBodies_free(body);
    built.delete(index);
  }
  for (const scene of scenes) {
    if (built.has(scene.index)) continue;
    const tint = scene.grass ? renderGrass_groundTint(scene.grass, scene.ground.length) : undefined;
    const group = renderTerrain_build({ ...scene, tint, tideReach: 0, tideResponse: 0, far: true });
    if (scene.air) group.add(renderBodies_atmosphere(scene.radius + scene.air.height, scene.air.color));
    const weather = renderWeather_layer(group, scene.radius, scene.clouds);
    group.visible = false;
    parent.add(group);
    built.set(scene.index, { scene, group, weather });
  }
}

/** This body is built (drawn instead of a plain sphere). */
export function renderBodies_has(index: number): boolean {
  return built.has(index);
}

/** Each frame: the light's direction and how far into space the view is (every atmosphere sphere); hides every built body (renderBodies_show brings back those seen). */
export function renderBodies_begin(sunDir: THREE.Vector3, spaceShare: number): void {
  sunUniform.value.copy(sunDir).normalize();
  spaceUniform.value = spaceShare;
  for (const body of built.values()) body.group.visible = false;
}

/** The entered planet's atmosphere sphere (seen from outside only, so from space), under its surface group; null = no air. */
export function renderBodies_setPlanetAir(parent: THREE.Object3D, radius: number, air: RenderBodiesAir | null): void {
  if (planetAir) {
    planetAir.parent?.remove(planetAir);
    planetAir.geometry.dispose();
    (planetAir.material as THREE.Material).dispose();
  }
  planetAir = air ? renderBodies_atmosphere(radius + air.height, air.color) : null;
  if (planetAir) parent.add(planetAir);
}

/** Shows a built body at its place and turn this frame, its clouds at the fractional tick t; `biota`: its grass too. */
export function renderBodies_show(index: number, position: THREE.Vector3, turn: THREE.Quaternion, weather: RenderWeatherFrame | null, t: number, dt: number, biota: boolean): void {
  const body = built.get(index);
  if (!body) return;
  if (biota && body.grass === undefined) {
    body.grass = renderGrass_still(body.scene, body.scene.grass);
    if (body.grass) body.group.add(body.grass);
  }
  if (body.grass) body.grass.visible = biota;
  body.group.visible = true;
  body.group.position.copy(position);
  body.group.quaternion.copy(turn);
  renderWeather_drawLayer(body.weather, weather, t, dt);
}

function renderBodies_free(body: RenderBodiesBuilt): void {
  renderWeather_dispose(body.weather);
  body.group.parent?.remove(body.group);
  body.group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
  });
}

/**
 * The sky's bodies: suns as renderSun draws them, planets and moons as plain spheres (on the ground: far discs). In
 * space a planet or moon built as it is (renderBodies_set) takes its sphere's place.
 */
export function renderBodies_spheres(group: THREE.Group, bodies: RenderWorldSky['bodies'], space: boolean): void {
  while (group.children.length > bodies.length) {
    const extra = group.children[group.children.length - 1];
    group.remove(extra);
    renderBodies_freeSphere(extra);
  }
  bodies.forEach((body, i) => {
    let mesh = group.children[i] as THREE.Mesh | undefined;
    const isStar = body.isStar ?? body.radius > 50;
    // Built at radius 1 and scaled: on the ground the drawn radius changes a little every frame.
    const key = `${body.color}|${isStar}|${space}`;
    if (!mesh || mesh.userData.key !== key) {
      if (mesh) {
        group.remove(mesh);
        renderBodies_freeSphere(mesh);
      }
      mesh = isStar ? renderSun_create(body.color) : renderBodies_sphere(body.color, space);
      mesh.userData.key = key;
      group.children.splice(i, 0, mesh);
      mesh.parent = group;
    }
    mesh.position.set(...body.position);
    mesh.scale.setScalar(body.radius);
    mesh.visible = !(space && !isStar && body.index !== undefined && built.has(body.index));
  });
}

/** A planet or moon as a plain ball of radius 1; it fades into a bright sky. */
function renderBodies_sphere(color: number, space: boolean): THREE.Mesh {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  renderSkyDome_fadeBody(material);
  // Up close in the space view a body fills the screen: more detail then (still very low poly).
  return new THREE.Mesh(new THREE.IcosahedronGeometry(1, space ? 4 : 1), material);
}

/** Frees a sky ball (a sun's halo too). */
function renderBodies_freeSphere(ball: THREE.Object3D): void {
  ball.traverse((object) => {
    const mesh = object as THREE.Mesh;
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  });
}

/** Space view: every built body (not the planet left behind) where it stands, turned as it really is, with its clouds; the one whose gravity holds the ship (`pulling`) with its grass. */
export function renderBodies_place(
  orbits: RenderOrbitsInput,
  bodies: readonly { position: THREE.Vector3; index: number }[],
  frameTick: number,
  weather: ReadonlyMap<number, RenderWeatherFrame | null> | null,
  t: number,
  dt: number,
  pulling: number,
): void {
  for (const body of bodies) {
    if (body.index < 0 || body.index === orbits.here || !built.has(body.index)) continue;
    renderOrbits_bodyTurn(orbits, body.index, t, frameTick, TURN);
    renderBodies_show(body.index, AT.copy(body.position), TURN, weather?.get(body.index) ?? null, t, dt, body.index === pulling);
  }
}

/** A thing to draw, marked biota (grass, rocks, life, robots, loose things: hidden from space) or not (ships, domes). */
export type RenderBodiesThing = RenderThingsThing & { biota?: boolean };

/** The list without biota, the same array again for the same list (new targets only per tick). */
export function renderBodies_withoutBiota(things: readonly RenderBodiesThing[]): readonly RenderThingsThing[] {
  if (withoutBiota.from !== things) withoutBiota = { from: things, list: things.filter((thing) => !thing.biota) };
  return withoutBiota.list;
}

let withoutBiota: { from: readonly RenderBodiesThing[] | null; list: readonly RenderThingsThing[] } = { from: null, list: [] };
