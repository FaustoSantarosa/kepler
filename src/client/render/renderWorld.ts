// @file The renderer's whole contract: set up, set the planet scene, draw a frame (things, follow camera, sky). Plain data in.
//
// Nothing outside this folder sees Three.js (decision 0006), so a different renderer only has to replace this folder.
import * as THREE from 'three';
import type { RenderActorAction } from './renderActor';
import { renderActor_setNight } from './renderActor';
import { renderLight_aim, renderLight_create, renderLight_daylight, renderLight_surface } from './renderLight';
import type { RenderBubblesBubble } from './renderBubbles';
import { renderBubbles_init, renderBubbles_update } from './renderBubbles';
import type { RenderCloudsLook } from './renderClouds';
import { renderClouds_build, renderClouds_setLight, renderClouds_update } from './renderClouds';
import { renderGas_init, renderGas_update } from './renderGas';
import { renderStars_create, renderStars_setSeed, renderStars_update } from './renderStars';
import { renderSkyDome_create, renderSkyDome_fadeBody, renderSkyDome_hide, renderSkyDome_setHaze, renderSkyDome_update } from './renderSkyDome';
import type { RenderGrassField } from './renderGrass';
import { renderGrass_field, renderGrass_groundTint, renderGrass_shadows } from './renderGrass';
import { renderGrassWind_set, renderGrassWind_tick } from './renderGrassWind';
import type { RenderShapesLook } from './renderShapes';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_build } from './renderTerrain';
import { renderLiquid_setTide, renderLiquid_tick } from './renderLiquid';
import { renderCells_setThings, renderCells_setWorld } from './renderCells';
import { renderCamera_follow, renderCamera_setSpace, renderCamera_space, renderCamera_worldPose } from './renderCamera';
import { renderMarkers_init, renderMarkers_update } from './renderMarkers';
import type { RenderOrbitsInput } from './renderOrbits';
import { renderOrbits_ship, renderOrbits_sky, renderOrbits_skyTurn, renderOrbits_tick, renderOrbits_turn } from './renderOrbits';
import type { RenderMarkersBody } from './renderMarkers';
import type { RenderThingsThing } from './renderThings';
import { renderThings_get, renderThings_init, renderThings_play, renderThings_setFirstNeighbors, renderThings_setLooks, renderThings_update } from './renderThings';

/** [x, y, z] */
export type RenderWorldVec3 = [number, number, number];

/** The planet: given when a flight starts (or the crew lands somewhere else). */
export interface RenderWorldScene extends RenderTerrainInput {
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
  /** Floating clouds; null or missing = clear sky. */
  clouds?: RenderCloudsLook | null;
  /** The game's seed: one star field per game, the same from every planet and in space. */
  starSeed?: number;
}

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
  /** label: shown over the body in the space view (name). */
  bodies: { position: RenderWorldVec3; radius: number; color: number; isStar?: boolean; label?: string }[];
}

export interface RenderWorldFrame {
  things: readonly RenderThingsThing[];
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
   * Space view (flying aboard the ship): black sky, far bodies at true scale with labels, the ship's heading line,
   * camera behind the ship's nose. Everything is drawn in the planet's frame at `frameTick` (take-off), which does not
   * spin: the planet left behind, its things and clouds turn instead.
   */
  space?: boolean;
  frameTick?: number;
  /** Sea tide from a tide-locked moon (worldTide): direction to the moon in the planet's frame, bulge height in world units. */
  tide?: { dir: [number, number, number]; height: number } | null;
  /** Space view: ticks into a warp (1 = just pressed … 120; 0 = none): the camera's field of view narrows, then eases back. */
  warp?: number;
}

export type RenderWorldThing = RenderThingsThing;

let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let sun: THREE.DirectionalLight;
let ambient: THREE.HemisphereLight;
let planetGroup: THREE.Group | null = null;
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
/** Resolution scales tried when frames are slow (weak GPU), from full down. */
const SCALES = [1, 0.85, 0.7, 0.55];
let scaleStep = 0;
let slowSeconds = 0;
let fastSeconds = 0;
/** Half the width of the square the sun's shadows cover, around the viewer (world units). */
const SHADOW_HALF_SIZE = 11;
let radius = 10;
let skyColor = new THREE.Color(0x6fa8dc);
let skyMiddleColor = new THREE.Color(0x6fa8dc);
const nightColor = new THREE.Color(0x0a0e1e);
const spaceColor = new THREE.Color(0x02030a);

export function renderWorld_create(container: HTMLElement): void {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(renderWorld_pixelRatio());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap was removed from three.js (it fell back to this)
  container.appendChild(renderer.domElement);
  renderBubbles_init(container);
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1026);
  camera = new THREE.PerspectiveCamera(60, 1, 0.05, 4000);
  camera.position.set(0, 0, 40);
  ({ sun, ambient } = renderLight_create(SHADOW_HALF_SIZE));
  scene.add(ambient, sun, sun.target);
  frameGroup = new THREE.Group();
  thingsGroup = new THREE.Group();
  frameGroup.add(thingsGroup);
  renderGas_init(thingsGroup);
  bodiesGroup = new THREE.Group();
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
  frameGroup.add(planetGroup);
  renderClouds_build(frameGroup, radius, world.clouds ?? null);
  renderGrassWind_set(world.wind ?? 1);
  renderStars_setSeed(stars, world.starSeed ?? 12345);
  renderThings_init(thingsGroup, world);
  renderThings_setFirstNeighbors(world.firstNeighbor);
  renderThings_setLooks(world.looks);
  renderCells_setWorld(world, world.looks);
}

export function renderWorld_draw(frame: RenderWorldFrame, dt: number): void {
  renderWorld_adapt(dt);
  renderCamera_setSpace(camera, !!frame.space);
  const t = renderOrbits_tick(frame.tick ?? 0, dt);
  const orbits = frame.orbits ?? null;
  const frameTick = frame.space && orbits ? (frame.frameTick ?? frame.tick ?? 0) : null;
  frameGroup.rotation.y = orbits && frameTick !== null ? renderOrbits_turn(orbits, t, frameTick) : 0;
  frameGroup.updateMatrixWorld(true);
  renderCells_setThings(frame.things);
  renderThings_update(frame.things, dt, orbits ? (system, turn) => renderOrbits_ship(orbits, t, system, turn) : null);
  for (const a of frame.actions ?? []) renderThings_play(a.thingId, a.action, a.angle);
  renderLiquid_setTide(frame.tide?.dir ?? null, frame.tide?.height ?? 0);
  renderLiquid_tick(dt);
  renderGas_update(dt);
  renderGrassWind_tick(dt);
  renderClouds_update(dt);
  const followed = frame.followId ? renderThings_get(frame.followId) : undefined;
  const view = followed ? renderCamera_worldPose(followed, thingsGroup) : undefined;
  const blend = 1 - Math.exp(-8 * dt);
  if (frame.space && view && followed?.userData.flying) renderCamera_space(camera, view, blend, dt, frame.warp ?? 0);
  else renderCamera_follow(camera, followed, view, blend, dt, frame.overview ?? null, radius, thingsGroup);
  renderWorld_updateSky(orbits ? renderOrbits_sky(orbits, t, frameTick) : null, view?.position, !!frame.space);
  renderStars_update(stars, camera.position, dt, !!frame.space, renderer.getPixelRatio(), orbits ? renderOrbits_skyTurn(orbits, t, frameTick, SKY_TURN) : SKY_TURN.identity());
  renderMarkers_update(
    frame.space ? spaceBodies : [],
    view?.position ?? camera.position,
    frame.space && view && followed?.userData.flying ? view : null,
    camera, renderer.domElement.clientWidth, renderer.domElement.clientHeight,
  );
  renderer.render(scene, camera);
  renderBubbles_update(frame.bubbles ?? [], renderThings_get, thingsGroup, camera, renderer.domElement.clientWidth, renderer.domElement.clientHeight);
}

/** Bodies with labels this frame (space view), for renderMarkers. */
let spaceBodies: RenderMarkersBody[] = [];

/** Sun light, the sky dome lit for the viewer's spot (hidden in space: black sky), other bodies. */
function renderWorld_updateSky(sky: RenderWorldSky | null, viewer: THREE.Vector3 | undefined, space: boolean): void {
  const sunDir = sky ? new THREE.Vector3(...sky.sunDirection).normalize() : new THREE.Vector3(0.5, 0.7, 0.4).normalize();
  // The shadow box sits on the viewer (or the whole planet in the overview), the light far up the sun's direction.
  const focus = viewer ? viewer.clone() : new THREE.Vector3();
  const half = viewer ? SHADOW_HALF_SIZE : radius * 1.3;
  renderLight_aim({ sun, ambient }, sunDir, focus, half);
  if (space) {
    // Out of the air: black sky, every star, full sunlight on whatever faces the star.
    (scene.background as THREE.Color).copy(spaceColor);
    renderSkyDome_hide(skyDome);
    sun.intensity = 2.4;
    ambient.intensity = 0.25;
    renderActor_setNight(0);
    renderGrass_shadows(null);
  } else {
    const up = viewer ? viewer.clone().normalize() : camera.position.clone().normalize();
    const daylight = renderLight_daylight(up, sunDir);
    // At night the crew's chest lamps are the main lights (renderActorLamp); sky and sun stay faint.
    renderLight_surface({ sun, ambient }, daylight, scene.background as THREE.Color, skyColor, nightColor);
    renderSkyDome_update(skyDome, camera.position, up, sunDir, daylight, skyColor, skyMiddleColor, nightColor, sun.color, false);
    // Near grass casts sun shadows while the sun is up (at night the sun's shadows are too faint to see).
    renderGrass_shadows(viewer && daylight > 0 ? viewer : null);
  }

  renderClouds_setLight(sunDir, sun.color, skyColor, nightColor, space, haze, skyMiddleColor);

  const bodies = sky?.bodies ?? [];
  spaceBodies = space ? bodies.filter((b) => b.label).map((b) => ({ position: new THREE.Vector3(...b.position), radius: b.radius, label: b.label ?? '' })) : [];
  while (bodiesGroup.children.length > bodies.length) bodiesGroup.remove(bodiesGroup.children[bodiesGroup.children.length - 1]);
  bodies.forEach((body, i) => {
    let mesh = bodiesGroup.children[i] as THREE.Mesh | undefined;
    const isStar = body.isStar ?? body.radius > 50;
    const key = `${body.radius}|${body.color}|${isStar}`;
    if (!mesh || mesh.userData.key !== key) {
      if (mesh) {
        bodiesGroup.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      // Up close in the space view a body fills the screen: more detail then (still very low poly).
      const material = new THREE.MeshStandardMaterial({ color: body.color, emissive: isStar ? body.color : 0, roughness: 0.9 });
      // Moons and planets fade into a bright sky; the star stays as bright as it is.
      if (!isStar) renderSkyDome_fadeBody(material);
      mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(body.radius, space ? 4 : 1), material);
      mesh.userData.key = key;
      bodiesGroup.children.splice(i, 0, mesh);
      mesh.parent = bodiesGroup;
    }
    mesh.position.set(...body.position);
  });
}

/** The renderer's resolution scale now (1 = full; lower when the computer is slow). */
export function renderWorld_scale(): number {
  return SCALES[scaleStep];
}

function renderWorld_pixelRatio(): number {
  return Math.min(window.devicePixelRatio, 2) * SCALES[scaleStep];
}

/**
 * Adaptive resolution: under ~40 fps for 1.5 s draws fewer pixels; over ~55 fps for 4 s tries more again.
 * Pixels (fill rate) are what weak GPUs run out of first. Very long frames (hidden tab, a pause) are not a measure.
 */
function renderWorld_adapt(dt: number): void {
  if (dt <= 0 || dt >= 0.1) return;
  if (dt > 1 / 40) {
    slowSeconds += dt;
    fastSeconds = 0;
  } else if (dt < 1 / 55) {
    fastSeconds += dt;
    slowSeconds = 0;
  }
  const before = scaleStep;
  if (slowSeconds > 1.5 && scaleStep < SCALES.length - 1) scaleStep++;
  else if (fastSeconds > 4 && scaleStep > 0) scaleStep--;
  if (scaleStep === before) return;
  slowSeconds = fastSeconds = 0;
  renderer.setPixelRatio(renderWorld_pixelRatio());
}

function renderWorld_resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
