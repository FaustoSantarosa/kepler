// @file The renderer's whole contract: set up, set the planet scene, draw a frame (things, follow camera, sky). Plain data in.
//
// Nothing outside this folder sees Three.js (decision 0006), so a different renderer only has to replace this folder.
import * as THREE from 'three';
import type { RenderActorAction } from './renderActor';
import { renderLight_aim, renderLight_create } from './renderLight';
import { renderSkyLight_NIGHT, renderSkyLight_update } from './renderSkyLight';
import type { RenderSwarmsSwarm } from './renderSwarms';
import { renderSwarms_init, renderSwarms_update } from './renderSwarms';
import type { RenderBubblesBubble } from './renderBubbles';
import { renderBubbles_init, renderBubbles_update } from './renderBubbles';
import { type RenderCloudsLook, renderClouds_setLight } from './renderClouds';
import { type RenderWeatherFrame, renderWeather_build, renderWeather_update } from './renderWeather';
import { renderGlare_update } from './renderGlare';
import { renderGas_init, renderGas_update } from './renderGas';
import { renderResolution_adapt, renderResolution_pixelRatio, renderResolution_scale } from './renderResolution';
import { renderStarTrails_strength, renderStarTrails_update } from './renderStarTrails';
import { type RenderAssetsCast, renderAssets_set } from './renderAssets';
import { renderStars_create, renderStars_setSeed, renderStars_update } from './renderStars';
import { renderSkyDome_create, renderSkyDome_setHaze } from './renderSkyDome';
import type { RenderGrassField } from './renderGrass';
import { renderGrass_field, renderGrass_groundTint, renderGrass_shadows } from './renderGrass';
import { renderGrassWind_set, renderGrassWind_tick } from './renderGrassWind';
import type { RenderShapesLook } from './renderShapes';
import { renderTerrain_build } from './renderTerrain';
import { renderLiquid_setTide, renderLiquid_tick } from './renderLiquid';
import { renderCells_setThings, renderCells_setWorld } from './renderCells';
import { type RenderCaveViewWorld, renderCaveView_mask, renderCaveView_open, renderCaveView_setWorld, renderCaveView_viewer } from './renderCaveView';
import { renderCamera_follow, renderCamera_setSpace, renderCamera_spaceShare, renderCamera_space, renderCamera_worldPose } from './renderCamera';
import { type RenderMarkersAim, type RenderMarkersBody, renderMarkers_init, renderMarkers_update } from './renderMarkers';
import { type RenderBodiesAir, type RenderBodiesScene, type RenderBodiesThing, renderBodies_begin, renderBodies_place, renderBodies_set, renderBodies_setPlanetAir, renderBodies_spheres, renderBodies_withoutBiota } from './renderBodies';
import { type RenderOrbitsInput, renderOrbits_center, renderOrbits_ship, renderOrbits_sky, renderOrbits_skyTurn, renderOrbits_tick, renderOrbits_turn } from './renderOrbits';
import type { RenderThingsThing } from './renderThings';
import { renderThings_get, renderThings_init, renderThings_play, renderThings_setFirstNeighbors, renderThings_setLooks, renderThings_update } from './renderThings';

/** [x, y, z] */
export type RenderWorldVec3 = [number, number, number];

/** The planet: given when a flight starts (or the crew lands somewhere else). */
export interface RenderWorldScene extends RenderCaveViewWorld {
  firstNeighbor: Int32Array;
  /** The planet's grass kinds and tufts per cell; missing = no grass. */
  grass?: RenderGrassField;
  /** Sky color at full day (from the atmosphere). */
  skyColor: number;
  /** The sky's middle band at full day (per atmosphere); default the sky color. */
  skyMiddleColor?: number;
  /** How much air lights the sky: 0 none (flat dark sky, stars by day) … 1 full (pale horizon, sun glow, sunsets). Default 1. */
  haze?: number;
  looks: Map<string, RenderShapesLook>;
  /** Wind strength 0..1 for grass (default 1; 0 = still air). */
  wind?: number;
  /** The cloud shell (the weather's clouds come per frame); null or missing = clear sky. */
  clouds?: RenderCloudsLook | null;
  /** The game's seed: one star field and crew ship per game, the same from every planet and in space. */
  starSeed?: number;
  cast?: RenderAssetsCast; // the run's models from the story: the crew's, other missions' variations, aliens' (decisions 0025, 0026)
  /** The planet's atmosphere sphere (seen from space); null or missing = no air. */
  air?: RenderBodiesAir | null;
}

export type RenderWorldBodyScene = RenderBodiesScene;

/** An action that just happened: plays its animation once on that thing. */
export interface RenderWorldAction {
  thingId: number;
  action: RenderActorAction;
  /** Direction of the action from the facing (radians, + = left); used by bump. */
  angle?: number;
}

/** Other bodies and the star, in the planet's frame (world units). */
export interface RenderWorldSky {
  sunDirection: RenderWorldVec3;
  /** label: the body's tag (kind sign and index); index: its index in the solar system (space view: aim contours). */
  bodies: { position: RenderWorldVec3; radius: number; color: number; isStar?: boolean; label?: string; index?: number }[];
}

export interface RenderWorldFrame {
  things: readonly RenderBodiesThing[];
  /** Thing id the camera follows (0 = show the whole planet). */
  followId: number;
  /** The game tick the things are from; the sky and the flying ship are drawn between it and the next. */
  tick?: number;
  /** The solar system (sun, bodies, the planet's spin); null = a fixed sun, no bodies. */
  orbits?: RenderOrbitsInput | null;
  /** With no followed thing: where the camera looks from (radians, world units). Default: front, 4 radii away. */
  overview?: { yaw: number; pitch: number; distance: number };
  /** NPC speech shown above things. */
  bubbles?: readonly RenderBubblesBubble[];
  /** Actions since the last frame (each plays its animation once). */
  actions?: readonly RenderWorldAction[];
  /**
   * Space view (flying aboard the ship): black sky, far bodies at true scale with warp aim contours, the ship's heading line,
   * camera behind the ship's nose. Everything is drawn in the planet's frame at `frameTick` (take-off), which does not
   * spin: the planet left behind, its things and clouds turn instead.
   */
  space?: boolean;
  frameTick?: number;
  /** Tide pullers (worldTide, up to 4): direction to each in the planet's frame, bulge height in world units. */
  tide?: readonly { dir: [number, number, number]; height: number }[];
  /** Insect swarms now (their middles; the renderer makes them dance). */
  swarms?: readonly RenderSwarmsSwarm[];
  /** The weather now (clouds between two steps, the wind at the viewer); missing = no clouds, grass turns round. */
  weather?: RenderWeatherFrame | null;
  /** Space view: ticks into a warp (1 = just pressed … 120; 0 = none): the camera's field of view narrows, then eases back. */
  warp?: number;
  /** Space view: the body whose gravity holds the ship (-1/missing none): the camera faces it, its biota show (renderBodies). */
  pullBody?: number;
  /** Space view: star trails in a warp (renderStarTrails). */
  starTrails?: boolean;
  /** Space view, not warping: the warp's aim (renderMarkers): tangent of the disc's angle, targeted body index (-1 none), J would warp. */
  aim?: RenderMarkersAim | null;
  /** Space view: each other planet's and moon's clouds now (by system index; missing = clear). */
  bodyWeather?: ReadonlyMap<number, RenderWeatherFrame | null>;
}

export type RenderWorldThing = RenderThingsThing;

let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let sun: THREE.DirectionalLight;
let ambient: THREE.HemisphereLight;
let planetGroup: THREE.Group | null = null;
/** The planet's grass (hidden in space: no biota from there). */
let planetGrass: THREE.Object3D | null = null;
/** Other planets and moons drawn from space (renderBodies), kept in the scene frame like bodiesGroup. */
let celestialGroup: THREE.Group;
/** Holds the planet, its things and clouds: turned by frame.turn in the space view. */
let frameGroup: THREE.Group;
let thingsGroup: THREE.Group;
let bodiesGroup: THREE.Group;
let stars: THREE.Points;
/** The star field's turn this frame (reused). */
const SKY_TURN = new THREE.Quaternion();
let skyDome: THREE.Mesh;
/** How much air lights this planet's sky (RenderWorldScene.haze). */
let haze = 1;
/** Half the width of the square the sun's shadows cover, around the viewer (world units). */
const SHADOW_HALF_SIZE = 11;
let radius = 10;
let skyColor = new THREE.Color(0x6fa8dc);
let skyMiddleColor = new THREE.Color(0x6fa8dc);
/** Daylight at the viewer (0 night … 1 day), as last lit. */
let daylight = 1;
/** The scene's background color (the star trails' picture takes its place while shown). */
const background = new THREE.Color(0x0b1026);

export function renderWorld_create(container: HTMLElement): void {
  renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
  renderer.setPixelRatio(renderResolution_pixelRatio());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap was removed from three.js (it fell back to this)
  container.appendChild(renderer.domElement);
  renderBubbles_init(container);
  scene = new THREE.Scene();
  scene.background = background;
  camera = new THREE.PerspectiveCamera(60, 1, 0.05, 4000);
  camera.position.set(0, 0, 40);
  ({ sun, ambient } = renderLight_create(SHADOW_HALF_SIZE));
  scene.add(ambient, sun, sun.target);
  frameGroup = new THREE.Group();
  thingsGroup = new THREE.Group();
  frameGroup.add(thingsGroup);
  renderGas_init(thingsGroup);
  renderSwarms_init(thingsGroup);
  bodiesGroup = new THREE.Group();
  celestialGroup = new THREE.Group();
  scene.add(celestialGroup);
  stars = renderStars_create();
  skyDome = renderSkyDome_create();
  scene.add(skyDome, frameGroup, bodiesGroup, stars);
  renderMarkers_init(container, scene);
  renderWorld_resize();
  window.addEventListener('resize', renderWorld_resize);
}

/** Replaces the planet being shown. */
export function renderWorld_setScene(world: RenderWorldScene): void {
  if (planetGroup) frameGroup.remove(planetGroup);
  radius = world.radius;
  skyColor = new THREE.Color(world.skyColor);
  skyMiddleColor = new THREE.Color(world.skyMiddleColor ?? world.skyColor);
  haze = world.haze ?? 1;
  renderSkyDome_setHaze(haze);
  planetGroup = renderTerrain_build({ ...world, tint: world.grass ? renderGrass_groundTint(world.grass, world.ground.length) : undefined });
  const grass = renderGrass_field(world, world.grass);
  if (grass) planetGroup.add(grass);
  planetGrass = grass;
  renderBodies_setPlanetAir(planetGroup, world.radius, world.air ?? null);
  frameGroup.add(planetGroup);
  renderWeather_build(frameGroup, radius, world.clouds ?? null);
  renderGrassWind_set(world.wind ?? 1);
  renderStars_setSeed(stars, world.starSeed ?? 12345);
  renderAssets_set(world.cast);
  renderThings_init(thingsGroup, world);
  renderThings_setFirstNeighbors(world.firstNeighbor);
  renderThings_setLooks(world.looks);
  renderCells_setWorld(world, world.looks);
  renderCaveView_setWorld(world, thingsGroup);
}

export function renderWorld_draw(frame: RenderWorldFrame, dt: number): void {
  renderResolution_adapt(renderer, dt);
  renderCamera_setSpace(camera, !!frame.space);
  const t = renderOrbits_tick(frame.tick ?? 0, dt);
  const orbits = frame.orbits ?? null;
  const frameTick = frame.space && orbits ? (frame.frameTick ?? frame.tick ?? 0) : null;
  frameGroup.rotation.y = orbits && frameTick !== null ? renderOrbits_turn(orbits, t, frameTick) : 0;
  frameGroup.updateMatrixWorld(true);
  renderCaveView_viewer(frame.things.find((thing) => thing.id === frame.followId), dt);
  renderCells_setThings(frame.things);
  // From space no biota (grass, rocks, life, robots), once the take-off rise is over, unless this planet's gravity holds the ship.
  const spaceShare = renderCamera_spaceShare(!!frame.space);
  const biota = !frame.space || spaceShare < 1 || (frame.pullBody ?? -1) === (orbits?.here ?? -1);
  if (planetGrass) planetGrass.visible = biota;
  renderThings_update(biota ? frame.things : renderBodies_withoutBiota(frame.things), dt, orbits ? (system, turn) => renderOrbits_ship(orbits, t, system, turn) : null);
  for (const a of frame.actions ?? []) renderThings_play(a.thingId, a.action, a.angle);
  renderLiquid_setTide(frame.tide ?? []);
  renderLiquid_tick(dt);
  renderGas_update(dt);
  renderWeather_update(frame.weather ?? null, t, dt);
  renderGrassWind_tick(dt);
  const followed = frame.followId ? renderThings_get(frame.followId) : undefined;
  const view = followed ? renderCamera_worldPose(followed, thingsGroup) : undefined;
  const blend = 1 - Math.exp(-8 * dt);
  if (frame.space && view && followed?.userData.flying) {
    renderCamera_space(camera, view, blend, dt, frame.warp ?? 0, (frame.pullBody ?? -1) >= 0 ? spaceBodies : null);
  }
  else renderCamera_follow(camera, followed, view, blend, dt, frame.overview ?? null, radius, thingsGroup);
  const sky = orbits ? renderOrbits_sky(orbits, t, frameTick) : null;
  // In space the light comes from the star toward the eye, so whatever is near (the ship, a body warped to) is lit on its true side.
  if (sky && orbits && frameTick !== null) sky.sunDirection = renderOrbits_center(orbits, t, frameTick).sub(camera.position).normalize().toArray() as RenderWorldVec3;
  renderWorld_updateSky(sky, view?.position, !!frame.space, orbits?.here ?? -1, dt);
  renderBodies_begin(sun.position.clone().sub(sun.target.position), spaceShare); // other planets and moons as they are
  if (frame.space && orbits && frameTick !== null) renderBodies_place(orbits, spaceBodies, frameTick, frame.bodyWeather ?? null, t, dt, frame.pullBody ?? -1);
  renderStars_update(stars, camera.position, dt, spaceShare, renderer.getPixelRatio(), orbits ? renderOrbits_skyTurn(orbits, t, frameTick, SKY_TURN) : SKY_TURN.identity());
  renderSwarms_update(frame.swarms ?? [], followed && !frame.space && renderCaveView_open() > 0.5 ? followed.position : null, daylight, dt);
  const trails = renderStarTrails_update(renderer, stars, camera, !!frame.starTrails, dt);
  stars.visible = !frame.starTrails;
  scene.background = trails ?? background;
  scene.backgroundIntensity = trails ? renderStarTrails_strength() : 1;
  renderMarkers_update(
    frame.space ? spaceBodies : [],
    frame.space ? (frame.aim ?? null) : null,
    frame.space && view && followed?.userData.flying ? view : null,
    camera, renderer.domElement.clientWidth, renderer.domElement.clientHeight,
  );
  renderCaveView_mask(!frame.space, thingsGroup, camera.position);
  renderer.render(scene, camera);
  renderBubbles_update(frame.bubbles ?? [], renderThings_get, thingsGroup, camera, renderer.domElement.clientWidth, renderer.domElement.clientHeight);
}

/** Bodies this frame (space view), the planet left behind at the center included: aim contours, the camera's pulling body. */
let spaceBodies: (RenderMarkersBody & { radius: number })[] = [];

/** Sun light, the sky dome lit for the viewer's spot (fading to black on the way to space), other bodies. */
function renderWorld_updateSky(sky: RenderWorldSky | null, viewer: THREE.Vector3 | undefined, space: boolean, here: number, dt: number): void {
  const sunDir = sky ? new THREE.Vector3(...sky.sunDirection).normalize() : new THREE.Vector3(0.5, 0.7, 0.4).normalize();
  // The shadow box sits on the viewer (or the whole planet in the overview), the light far up the sun's direction.
  const focus = viewer ? viewer.clone() : new THREE.Vector3();
  const half = viewer ? SHADOW_HALF_SIZE : radius * 1.3;
  renderLight_aim({ sun, ambient }, sunDir, focus, half);
  const share = renderCamera_spaceShare(space);
  const up = (viewer ?? camera.position).clone().normalize();
  daylight = renderSkyLight_update({ sun, ambient }, skyDome, background, { sky: skyColor, middle: skyMiddleColor }, camera.position, up, sunDir, share);
  // Near grass casts sun shadows while the sun is up (at night the sun's shadows are too faint to see).
  renderGrass_shadows(viewer && !space && daylight > 0 ? viewer : null);
  renderClouds_setLight(sunDir, sun.color, skyColor, renderSkyLight_NIGHT, share, haze, skyMiddleColor);
  const bodies = sky?.bodies ?? [];
  renderGlare_update(renderer, scene, camera, bodies.filter((b) => b.isStar), dt);
  spaceBodies = space ? [{ position: new THREE.Vector3(), radius, index: here }, ...bodies.map((b) => ({ position: new THREE.Vector3(...b.position), radius: b.radius, index: b.index ?? -1 }))] : [];
  renderBodies_spheres(bodiesGroup, bodies, space);
}

/** Space view: the other planets and moons drawn as they are (surface, sea, atmosphere sphere, clouds); the same scene
 * objects given again are kept, bodies left out are freed and drawn as plain spheres until given. */
export function renderWorld_setBodies(scenes: readonly RenderWorldBodyScene[]): void {
  renderBodies_set(celestialGroup, scenes);
}

/** The renderer's resolution scale now (1 = full; lower when the computer is slow). */
export function renderWorld_scale(): number {
  return renderResolution_scale();
}

function renderWorld_resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
