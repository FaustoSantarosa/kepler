// @file The renderer's whole contract: set up, set the planet scene, draw a frame (things, follow camera, sky). Plain data in.
//
// Nothing outside this folder sees Three.js (decision 0006), so a different renderer only has to replace this folder.
import * as THREE from 'three';
import type { RenderActorAction } from './renderActor';
import type { RenderBubblesBubble } from './renderBubbles';
import { renderBubbles_init, renderBubbles_update } from './renderBubbles';
import type { RenderCloudsLook } from './renderClouds';
import { renderClouds_build, renderClouds_update } from './renderClouds';
import { renderGrass_field, renderGrass_setLook, renderGrass_tick } from './renderGrass';
import type { RenderShapesLook } from './renderShapes';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_build } from './renderTerrain';
import type { RenderThingsThing } from './renderThings';
import { renderThings_get, renderThings_init, renderThings_play, renderThings_setFirstNeighbors, renderThings_setLooks, renderThings_update } from './renderThings';

/** [x, y, z] */
export type RenderWorldVec3 = [number, number, number];

/** The planet: given when a flight starts (or the crew lands somewhere else). */
export interface RenderWorldScene extends RenderTerrainInput {
  firstNeighbor: Int32Array;
  /** Per cell: grass tufts (0..3). */
  grass?: Uint8Array;
  /** Sky color at full day (from the atmosphere). */
  skyColor: number;
  looks: Map<string, RenderShapesLook>;
  /** Grass color (default green) and wind strength 0..1 (default 1; 0 = still air). */
  grassColor?: number;
  wind?: number;
  /** Floating clouds; null or missing = clear sky. */
  clouds?: RenderCloudsLook | null;
}

/** An action that just happened: plays its animation once on that thing. */
export interface RenderWorldAction {
  thingId: number;
  action: RenderActorAction;
}

/** Other bodies and the star, in the planet's frame (world units). */
export interface RenderWorldSky {
  sunDirection: RenderWorldVec3;
  bodies: { position: RenderWorldVec3; radius: number; color: number }[];
}

export interface RenderWorldFrame {
  things: readonly RenderThingsThing[];
  /** Thing id the camera follows (0 = show the whole planet). */
  followId: number;
  sky: RenderWorldSky | null;
  /** With no followed thing: where the camera looks from (radians, world units). Default: front, 4 radii away. */
  overview?: { yaw: number; pitch: number; distance: number };
  /** NPC speech shown above things. */
  bubbles?: readonly RenderBubblesBubble[];
  /** Actions since the last frame (each plays its animation once). */
  actions?: readonly RenderWorldAction[];
}

export type RenderWorldThing = RenderThingsThing;

let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let sun: THREE.DirectionalLight;
let ambient: THREE.HemisphereLight;
/** The suit lamp: lights the ground around the player at night. */
let lamp: THREE.PointLight;
let planetGroup: THREE.Group | null = null;
let thingsGroup: THREE.Group;
let bodiesGroup: THREE.Group;
let stars: THREE.Points;
/** Resolution scales tried when frames are slow (weak GPU), from full down. */
const SCALES = [1, 0.85, 0.7, 0.55];
let scaleStep = 0;
let slowSeconds = 0;
let fastSeconds = 0;
/** Half the width of the square the sun's shadows cover, around the viewer (world units). */
const SHADOW_HALF_SIZE = 11;
let radius = 10;
let skyColor = new THREE.Color(0x6fa8dc);
const nightColor = new THREE.Color(0x0a0e1e);
const raycaster = new THREE.Raycaster();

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
  ambient = new THREE.HemisphereLight(0xbfd8ff, 0x203040, 0.9);
  sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
  sun.position.set(30, 40, 20);
  // One shadow-casting light (shadows are the expensive part): a box that follows the viewer.
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -SHADOW_HALF_SIZE;
  sun.shadow.camera.right = sun.shadow.camera.top = SHADOW_HALF_SIZE;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 140;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  lamp = new THREE.PointLight(0xfff0d0, 0, 14, 1.5);
  scene.add(ambient, sun, sun.target, lamp);
  thingsGroup = new THREE.Group();
  bodiesGroup = new THREE.Group();
  stars = renderWorld_stars();
  scene.add(thingsGroup, bodiesGroup, stars);
  renderWorld_resize();
  window.addEventListener('resize', renderWorld_resize);
}

/** Replaces the planet being shown. */
export function renderWorld_setScene(world: RenderWorldScene): void {
  if (planetGroup) scene.remove(planetGroup);
  radius = world.radius;
  skyColor = new THREE.Color(world.skyColor);
  planetGroup = renderTerrain_build(world);
  const grass = world.grass ? renderGrass_field(world, world.grass) : null;
  if (grass) planetGroup.add(grass);
  scene.add(planetGroup);
  renderClouds_build(scene, radius, world.clouds ?? null);
  renderGrass_setLook(world.grassColor ?? 0x5a9a3a, world.wind ?? 1);
  renderThings_init(thingsGroup, world);
  renderThings_setFirstNeighbors(world.firstNeighbor);
  renderThings_setLooks(world.looks);
}

export function renderWorld_draw(frame: RenderWorldFrame, dt: number): void {
  renderWorld_adapt(dt);
  renderThings_update(frame.things, dt);
  for (const a of frame.actions ?? []) renderThings_play(a.thingId, a.action);
  renderGrass_tick(dt);
  renderClouds_update(dt);
  const followed = frame.followId ? renderThings_get(frame.followId) : undefined;
  renderWorld_updateCamera(followed, 1 - Math.exp(-8 * dt), frame.overview);
  renderWorld_updateSky(frame.sky, followed);
  renderer.render(scene, camera);
  renderBubbles_update(frame.bubbles ?? [], renderThings_get, camera, renderer.domElement.clientWidth, renderer.domElement.clientHeight);
}

/** Third-person camera behind and above the followed thing, "up" away from the planet. */
function renderWorld_updateCamera(target: THREE.Object3D | undefined, blend: number, overview: RenderWorldFrame['overview']): void {
  if (!target) {
    const view = overview ?? { yaw: 0, pitch: 0, distance: radius * 4 };
    const from = new THREE.Vector3(
      Math.sin(view.yaw) * Math.cos(view.pitch),
      Math.sin(view.pitch),
      Math.cos(view.yaw) * Math.cos(view.pitch),
    ).multiplyScalar(view.distance);
    camera.up.set(0, 1, 0);
    camera.position.lerp(from, overview ? 1 : blend);
    camera.lookAt(0, 0, 0);
    return;
  }
  const up = target.position.clone().normalize();
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(target.quaternion);
  const desired = target.position.clone().addScaledVector(up, 2.6).addScaledVector(forward, -4.4);
  // Something big between the player and the camera (the ship, a tree): move the camera in front of it.
  const head = target.position.clone().addScaledVector(up, 1.2);
  const toCamera = desired.clone().sub(head);
  const distance = toCamera.length();
  raycaster.set(head, toCamera.normalize());
  raycaster.far = distance;
  const hit = raycaster.intersectObjects([thingsGroup, ...(planetGroup ? [planetGroup] : [])], true).find((h) => h.distance > 0.7 && !renderWorld_isPartOf(h.object, target)); // near hits = own helmet, tank…
  if (hit) desired.copy(head).addScaledVector(toCamera, Math.max(0.6, hit.distance - 0.3));
  camera.position.lerp(desired, blend);
  camera.up.lerp(up, blend).normalize();
  camera.lookAt(target.position.clone().addScaledVector(up, 0.8).addScaledVector(forward, 3));
}

/** Sun light, day/night sky color at the viewer's spot, other bodies far away. */
function renderWorld_updateSky(sky: RenderWorldSky | null, viewer: THREE.Object3D | undefined): void {
  const sunDir = sky ? new THREE.Vector3(...sky.sunDirection).normalize() : new THREE.Vector3(0.5, 0.7, 0.4).normalize();
  // The shadow box sits on the viewer (or the whole planet in the overview), the light far up the sun's direction.
  const focus = viewer ? viewer.position : new THREE.Vector3();
  const half = viewer ? SHADOW_HALF_SIZE : radius * 1.3;
  const shadowCamera = sun.shadow.camera;
  if (shadowCamera.right !== half) {
    shadowCamera.left = shadowCamera.bottom = -half;
    shadowCamera.right = shadowCamera.top = half;
    shadowCamera.updateProjectionMatrix();
  }
  sun.target.position.copy(focus);
  sun.position.copy(focus).addScaledVector(sunDir, 70);
  const up = viewer ? viewer.position.clone().normalize() : camera.position.clone().normalize();
  const daylight = THREE.MathUtils.clamp(up.dot(sunDir) * 3 + 0.3, 0, 1);
  (scene.background as THREE.Color).copy(nightColor).lerp(skyColor, daylight);
  sun.intensity = 0.15 + 2.2 * daylight;
  ambient.intensity = 0.55 + 0.4 * daylight;
  lamp.intensity = (1 - daylight) * 30;
  if (viewer) {
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(viewer.quaternion);
    lamp.position.copy(viewer.position).addScaledVector(up, 2).addScaledVector(forward, 1.5);
  }
  (stars.material as THREE.PointsMaterial).opacity = 1 - daylight;

  const bodies = sky?.bodies ?? [];
  while (bodiesGroup.children.length > bodies.length) bodiesGroup.remove(bodiesGroup.children[bodiesGroup.children.length - 1]);
  bodies.forEach((body, i) => {
    let mesh = bodiesGroup.children[i] as THREE.Mesh | undefined;
    if (!mesh || mesh.userData.key !== `${body.radius}|${body.color}`) {
      if (mesh) bodiesGroup.remove(mesh);
      mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(body.radius, 1),
        new THREE.MeshStandardMaterial({ color: body.color, emissive: body.radius > 50 ? body.color : 0 }),
      );
      mesh.userData.key = `${body.radius}|${body.color}`;
      bodiesGroup.children.splice(i, 0, mesh);
      mesh.parent = bodiesGroup;
    }
    mesh.position.set(...body.position);
  });
}

/** True if `object` is `root` or inside it (the followed player and what it holds). */
function renderWorld_isPartOf(object: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (o === root) return true;
  return false;
}

function renderWorld_stars(): THREE.Points {
  const count = 1500;
  const positions = new Float32Array(count * 3);
  let s = 12345;
  const renderWorld_next = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3(renderWorld_next(), renderWorld_next(), renderWorld_next()).normalize().multiplyScalar(1800);
    positions.set([v.x, v.y, v.z], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true }));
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
