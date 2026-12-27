// @file The suit's lights (user 2026-12-27): on the back of the backpack a ring of yellow rectangles (the suit's battery) and a row of orange squares (the jetpack's fuel); the tank's five discs blinking red when its wearer is short of oxygen; and the blink with halos of both while they fill.
//
// Filling is seen, not told: a level that rose since the last list of things. The crew's ship fills a tank at once, so the
// blink lasts HOLD seconds after the last rise. Only the lights the level has blink (renderCharging's clock), so it can
// still be read. All of a pack's lights are one mesh, whose colors change with the levels.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderCharging_glow, renderCharging_lit } from './renderCharging';
import { renderGlow_build, renderGlow_CORNERS } from './renderGlow';
import { renderHalo_create } from './renderHalo';
import { renderLightColors_MEANING } from './renderLightColors';
import { renderModel_material } from './renderModel';
import { renderSeeThrough_add } from './renderSeeThrough';

/** The pack's back face, in its halves' own space (a chamfered box: flat within ±0.12 across and ±0.13 up): x to its wearer's left, so the right one sees from behind is -x. All under the lid's cut (renderFlarePack). */
const BACK = -0.1;
const RING = { count: 10, x: -0.052, y: 0.04, radius: 0.045, wide: 0.016, long: 0.022 };
const ROW = { count: 5, x: 0.081, y: -0.093, step: 0.028, side: 0.019 };
const THICK = 0.006;
/** Seconds the blink goes on after the last rise. */
const HOLD = 1.5;
/** Seconds of the red blink, on and off again (as the HUD's `alarm.drainSeconds`). Not under 0.34 (renderCharging). */
const LOW_BLINK = 0.5;

const OFF = new THREE.Color('#0d0f12');
const POWER = renderLightColors_MEANING.power;
const FUEL = renderLightColors_MEANING.fuel;
const RED = { color: 0xff1408, glow: 0xff0800 };
const LIGHTS = renderSeeThrough_add(new THREE.MeshBasicMaterial({ vertexColors: true }));

/** What they show, in percent. */
export interface RenderSuitLightsState {
  /** Tanks: oxygen; jetpacks: fuel. */
  level?: number;
  /** Packs: the battery of the suit wearing them. */
  battery?: number;
  /** Tanks: their wearer is short of oxygen. */
  low?: boolean;
}

interface RenderSuitLightsPack {
  discs: THREE.Mesh;
  glow: THREE.Mesh;
  charging: THREE.Mesh;
  /** How many of each are drawn lit now. */
  shown: string;
}

interface RenderSuitLightsTank {
  discs: THREE.Mesh[];
  charging: THREE.Mesh;
  halo: THREE.Material;
}

interface RenderSuitLightsOf {
  pack?: RenderSuitLightsPack;
  tank?: RenderSuitLightsTank;
  state: RenderSuitLightsState;
  /** The filling level at the last look, and until when it blinks. */
  last: number;
  until: number;
}

const all = new WeakMap<THREE.Object3D, RenderSuitLightsOf | null>();
/** Those blinking now. */
const blinking = new Set<THREE.Object3D>();
let clock = 0;
let redHalo: THREE.Material | null = null;

const renderSuitLights_count = (percent: number, count: number): number => Math.ceil((Math.max(0, Math.min(100, percent)) * count) / 100 - 1e-6);

/** Puts the lights on a pack's back half (renderShapes_build), all lit. */
export function renderSuitLights_add(back: THREE.Object3D, fuel: boolean): void {
  const places: { geometry: THREE.BufferGeometry; at: THREE.Vector3; radius: number }[] = [];
  const renderSuitLights_place = (wide: number, tall: number, turn: number, x: number, y: number) => {
    places.push({ geometry: new THREE.BoxGeometry(wide, tall, THICK).rotateZ(turn).translate(x, y, BACK), at: new THREE.Vector3(x, y, BACK - THICK), radius: Math.hypot(wide, tall) / 2 });
  };
  for (let i = 0; i < RING.count; i++) { // from the top, clockwise as seen from behind
    const angle = (i / RING.count) * Math.PI * 2;
    renderSuitLights_place(RING.wide, RING.long, angle, RING.x - Math.sin(angle) * RING.radius, RING.y + Math.cos(angle) * RING.radius);
  }
  if (fuel) for (let i = 0; i < ROW.count; i++) renderSuitLights_place(ROW.side, ROW.side, 0, ROW.x - i * ROW.step, ROW.y);
  const geometry = mergeGeometries(places.map((place) => place.geometry));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3));
  const discs = new THREE.Mesh(geometry, LIGHTS);
  discs.name = 'suit lights';
  discs.userData.noShadowCast = true;
  const glow = renderGlow_build(places.map(({ at, radius }) => ({ at, radius, color: 0 })));
  const charging = renderCharging_glow(places.slice(0, RING.count), 'suitBattery');
  back.add(discs, glow, charging);
  const pack: RenderSuitLightsPack = { discs, glow, charging, shown: '' };
  discs.userData.suitPack = pack;
  renderSuitLights_paint(pack, RING.count, ROW.count, false);
}

/** After a thing's own lights were set for its state (renderLights_set): cheap for what is no tank or pack. */
export function renderSuitLights_set(object: THREE.Object3D, state: RenderSuitLightsState): void {
  let of = all.get(object);
  if (of === undefined) all.set(object, (of = renderSuitLights_find(object)));
  if (!of) return;
  const level = (of.tank ? state.level : state.battery) ?? 100;
  if (of.last >= 0 && level > of.last) of.until = clock + HOLD;
  of.last = level;
  of.state = state;
  if (clock < of.until || state.low) blinking.add(object);
  renderSuitLights_show(of);
}

/** Every frame, after renderCharging_update. */
export function renderSuitLights_update(dt: number): void {
  clock += dt;
  for (const object of blinking) {
    const of = all.get(object);
    if (of && object.parent) renderSuitLights_show(of);
    if (!of || !object.parent || (clock >= of.until && !of.state.low)) blinking.delete(object);
  }
}

function renderSuitLights_find(object: THREE.Object3D): RenderSuitLightsOf | null {
  const discs: THREE.Mesh[] = [];
  let pack: RenderSuitLightsPack | undefined;
  object.traverse((o) => {
    pack ??= o.userData.suitPack as RenderSuitLightsPack | undefined;
    if (/^level\d$/.test((o.userData.light as { key: string } | undefined)?.key ?? '')) discs.push(o as THREE.Mesh);
  });
  const of = { state: {}, last: -1, until: 0 };
  if (pack) return { ...of, pack };
  if (discs.length === 0) return null;
  const halos = discs.map((disc) => disc.userData.halo as THREE.Sprite);
  const spots = discs.map((disc, i) => {
    disc.updateMatrix();
    return { at: halos[i].position.clone().applyMatrix4(disc.matrix), radius: halos[i].userData.haloRadius as number };
  });
  const charging = renderCharging_glow(spots, 'suitOxygen');
  object.add(charging);
  return { ...of, tank: { discs, charging, halo: halos[0].material } };
}

function renderSuitLights_show(of: RenderSuitLightsOf): void {
  const fills = clock < of.until;
  const lit = renderCharging_lit();
  const { pack, tank, state } = of;
  if (pack) renderSuitLights_paint(pack, fills && !lit ? 0 : renderSuitLights_count(state.battery ?? 100, RING.count), renderSuitLights_count(state.level ?? 100, ROW.count), fills && lit);
  if (!tank) return;
  const count = renderSuitLights_count(state.level ?? 100, tank.discs.length);
  const red = !fills && !!state.low;
  const on = red ? (clock % LOW_BLINK < LOW_BLINK / 2 ? tank.discs.length : 0) : fills && !lit ? 0 : count;
  redHalo ??= renderHalo_create(RED.glow, 1).material;
  tank.discs.forEach((disc, i) => {
    const mark = disc.userData.light as { on: THREE.Material; off: THREE.Material };
    disc.material = i >= on ? mark.off : red ? renderModel_material(RED.color, { emissive: RED.glow }) : mark.on;
    const halo = disc.userData.halo as THREE.Sprite;
    halo.visible = i < on;
    halo.material = (red ? redHalo : tank.halo) as THREE.SpriteMaterial;
  });
  tank.charging.visible = fills && lit;
  tank.charging.geometry.setDrawRange(0, count * renderGlow_CORNERS);
}

function renderSuitLights_paint(pack: RenderSuitLightsPack, battery: number, fuel: number, big: boolean): void {
  pack.charging.visible = big;
  pack.charging.geometry.setDrawRange(0, battery * renderGlow_CORNERS);
  const shown = `${battery}|${fuel}`;
  if (pack.shown === shown) return;
  pack.shown = shown;
  const colors = pack.discs.geometry.getAttribute('color') as THREE.BufferAttribute;
  const glows = pack.glow.geometry.getAttribute('glow') as THREE.BufferAttribute;
  const count = glows.count / renderGlow_CORNERS;
  const each = colors.count / count;
  const [color, glow] = [new THREE.Color(), new THREE.Color()];
  for (let i = 0; i < count; i++) {
    const power = i < RING.count;
    const on = power ? i < battery : i - RING.count < fuel;
    const light = power ? POWER : FUEL;
    if (on) color.set(light.color);
    else color.copy(OFF);
    glow.set(on ? light.glow : 0); // black adds no light
    for (let k = i * each; k < (i + 1) * each; k++) colors.setXYZ(k, color.r, color.g, color.b);
    for (let k = i * renderGlow_CORNERS; k < (i + 1) * renderGlow_CORNERS; k++) glows.setXYZ(k, glow.r, glow.g, glow.b);
  }
  colors.needsUpdate = glows.needsUpdate = true;
}
