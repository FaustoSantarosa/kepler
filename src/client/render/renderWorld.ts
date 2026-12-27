// @file The renderer's whole contract: set up, set the planet scene, draw a frame (things, follow camera, sky). Plain data in.
//
// Nothing outside this folder sees Three.js (decision 0006), so a different renderer only has to replace this folder.
import { renderViewport_watch } from './renderViewport';
import * as THREE from 'three';
import { renderLight_aim, renderLight_create, renderLight_sunShadow } from './renderLight';
import { renderLiquidPlain_set } from './renderLiquidPlain';
import { renderSkyLight_NIGHT, renderSkyLight_update } from './renderSkyLight';
import { type RenderSwarmsNow, renderSwarms_init, renderSwarms_update } from './renderSwarms';
import { type RenderBubblesBubble, renderBubbles_init, renderBubbles_update } from './renderBubbles';
import { type RenderCloudsLook, renderClouds_setLight } from './renderClouds';
import { type RenderWeatherFrame, renderWeather_build, renderWeather_update } from './renderWeather';
import { renderWeatherWind_update } from './renderWeatherWind';
import { renderWorldFallLight_set } from './renderWorldFallLight';
import { renderGlare_update } from './renderGlare';
import { renderLog_attach } from './renderLog';
import { renderBolts_play, renderBolts_update } from './renderBolts';
import { type RenderFlareNow, renderFlare_init, renderFlare_update } from './renderFlare';
import { renderGas_init, renderGas_update } from './renderGas';
import { renderQuality_antialias, renderQuality_frame, renderQuality_on } from './renderQuality';
import { renderSpotShadow_update } from './renderSpotShadow';
import { renderStarTrails_update } from './renderStarTrails';
import { type RenderAssetsCast, renderAssets_set } from './renderAssets';
import { renderStars_create, renderStars_setSeed, renderStars_update } from './renderStars';
import { renderWaitingRoom_init } from './renderWaitingRoom';
import { type RenderKindsKind, renderKinds_set } from './renderKinds';
import { renderRobotCraft_update } from './renderRobotCraft';
import { renderSkyDome_create, renderSkyDome_setHaze } from './renderSkyDome';
import { type RenderGrassField, renderGrass_shadows } from './renderGrass';
import { renderPlanet_enter, renderPlanet_free } from './renderPlanet';
import { renderStill_changed, renderStill_drawn, renderStill_hold, renderStill_turn } from './renderStill';
import { renderStock_holder, renderStock_run } from './renderStock';
import { renderWarm_isPlacing, renderWarm_start } from './renderWarm';
import { renderBiotaView_frame, renderBiotaView_setWorld } from './renderBiotaView';
import { renderGrassWind_set, renderGrassWind_tick } from './renderGrassWind';
import type { RenderShapesLook } from './renderShapes';
import { renderLiquid_setTide, renderLiquid_tick } from './renderLiquid';
import type { RenderLitterPile } from './renderLitter';
import { renderContour_draw } from './renderContour';
import { renderCells_setThings, renderCells_setWorld } from './renderCells';
import { type RenderCaveViewWorld, renderCaveView_mask, renderCaveView_open, renderCaveView_setWorld, renderCaveView_viewer } from './renderCaveView';
import { renderCamera_setSpace, renderCamera_spaceShare, renderCamera_worldPose } from './renderCamera';
import { renderWorldCamera_init, renderWorldCamera_place, renderWorldCamera_speaker, renderWorldCamera_top } from './renderWorldCamera';
import { type RenderMarkersAim, type RenderMarkersBody, renderMarkers_init, renderMarkers_update } from './renderMarkers';
import { type RenderBodiesScene, type RenderBodiesThing, renderBodies_begin, renderBodies_setPlanetAir, renderBodies_place, renderBodies_placeSky, renderBodies_set, renderBodies_spheres, renderBodies_withoutBiota } from './renderBodies';
import { type RenderOrbitsInput, type RenderOrbitsWarp, renderOrbits_center, renderOrbits_ship, renderOrbits_sky, renderOrbits_skyTurn, renderOrbits_tick, renderOrbits_turn, renderOrbits_warp } from './renderOrbits';
import { type RenderThingsAction, type RenderThingsThing, renderThings_get, renderThings_init, renderThings_pack, renderThings_play, renderThings_setLooks, renderThings_update } from './renderThings';
import { renderThingsPlace_setFirstNeighbors } from './renderThingsPlace';

export type RenderWorldVec3 = [number, number, number]; // x, y, z

/** The planet: given when a flight starts (or the crew lands somewhere else). */
export interface RenderWorldScene extends RenderCaveViewWorld {
  /** "run/body": what is built for this CB is kept for the run (renderStock); missing (labs) = nothing kept. */
  key?: string;
  firstNeighbor: Int32Array;
  /** The planet's grass kinds and tufts per cell; missing = no grass. */
  grass?: RenderGrassField;
  kinds?: RenderKindsKind[]; // what the CB's rocks, trees, fruit… look like (renderKinds)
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
  air?: RenderBodiesScene['air'];
}

export type RenderWorldBodyScene = RenderBodiesScene;
/** An action that just happened: plays its animation once on that thing. */
export interface RenderWorldAction {
  thingId: number;
  action: RenderThingsAction | 'shot' | 'magic';
  /** Direction of the action from the facing (radians, + = left); used by bump. Of a shot or magic: whom it reaches (renderBolts). */
  angle?: number;
}

/** Other bodies and the star, in the planet's frame (world units). */
export interface RenderWorldSky {
  sunDirection: RenderWorldVec3;
  /** label: the body's tag (kind sign and index); index: its index in the solar system (space view: aim contours). */
  bodies: { position: RenderWorldVec3; radius: number; color: number; isStar?: boolean; label?: string; index?: number }[];
}

export interface RenderWorldFrame {
  things: readonly RenderBodiesThing[]; litter?: readonly RenderLitterPile[]; // litter: matter, seeds, spores on the ground (the same list until it changes)
  /** Thing id the camera follows (0 = show the whole planet). */
  followId: number; talkId?: number; // talkId: whom it is in a conversation with (renderCameraTalk)
  shipId?: number; boarding?: boolean; // boarding: the player is climbing into it (renderCameraDoor); shipId: the ship whose open door shines, and the start's camera stands in front of (gameViewDoor_lit)
  start?: boolean; // the flight just began: the camera stands in front of the ship until this ends
  /** The game tick the things are from; the sky and the flying ship are drawn between it and the next. */
  tick?: number;
  gameTick?: number; // the game's own (`tick` is the sky's, still in part of a warp): the flying ship's glide; default `tick`
  /** The solar system (sun, bodies, the planet's spin); null = a fixed sun, no bodies. */
  orbits?: RenderOrbitsInput | null;
  /** With no followed thing: where the camera looks from (radians, world units). Default: front, 4 radii away. */
  overview?: { yaw: number; pitch: number; distance: number };
  bubbles?: readonly RenderBubblesBubble[]; // NPC speech shown above things
  actions?: readonly RenderWorldAction[]; // since the last frame (each plays its animation once)
  /**
   * Space view (flying aboard the ship): black sky, far bodies at true scale with warp aim contours, the ship's heading line,
   * camera behind the ship's nose. Everything is drawn in the planet's frame at `frameTick` (take-off), which does not
   * spin: the planet left behind, its things and clouds turn instead.
   */
  space?: boolean;
  frameTick?: number;
  /** Tide pullers (worldTide, up to 4): direction to each in the planet's frame, bulge height in world units. */
  tide?: readonly { dir: [number, number, number]; height: number }[];
  swarms?: RenderSwarmsNow | null; // the planet's insect swarms now (their middles; the graphics card makes them dance)
  marked?: readonly number[]; // things J and K would act on: a white contour, depth tested (renderContour)
  flares?: readonly RenderFlareNow[] | null; // the emergency flares in the air (renderFlare)
  /** The weather now (clouds between two steps, the wind at the viewer); missing = no clouds, grass turns round. */
  weather?: RenderWeatherFrame | null;
  /** Space view: the warp under way (null/missing = none): the view narrows by its distance and looks at its body (renderCameraWarp). */
  warp?: RenderOrbitsWarp | null;
  /** Space view: the body whose gravity holds the ship (-1/missing none): the camera faces it. */
  pullBody?: number;
  starTrails?: boolean; // space view: star trails in a warp (renderStarTrails)
  /** Space view, not warping: the warp's aim (renderMarkers): tangent of the disc's angle, targeted body index (-1 none), J would warp. */
  aim?: RenderMarkersAim | null;
  /** Each other planet's and moon's clouds now (by system index; missing = clear), in space and in the sky seen from the ground. */
  bodyWeather?: ReadonlyMap<number, RenderWeatherFrame | null>;
}

export type RenderWorldThing = RenderThingsThing;
let renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera;
let sun: THREE.DirectionalLight, ambient: THREE.HemisphereLight;
let planetGroup: THREE.Group | null = null;
/** The planet's grass (hidden in space: no biota from there). */
let planetGrass: THREE.Object3D | null = null;
/** Other planets and moons drawn from space (renderBodies), kept in the scene frame like bodiesGroup. */
let celestialGroup: THREE.Group;
/** Holds the planet, its things and clouds: turned by frame.turn in the space view. */
let frameGroup: THREE.Group, thingsGroup: THREE.Group, bodiesGroup: THREE.Group;
let stars: THREE.Points, skyDome: THREE.Mesh;
const SKY_TURN = new THREE.Quaternion(); // the star field's turn this frame (reused)
let haze = 1; // how much air lights this planet's sky (RenderWorldScene.haze)
/** Half the width of the square the sun's shadows cover, around the viewer (world units). */
const SHADOW_HALF_SIZE = 11;
let radius = 10;
let [skyColor, skyMiddleColor] = [new THREE.Color(0x6fa8dc), new THREE.Color(0x6fa8dc)];
let daylight = 1; // at the viewer (0 night … 1 day), as last lit
/** The scene's background color (the star trails' picture takes its place while shown). */
const background = new THREE.Color(0x0b1026);

export function renderWorld_create(container: HTMLElement): void {
  renderer = renderLog_attach(new THREE.WebGLRenderer({ antialias: renderQuality_antialias(), stencil: true }));
  renderQuality_frame(renderer);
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
  frameGroup = new THREE.Group().add((thingsGroup = new THREE.Group()));
  for (const still of [scene, frameGroup, thingsGroup]) renderStill_hold(still);
  renderGas_init(thingsGroup);
  renderSwarms_init(thingsGroup);
  renderFlare_init(thingsGroup);
  scene.add((celestialGroup = new THREE.Group()));
  stars = renderStars_create();
  skyDome = renderSkyDome_create();
  scene.add(skyDome, frameGroup, (bodiesGroup = new THREE.Group()), stars);
  renderMarkers_init(container, scene);
  scene.add(renderStock_holder());
  renderWarm_start(renderer, scene, camera);
  renderWorldCamera_init(scene);
  renderWaitingRoom_init(renderer);
  renderViewport_watch(renderer, camera);
}

/** Replaces the planet being shown. */
export function renderWorld_setScene(world: RenderWorldScene): void {
  renderStock_run(world.key ?? '');
  renderStill_changed();
  if (planetGroup) renderPlanet_free(planetGroup, planetGrass);
  radius = world.radius;
  skyColor = new THREE.Color(world.skyColor);
  skyMiddleColor = new THREE.Color(world.skyMiddleColor ?? world.skyColor);
  haze = world.haze ?? 1;
  renderSkyDome_setHaze(haze);
  renderBiotaView_setWorld(world);
  ({ group: planetGroup, grass: planetGrass } = renderPlanet_enter(world));
  renderBodies_setPlanetAir(planetGroup, world.radius, world.air ?? null, world.clouds ?? null);
  frameGroup.add(planetGroup);
  renderWeather_build(frameGroup, radius, world.clouds ?? null);
  renderGrassWind_set(world.wind ?? 1);
  renderStars_setSeed(stars, world.starSeed ?? 12345);
  renderAssets_set(world.cast);
  renderKinds_set(world.kinds);
  renderThings_init(thingsGroup, world, world.key);
  renderThingsPlace_setFirstNeighbors(world.firstNeighbor);
  renderThings_setLooks(world.looks);
  renderCells_setWorld(world, world.looks);
  renderCaveView_setWorld(world, thingsGroup);
}

export function renderWorld_draw(frame: RenderWorldFrame, dt: number): void {
  renderQuality_frame(renderer);
  renderLiquidPlain_set(!renderQuality_on('richSea'));
  renderCamera_setSpace(camera, !!frame.space);
  const t = renderOrbits_tick(frame.tick ?? 0, dt);
  const orbits = frame.orbits ?? null;
  const frameTick = frame.space && orbits ? (frame.frameTick ?? frame.tick ?? 0) : null;
  renderStill_turn(frameGroup, orbits && frameTick !== null ? renderOrbits_turn(orbits, t, frameTick) : 0);
  renderCaveView_viewer(frame.things.find((thing) => thing.id === frame.followId), dt);
  renderCells_setThings(frame.things);
  // Biota (grass, rocks, life, robots) only on the CB landed on: gone once the take-off rise is over, back at touch-down.
  const spaceShare = renderCamera_spaceShare(!!frame.space), biota = !frame.space || spaceShare < 1;
  if (planetGrass) planetGrass.visible = biota;
  renderThings_update(biota ? frame.things : renderBodies_withoutBiota(frame.things), dt, orbits ? (system, turn) => renderOrbits_ship(orbits, t, system, turn) : null, frame.gameTick ?? frame.tick, biota);
  renderRobotCraft_update(thingsGroup, frame.things, renderThings_get, dt); // robots' wheels, helices and sensors, and their crafting, after their glide
  for (const a of frame.actions ?? []) if (!renderBolts_play(thingsGroup, a.thingId, a.action, a.angle ?? 0)) renderThings_play(a.thingId, a.action as RenderThingsAction, a.angle);
  renderBolts_update(thingsGroup, renderThings_get, dt);
  renderFlare_update(frame.flares ?? null, renderThings_pack, dt);
  renderLiquid_setTide(frame.tide ?? []);
  for (const step of [renderLiquid_tick, renderGas_update]) step(dt);
  renderWeather_update(frame.weather ?? null, t, dt);
  renderGrassWind_tick(dt);
  const followed = frame.followId ? renderThings_get(frame.followId) : undefined;
  const view = followed ? renderCamera_worldPose(followed, thingsGroup) : undefined;
  const pull = frame.pullBody ?? -1;
  const warp = frame.warp && orbits && frameTick !== null ? renderOrbits_warp(orbits, frame.warp, t, frameTick) : null;
  renderWorldCamera_place(camera, {
    target: followed, pose: view, overview: frame.overview ?? null, radius, frame: thingsGroup, ship: frame.shipId ? renderThings_get(frame.shipId) : undefined, start: !!frame.start, boarding: !!frame.boarding, speaker: frame.talkId ? renderWorldCamera_speaker(frame.talkId) : null,
    space: frame.space && followed?.userData.flying ? { warp, pulling: spaceBodies.find((b) => pull >= 0 && b.index === pull) ?? null } : null,
  }, dt);
  const sky = orbits ? renderOrbits_sky(orbits, t, frameTick) : null;
  // In space the light comes from the star toward the eye, so whatever is near (the ship, a body warped to) is lit on its true side.
  if (sky && orbits && frameTick !== null) sky.sunDirection = renderOrbits_center(orbits, t, frameTick).sub(camera.position).normalize().toArray() as RenderWorldVec3;
  renderWorld_updateSky(sky, view?.position, !!frame.space, orbits?.here ?? -1, dt);
  renderBodies_begin(sun.position.clone().sub(sun.target.position), sun.color, frame.overview ? 1 : spaceShare, t); // other planets and moons; the planet's air fades with the landing
  if (frame.space && orbits && frameTick !== null) renderBodies_place(orbits, spaceBodies, frameTick, frame.bodyWeather ?? null, t, dt);
  else if (orbits) renderBodies_placeSky(orbits, frame.bodyWeather ?? null, t, dt);
  renderStars_update(stars, camera.position, dt, spaceShare, renderer.getPixelRatio(), orbits ? renderOrbits_skyTurn(orbits, t, frameTick, SKY_TURN) : SKY_TURN.identity());
  const outside = followed && !frame.space && renderCaveView_open() > 0.5 ? followed.position : null;
  renderSwarms_update(frame.swarms ?? null, outside, daylight, dt);
  renderWeatherWind_update(frame.weather?.wind ?? null, outside, dt);
  const trails = !!frame.starTrails && renderQuality_on('starTrails');
  scene.background = renderStarTrails_update(renderer, stars, camera, trails, dt, background) ?? background;
  stars.visible = !trails;
  renderSpotShadow_update(thingsGroup, frame.space || renderQuality_on('shadowMaps') ? null : frame.things, renderThings_get, followed?.position, daylight);
  renderMarkers_update(
    frame.space ? spaceBodies : [],
    frame.space ? (frame.aim ?? null) : null,
    frame.space && view && followed?.userData.flying ? view : null,
    camera, renderer.domElement.clientWidth, renderer.domElement.clientHeight,
  );
  renderWorldFallLight_set(camera, sun, skyColor, daylight, spaceShare, dt);
  renderCaveView_mask(!frame.space, thingsGroup, camera.position);
  renderBiotaView_frame(camera, biota ? (frame.litter ?? null) : null, dt);
  if (renderWarm_isPlacing()) return; // behind the loading screen
  renderer.render(scene, camera);
  renderStill_drawn();
  renderContour_draw(renderer, camera, thingsGroup, frame.marked ?? []);
  renderBubbles_update(frame.bubbles ?? [], renderThings_get, thingsGroup, camera, renderer.domElement.clientWidth, renderer.domElement.clientHeight, radius, frame.talkId ?? 0, renderWorldCamera_top);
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
  renderLight_sunShadow(sun, renderQuality_on('fineShadows'), daylight <= 0 && share <= 0, dt);
  // Near grass casts sun shadows while the sun is up (at night the sun's shadows are too faint to see).
  renderGrass_shadows(viewer && !space && daylight > 0 ? viewer : null);
  renderClouds_setLight(sunDir, sun.color, skyColor, renderSkyLight_NIGHT, share, haze, skyMiddleColor);
  const bodies = sky?.bodies ?? [];
  renderGlare_update(renderer, scene, camera, renderQuality_on('glare') ? bodies.filter((b) => b.isStar) : [], dt);
  spaceBodies = space ? [{ position: new THREE.Vector3(), radius, index: here }, ...bodies.map((b) => ({ position: new THREE.Vector3(...b.position), radius: b.radius, index: b.index ?? -1 }))] : [];
  renderBodies_spheres(bodiesGroup, bodies, space, renderer.domElement.clientHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
}

/** Space view: the other planets and moons drawn as they are (surface, sea, atmosphere sphere, clouds); the same scene
 * objects given again are kept, bodies left out are freed and drawn as plain spheres until given. */
export function renderWorld_setBodies(scenes: readonly RenderWorldBodyScene[]): void {
  renderBodies_set(celestialGroup, scenes);
}
