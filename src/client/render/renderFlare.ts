// @file The emergency flares in the air: a red light that leaves the backpack in a widening spiral, blinks, hangs there pulsing while it sinks very slowly, and goes out.
//
// All of it follows from each flare's age (gameFlare), so everyone sees the same. It lights nothing around it. Look:
// renderFlare.config.json (glare lab). Trail: renderFlareTrail. The backpack's lid: renderFlarePack.
import * as THREE from 'three';
import file from './renderFlare.config.json';
import { renderFlarePack_mouth, renderFlarePack_open, renderFlarePack_step } from './renderFlarePack';
import type { RenderFlareTrailShape } from './renderFlareTrail';
import { renderFlareTrail_at, renderFlareTrail_create, renderFlareTrail_set } from './renderFlareTrail';
import { renderHalo_texture } from './renderHalo';
import { renderThingsPlace_floor, renderThingsPlace_ground } from './renderThingsPlace';
import type { RenderThingsThing } from './renderThings';

export const renderFlare_CONFIG = file;

/** A flare as the game says it (gameFlare_list): heights in z units, times in ticks. */
export interface RenderFlareNow {
  id: number;
  cell: number;
  layer: number;
  ground: number;
  up: number;
  age: number;
  life: number;
}

const TICKS = 20;
/** Without a backpack in sight, it leaves from this high over the ground. */
const START = 0.75;
/** A flare first seen older than this (seconds) was not seen leaving its pack. */
const FRESH = 1;
/** The game's clock moves in steps: the drawn age runs on by itself, at most this far ahead of it (seconds). */
const AHEAD = 0.1;

interface RenderFlareShown {
  id: number;
  age: number;
  seen: boolean;
  shape: RenderFlareTrailShape | null;
  group: THREE.Group;
  halo: THREE.Sprite;
  core: THREE.Sprite;
  trail: ReturnType<typeof renderFlareTrail_create>;
}

let parent: THREE.Object3D | null = null;
let shown: RenderFlareShown[] = [];
/** Parts not in use now (at least one is always there, so the loading screen compiles them). */
const spare: RenderFlareShown[] = [];
const point = new THREE.Vector3();

export function renderFlare_init(things: THREE.Object3D): void {
  parent = things;
  spare.push(renderFlare_make());
}

function renderFlare_make(): RenderFlareShown {
  const group = new THREE.Group();
  group.name = 'flare';
  group.visible = false;
  const renderFlare_light = (blending: THREE.Blending): THREE.Sprite => {
    const light = new THREE.Sprite(new THREE.SpriteMaterial({ map: renderHalo_texture(), transparent: true, depthWrite: false, blending }));
    light.raycast = () => {};
    light.userData.noBounds = true;
    return light;
  };
  const [halo, core] = [renderFlare_light(THREE.AdditiveBlending), renderFlare_light(THREE.NormalBlending)];
  const trail = renderFlareTrail_create(file.color);
  core.renderOrder = 1;
  group.add(trail, halo, core);
  parent?.add(group);
  return { id: 0, age: 0, seen: false, shape: null, group, halo, core, trail };
}

/**
 * Each frame, once things are placed. `flares`: null hides them all (space). `pack`: the drawn backpack (or the jetpack
 * it is part of) someone wears.
 */
export function renderFlare_update(flares: readonly RenderFlareNow[] | null, pack: (id: number) => THREE.Object3D | undefined, dt: number): void {
  for (const flare of shown) flare.seen = false;
  for (const now of flares ?? []) {
    const age = now.age / TICKS;
    let flare = shown.find((f) => f.id === now.id && f.age < age + 1);
    if (!flare) {
      flare = Object.assign(spare.pop() ?? renderFlare_make(), { id: now.id, age, shape: null });
      shown.push(flare);
    }
    flare.seen = true;
    flare.age = THREE.MathUtils.clamp(flare.age + dt, age, age + AHEAD);
    const worn = pack(now.id);
    if (worn) renderFlarePack_open(worn);
    renderFlare_draw(flare, now, worn);
  }
  for (const flare of shown) {
    if (flare.seen) continue;
    flare.group.visible = false;
    spare.push(flare);
  }
  shown = shown.filter((flare) => flare.seen);
  renderFlarePack_step(dt, file.lidDegrees, file.lidSeconds);
}

function renderFlare_draw(flare: RenderFlareShown, now: RenderFlareNow, worn: THREE.Object3D | undefined): void {
  const c = renderFlare_CONFIG;
  const time = flare.age - c.launchSeconds;
  flare.group.visible = time > 0;
  if (time <= 0) return;
  const shape = (flare.shape ??= renderFlare_shape(now, flare.age < FRESH ? worn : undefined));
  const up = Math.min(1, time / c.riseSeconds);
  const hanging = Math.max(0, time - c.riseSeconds);
  shape.head = 1 - (1 - up) ** 3;
  shape.sink = c.sinkPerSecond * hanging * Math.min(1, hanging / 6);
  shape.stretch = 1 + c.trailStretch * hanging;
  const left = Math.min(1, Math.max(0, now.life / TICKS - flare.age) / c.fadeSeconds);
  const bright = renderFlare_pulse(time) * left;
  renderFlareTrail_at(shape, point);
  for (const [light, size, opacity] of [[flare.halo, c.haloSize, bright], [flare.core, c.coreSize, Math.min(1, bright * 1.6)]] as const) {
    light.position.copy(point);
    light.scale.setScalar(size * (0.75 + 0.25 * bright));
    light.material.opacity = opacity;
    light.material.color.set(c.color);
  }
  flare.core.material.color.lerp(WHITE, 0.55);
  renderFlareTrail_set(flare.trail, shape, c.trailOpacity * Math.max(0, 1 - hanging / c.trailFadeSeconds) ** 2 * left, c.trailThin, c.trailThick);
}

const WHITE = new THREE.Color(1, 1, 1);

/** It blinks fast while it climbs, then swells and dims slowly. */
function renderFlare_pulse(time: number): number {
  const c = renderFlare_CONFIG;
  const period = time < c.riseSeconds ? c.blinkSeconds : c.pulseSeconds;
  const wave = 0.5 + 0.5 * Math.cos(((time - c.riseSeconds) / period) * Math.PI * 2);
  return c.pulseLow + (1 - c.pulseLow) * wave;
}

/** The path, from the backpack's opening (or over the ground there) straight up. */
function renderFlare_shape(now: RenderFlareNow, worn: THREE.Object3D | undefined): RenderFlareTrailShape {
  const place = { cell: now.cell, layer: now.layer, z: now.ground, facing: 0 } satisfies Pick<RenderThingsThing, 'cell' | 'layer' | 'z' | 'facing'>;
  const ground = renderThingsPlace_ground(place).position;
  const mouth = worn && parent ? renderFlarePack_mouth(worn) : null;
  const start = mouth && parent ? parent.worldToLocal(mouth.clone()) : ground.clone().setLength(ground.length() + START);
  const axis = start.clone().normalize();
  const sideA = new THREE.Vector3(0, 1, 0).cross(axis);
  if (sideA.lengthSq() < 0.01) sideA.set(1, 0, 0).cross(axis);
  sideA.normalize();
  return {
    start, axis, sideA, sideB: new THREE.Vector3().crossVectors(axis, sideA), height: Math.max(0.2, renderThingsPlace_floor(now.ground + now.up) - start.length()),
    radius: renderFlare_CONFIG.spiralRadius, turns: renderFlare_CONFIG.spiralTurns, head: 0, sink: 0, stretch: 1,
  };
}
