// @file Celestial body meshes: a planet or moon as seen from space or in the sky (outer surface, sea, atmosphere sphere, clouds; no biota).
//
// The space view draws every other planet and moon as it really is, and so does the sky seen from the ground for each
// far body at least `GROUND_MIN_PIXELS` in radius on screen (smaller ones stay plain spheres): where the plain sphere
// would be and as big, turned as it really is, with its clouds and storms, blended into a bright sky by a veil
// (renderSkyDome_veil). Built from the same ground heights, materials and sea the
// game would build on landing (renderTerrain), plus its atmosphere sphere (a thin shell glowing at the rim, lit on the
// sun's side; raised to hold every cloud puff; renderBodiesAir) and its own clouds (a renderWeather layer); the veil sits `veilGap` past
// the atmosphere sphere. The planet left behind gets the same atmosphere sphere.
// Biota are never drawn here (only on the CB landed on). Built once per body and kept until the game changes; its caves
// are added when the ship comes near (renderBodies_addCaves).
import * as THREE from 'three';
import type { RenderCloudsLook } from './renderClouds';
import type { RenderOrbitsInput } from './renderOrbits';
import { renderOrbits_bodyTurn } from './renderOrbits';
import { renderQuality_on } from './renderQuality';
import { renderRingPlace_frame } from './renderRingPlace';
import { renderSkyDome_fadeBody, renderSkyDome_veil } from './renderSkyDome';
import { renderSun_create } from './renderSun';
import type { RenderWorldSky } from './renderWorld';
import type { RenderGrassField } from './renderGrass';
import { renderGrass_groundTint } from './renderGrass';
import type { RenderTerrainInput } from './renderTerrain';
import type { RenderThingsThing } from './renderThings';
import { renderTerrain_addCaves, renderTerrain_build } from './renderTerrain';
import type { RenderWeatherFrame, RenderWeatherLayer } from './renderWeather';
import { renderWeather_CONFIG, renderWeather_dispose, renderWeather_drawLayer, renderWeather_layer, renderWeather_top } from './renderWeather';
import type { RenderBodiesAir } from './renderBodiesAir';
import { renderBodiesAir_height, renderBodiesAir_light, renderBodiesAir_setPlanet, renderBodiesAir_sphere } from './renderBodiesAir';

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
  /** The ball blending it into a bright sky (shown on the ground only). */
  veil: THREE.Mesh;
  /** Its veil's radius over its ground radius: how far past its sphere it reaches, air and clouds included. */
  outer: number;
  /** Its caves are built (or it has none). */
  caves: boolean;
}

const built = new Map<number, RenderBodiesBuilt>();
/** What the bodies and their rings hang on. */
let holder: THREE.Object3D | null = null;
const light = new THREE.Color();
/** On the ground: a far body drawn as it is once its disc is at least this many pixels in radius (else a plain sphere). */
const GROUND_MIN_PIXELS = 3;
/** On the ground: share of the distance between two far bodies their drawn outer spheres may fill together. */
const APART_KEEP = 0.95;
/** On the ground this frame: the far bodies drawn as they are, where and how big (renderBodies_spheres picks them). */
const groundShown: { index: number; position: THREE.Vector3; radius: number }[] = [];
const TURN = new THREE.Quaternion();
const AT = new THREE.Vector3();
/** How a far body's surface differs from one stood on: no tides, no rock mask, its caves later. */
const FAR = { tideReach: 0, tideResponse: 0, far: true, cavesLater: true };
/** Keeps exactly these bodies built (new ones built under `parent`, missing ones freed). Same scene object = kept. */
export function renderBodies_set(parent: THREE.Object3D, scenes: readonly RenderBodiesScene[]): void {
  holder = parent;
  const wanted = new Map(scenes.map((scene) => [scene.index, scene]));
  for (const [index, body] of built) {
    if (wanted.get(index) === body.scene) continue;
    renderBodies_free(body);
    built.delete(index);
  }
  for (const scene of scenes) {
    if (built.has(scene.index)) continue;
    const tint = scene.grass ? renderGrass_groundTint(scene.grass, scene.ground.length) : undefined;
    const group = renderTerrain_build({ ...scene, ...FAR, tint });
    const airHeight = scene.air ? renderBodiesAir_height(scene.air, scene.clouds) : 0;
    if (scene.air) group.add(renderBodiesAir_sphere(scene.radius, airHeight, scene.air));
    const weather = renderWeather_layer(group, scene.radius, scene.clouds);
    // The veil: a fixed step past the atmosphere sphere (without air, past the ground and clouds).
    let top = 0;
    for (const z of scene.ground) top = Math.max(top, z * scene.zUnitSize);
    const reach = Math.max(top, airHeight, scene.clouds ? renderWeather_top(scene.clouds) : 0);
    const outer = scene.radius + reach + renderWeather_CONFIG.veilGap;
    const veil = renderSkyDome_veil(outer);
    group.add(veil);
    group.visible = false;
    parent.add(group);
    built.set(scene.index, { scene, group, weather, veil, outer: outer / scene.radius, caves: !scene.cave });
  }
}

/** The ship comes near a body: its holes and caves are built now (once). Returns the body when they just were. */
export function renderBodies_addCaves(index: number): THREE.Group | null {
  const body = built.get(index);
  if (!body || body.caves) return null;
  body.caves = true;
  renderTerrain_addCaves(body.group, { ...body.scene, ...FAR });
  return body.group;
}

/** This body is built (drawn instead of a plain sphere). */
export function renderBodies_has(index: number): boolean {
  return built.has(index);
}

/** Each frame: the light's direction and color (every atmosphere sphere) and the view's space share (0 ground … 1
 * space: the entered planet's sphere fades with it); hides every built body (renderBodies_show brings back those seen). */
export function renderBodies_begin(sunDir: THREE.Vector3, sunColor: THREE.Color, space: number, tick: number): void {
  light.copy(sunColor);
  renderBodiesAir_light(sunDir, sunColor, space, tick);
  for (const body of built.values()) body.group.visible = false;
}

/** The entered planet's atmosphere sphere (renderBodiesAir), under its surface group; null = no air. */
export function renderBodies_setPlanetAir(parent: THREE.Object3D, radius: number, air: RenderBodiesAir | null, clouds: RenderCloudsLook | null): void {
  renderBodiesAir_setPlanet(parent, radius, air, clouds);
}

/** Shows a built body at its place and turn this frame, its clouds at the fractional tick t;
 * `radius`: drawn this big (the sky seen from the ground), else as big as it is. */
export function renderBodies_show(index: number, position: THREE.Vector3, turn: THREE.Quaternion, weather: RenderWeatherFrame | null, t: number, dt: number, radius?: number): void {
  const body = built.get(index);
  if (!body) return;
  body.group.visible = true;
  body.group.position.copy(position);
  body.group.quaternion.copy(turn);
  body.group.scale.setScalar(radius === undefined ? 1 : radius / body.scene.radius);
  body.veil.visible = radius !== undefined;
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
 * The sky's bodies: suns as renderSun draws them, planets and moons as plain spheres (on the ground: far discs). A
 * planet or moon built as it is (renderBodies_set) takes its sphere's place: in space always, on the ground once its
 * disc is `GROUND_MIN_PIXELS` or more in radius (`pixelsPerRadian`: the view's pixels per radian across), then placed by
 * renderBodies_placeSky.
 */
export function renderBodies_spheres(group: THREE.Group, bodies: RenderWorldSky['bodies'], space: boolean, pixelsPerRadian: number): void {
  groundShown.length = 0;
  const shrink = space ? [] : renderBodies_apart(bodies);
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
    const radius = space ? body.radius : body.radius * shrink[i];
    mesh.scale.setScalar(radius);
    const real = !isStar && body.index !== undefined && built.has(body.index)
      && (space || (renderQuality_on('skyBodies') && (radius / Math.max(1, mesh.position.length())) * pixelsPerRadian >= GROUND_MIN_PIXELS));
    if (real && !space) groundShown.push({ index: body.index!, position: mesh.position, radius });
    mesh.visible = !real;
  });
}

/**
 * On the ground the sky's bodies are drawn closer and larger than life (renderSky_surface), so a moon could reach into
 * its planet's air: each planet's or moon's share of its drawn radius, shrunk just enough that no two of them (air,
 * clouds and veil included) touch.
 */
function renderBodies_apart(bodies: RenderWorldSky['bodies']): number[] {
  const shrink = bodies.map(() => 1);
  const outer = bodies.map((b) => (b.isStar ?? b.radius > 50) ? 0 : b.radius * (b.index !== undefined ? built.get(b.index)?.outer ?? 1 : 1));
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const reach = outer[i] + outer[j];
      if (outer[i] === 0 || outer[j] === 0) continue;
      const [a, b] = [bodies[i].position, bodies[j].position];
      const apart = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * APART_KEEP;
      if (apart >= reach) continue;
      const f = apart / reach;
      shrink[i] = Math.min(shrink[i], f);
      shrink[j] = Math.min(shrink[j], f);
    }
  }
  return shrink;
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

/** Space view: every built body (not the planet left behind) where it stands, turned as it really is, with its clouds; every ring. */
export function renderBodies_place(
  orbits: RenderOrbitsInput,
  bodies: readonly { position: THREE.Vector3; index: number }[],
  frameTick: number,
  weather: ReadonlyMap<number, RenderWeatherFrame | null> | null,
  t: number,
  dt: number,
): void {
  if (holder) renderRingPlace_frame(holder, orbits, t, frameTick, light);
  for (const body of bodies) {
    if (body.index < 0 || body.index === orbits.here || !built.has(body.index)) continue;
    renderOrbits_bodyTurn(orbits, body.index, t, frameTick, TURN);
    renderBodies_show(body.index, AT.copy(body.position), TURN, weather?.get(body.index) ?? null, t, dt);
  }
}

/** On the ground: the far bodies picked by renderBodies_spheres, where their spheres would be and as big, turned as they really are at tick t, with their clouds; every ring. */
export function renderBodies_placeSky(orbits: RenderOrbitsInput, weather: ReadonlyMap<number, RenderWeatherFrame | null> | null, t: number, dt: number): void {
  if (holder) renderRingPlace_frame(holder, orbits, t, null, light);
  for (const body of groundShown) {
    renderOrbits_bodyTurn(orbits, body.index, t, t, TURN);
    renderBodies_show(body.index, AT.copy(body.position), TURN, weather?.get(body.index) ?? null, t, dt, body.radius);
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
