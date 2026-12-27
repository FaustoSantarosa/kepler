// @file The solar system drawn smoothly: body positions, the planet's spin and the flying ship, in floats between ticks.
//
// The game moves bodies once per tick (worldSystem_position, in z units) and turns the planet in 1/4096-turn steps;
// drawn as is, the sun, shadows and bodies would step. Here the same orbits are computed in floats at a fractional
// tick, so they glide. They match the game's integer positions to well under a unit; only drawing uses these.
import * as THREE from 'three';
import { config_Z_UNIT_SIZE } from '../../shared/config';
import type { RenderCameraWarp } from './renderCameraWarp';
import type { RenderSkyInput } from './renderSky';
import type { RenderRingLook } from './renderRing';
import { renderSky_closer, renderSky_surface, renderSky_trueScale } from './renderSky';
import type { RenderWorldSky, RenderWorldVec3 } from './renderWorld';

/** One body's orbit, as the game hands it over (integers; same meaning as worldSystem). */
export interface RenderOrbitsBody {
  index: number;
  parent: number;
  orbitRadius: number;
  orbitTicks: number;
  orbitPhase: number;
  dayTicks: number;
  tilt: number;
  centerX: number;
  centerZ: number;
  axisTilt: number;
  spinPhase: number;
  tideLocked: boolean;
  size: number;
  color: number;
  isStar: boolean;
  label: string;
  gone: boolean;
  /** Its ring (renderRing), also when the body is gone; missing or null = none. */
  ring?: RenderRingLook | null;
}

export interface RenderOrbitsInput {
  here: number;
  bodies: RenderOrbitsBody[];
}

/** Game ticks per second (the clock runs between them). */
const TICK_HZ = 20;
const TURN = Math.PI * 2;
/** z units per world unit (ship coordinates are in z units). */
const Z_PER_UNIT = 1 / config_Z_UNIT_SIZE;

/** The drawing clock: the last game tick seen, and seconds since it arrived. */
const clock = { tick: -1, since: 0 };

/**
 * The fractional tick to draw at: the latest tick plus the time since it arrived, never more than one tick ahead
 * (a late tick, or a hidden tab, holds instead of running away).
 */
export function renderOrbits_tick(tick: number, dt: number): number {
  if (tick !== clock.tick) {
    clock.tick = tick;
    clock.since = 0;
  } else clock.since += dt;
  return tick + Math.min(1, clock.since * TICK_HZ);
}

/** Angle (radians) after t ticks for something turning once every `period` ticks from `phase` (1/4096 turns). */
function renderOrbits_angle(t: number, period: number, phase: number): number {
  if (period <= 0) return (phase / 4096) * TURN;
  return ((phase + ((t % period) * 4096) / period) / 4096) * TURN;
}

/** A body's position (world units, the system's center at the origin) at a fractional tick. As worldSystem_position. */
export function renderOrbits_position(input: RenderOrbitsInput, index: number, t: number): RenderWorldVec3 {
  const body = input.bodies[index];
  if (!body) return [0, 0, 0];
  const parent = body.parent < 0 ? null : input.bodies[body.parent];
  const base: RenderWorldVec3 = !parent ? [body.centerX, 0, body.centerZ] : parent.isStar ? [0, 0, 0] : renderOrbits_position(input, body.parent, t);
  if (body.orbitRadius === 0) return base;
  const a = renderOrbits_angle(t, body.orbitTicks, body.orbitPhase);
  const x = Math.cos(a) * body.orbitRadius;
  const z = Math.sin(a) * body.orbitRadius;
  return [base[0] + x, base[1] + (z * body.tilt) / 12, base[2] + z];
}

/** The current planet's spin (radians) at a fractional tick. */
function renderOrbits_spin(input: RenderOrbitsInput, t: number): number {
  return renderOrbits_spinOf(input, input.here, t);
}

/**
 * Any body's spin (radians about the system's +Y) at a fractional tick. The planet frame's +X then points along
 * (cos, 0, sin) of it in the system frame (the inverse of renderOrbits_unspin).
 */
export function renderOrbits_spinOf(input: RenderOrbitsInput, index: number, t: number): number {
  const body = input.bodies[index];
  return body ? renderOrbits_angle(t, body.dayTicks, body.spinPhase) : 0;
}

/** A body's axial tilt (radians about the system's X axis). */
function renderOrbits_axisTilt(input: RenderOrbitsInput, index: number): number {
  return ((input.bodies[index]?.axisTilt ?? 0) / 4096) * TURN;
}

/** Turns a system-frame offset from the planet into the planet's frame (tilt and spin undone), as worldSystemFrame_toBody. */
function renderOrbits_unspin(x: number, y: number, z: number, spin: number, tilt: number): RenderWorldVec3 {
  const tc = Math.cos(tilt);
  const ts = Math.sin(tilt);
  const ty = y * tc + z * ts;
  const tz = z * tc - y * ts;
  const cos = Math.cos(spin);
  const sin = Math.sin(spin);
  return [x * cos + tz * sin, ty, tz * cos - x * sin];
}

/**
 * The sky at tick t. On the ground (frameTick null) the surface stays still and the sky turns. Flying, the frame is the
 * planet's at frameTick (it stops turning) and bodies are shown at true scale.
 */
export function renderOrbits_sky(input: RenderOrbitsInput, t: number, frameTick: number | null): RenderWorldSky {
  if (input.bodies.length === 0) return renderSky_surface({ sun: [8000, 11000, 6000], bodies: [] });
  const origin = renderOrbits_position(input, input.here, t);
  const spin = renderOrbits_spin(input, frameTick ?? t);
  const tilt = renderOrbits_axisTilt(input, input.here);
  // Daylight comes from the system's center: with one sun that is the sun, with two or three their middle.
  const sky: RenderSkyInput = { sun: renderOrbits_unspin(-origin[0], -origin[1], -origin[2], spin, tilt), bodies: [] };
  for (const body of input.bodies) {
    if (body.index === input.here || body.gone) continue;
    const p = renderOrbits_position(input, body.index, t);
    const local = renderOrbits_unspin(p[0] - origin[0], p[1] - origin[1], p[2] - origin[2], spin, tilt);
    const scale = renderOrbits_ringScale(input, body.index, t) || undefined;
    sky.bodies.push({ position: local, size: body.size, color: body.color, isStar: body.isStar, label: body.label, index: body.index, scale, reach: body.ring ? renderOrbits_ringReach(body.ring) : 0 });
  }
  return frameTick === null ? renderSky_surface(sky) : renderSky_trueScale(sky);
}

/** Space view: the system's center (where daylight comes from) in the drawn frame at tick t, world units. */
export function renderOrbits_center(input: RenderOrbitsInput, t: number, frameTick: number): THREE.Vector3 {
  const origin = renderOrbits_position(input, input.here, t);
  return new THREE.Vector3(...renderOrbits_unspin(-origin[0], -origin[1], -origin[2], renderOrbits_spin(input, frameTick), renderOrbits_axisTilt(input, input.here)));
}

/**
 * The turn taking system-frame directions into the drawn frame (axial tilt undone, then spin): the star field uses it
 * so it is one sky, fixed in the solar system, from every planet and in space.
 */
export function renderOrbits_skyTurn(input: RenderOrbitsInput, t: number, frameTick: number | null, out: THREE.Quaternion): THREE.Quaternion {
  if (input.bodies.length === 0) return out.identity();
  const spin = renderOrbits_spin(input, frameTick ?? t);
  const tilt = renderOrbits_axisTilt(input, input.here);
  // Three's rotation about Y by `spin` is exactly renderOrbits_unspin's turn; about X by -tilt its untilt.
  return out.setFromAxisAngle(AXIS_Y, spin).multiply(SCRATCH.setFromAxisAngle(AXIS_X, -tilt));
}

/**
 * Space view: how another body is turned in the drawn frame at tick t (its own frame, tilt and spin, into the planet
 * left behind's frame at frameTick), so its surface stands where it really is when the ship lands on it.
 */
export function renderOrbits_bodyTurn(input: RenderOrbitsInput, index: number, t: number, frameTick: number, out: THREE.Quaternion): THREE.Quaternion {
  renderOrbits_skyTurn(input, t, frameTick, out);
  const own = SCRATCH_BODY.setFromAxisAngle(AXIS_Y, renderOrbits_spinOf(input, index, t)).multiply(SCRATCH.setFromAxisAngle(AXIS_X, -renderOrbits_axisTilt(input, index)));
  return out.multiply(own.invert());
}

/** How far a ring goes from its body's center (world units). */
function renderOrbits_ringReach(ring: RenderRingLook): number {
  return ring.crowns[ring.crowns.length - 1][1] / 10;
}

/**
 * On the ground: a planet with moons, one of them with a ring, is drawn with its moons at true proportions, so each moon
 * goes through its gap. How much closer than life all of them are drawn: 1 (as it is) when the crew stands on one of
 * them; 0 = not such a body.
 */
export function renderOrbits_ringScale(input: RenderOrbitsInput, index: number, t: number): number {
  const body = input.bodies[index];
  if (!body || body.isStar) return 0;
  const planet = input.bodies[body.parent]?.isStar === false ? body.parent : index;
  const family = input.bodies.filter((b) => b.index === planet || (b.parent === planet && !b.isStar));
  if (family.length < 2 || !family.some((b) => b.ring)) return 0;
  if (family.some((b) => b.index === input.here)) return 1;
  const [p, here] = [renderOrbits_position(input, planet, t), renderOrbits_position(input, input.here, t)];
  return renderSky_closer(Math.hypot(p[0] - here[0], p[1] - here[1], p[2] - here[2]) || 1);
}

/** The way a body's ring faces in the system frame (unit): its spin axis, the axis of the moons' orbits (and its own), or toward what it orbits. */
export function renderOrbits_ringAxis(input: RenderOrbitsInput, index: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  const body = input.bodies[index];
  if (body.ring?.plane === 'orbit') return out.set(0, 12, -body.tilt).normalize();
  if (body.ring?.plane === 'equator') {
    const lean = renderOrbits_axisTilt(input, index);
    return out.set(0, Math.cos(lean), Math.sin(lean));
  }
  const [x, y, z] = renderOrbits_position(input, index, t);
  const parent: RenderWorldVec3 = input.bodies[body.parent]?.isStar === false ? renderOrbits_position(input, body.parent, t) : [0, 0, 0];
  return out.set(parent[0] - x, parent[1] - y, parent[2] - z).normalize();
}

const SCRATCH_BODY = new THREE.Quaternion();
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const SCRATCH = new THREE.Quaternion();

/** A warp under way, as the game gives it: ticks into it, the body it goes to, its stop point (system frame, z units) and the sky tick it ends at. */
export interface RenderOrbitsWarp {
  tick: number;
  body: number;
  stop: RenderWorldVec3;
  arrivalTick: number;
  /** Ticks into it at which its jump begins. */
  load: number;
}

/** That warp in the drawn frame at tick t: its body now, and the way from the stop point to the body on arrival. */
export function renderOrbits_warp(input: RenderOrbitsInput, warp: RenderOrbitsWarp, t: number, frameTick: number): RenderCameraWarp | null {
  const body = input.bodies[warp.body];
  if (!body) return null;
  const spin = renderOrbits_spin(input, frameTick);
  const tilt = renderOrbits_axisTilt(input, input.here);
  const here = renderOrbits_position(input, input.here, t);
  const now = renderOrbits_position(input, warp.body, t);
  const then = renderOrbits_position(input, warp.body, warp.arrivalTick);
  const s = warp.stop;
  return {
    tick: warp.tick,
    load: warp.load,
    index: warp.body,
    radius: body.isStar ? body.size : body.size / 2,
    position: new THREE.Vector3(...renderOrbits_unspin(now[0] - here[0], now[1] - here[1], now[2] - here[2], spin, tilt)),
    arrival: new THREE.Vector3(...renderOrbits_unspin(then[0] - s[0] / Z_PER_UNIT, then[1] - s[1] / Z_PER_UNIT, then[2] - s[2] / Z_PER_UNIT, spin, tilt)),
  };
}

/** Flying: how far (radians about Y) the planet left behind has turned since frameTick; the planet frame turns by it. */
export function renderOrbits_turn(input: RenderOrbitsInput, t: number, frameTick: number): number {
  return renderOrbits_spin(input, frameTick) - renderOrbits_spin(input, t);
}

/**
 * The flying ship drawn at tick t, in the planet's frame (world units), from its system position (z units) and turn
 * (system frame: +X its nose, +Y its top). The model's local +Y (a rocket's nose) lies along the nose and its +Z (the
 * belly) points away from the top, so "up" for the camera is the ship's top.
 */
export function renderOrbits_ship(input: RenderOrbitsInput, t: number, system: THREE.Vector3, turn: THREE.Quaternion): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const origin = renderOrbits_position(input, input.here, t);
  const spin = renderOrbits_spin(input, t);
  const tilt = renderOrbits_axisTilt(input, input.here);
  const p = renderOrbits_unspin(system.x - origin[0] * Z_PER_UNIT, system.y - origin[1] * Z_PER_UNIT, system.z - origin[2] * Z_PER_UNIT, spin, tilt);
  const nose = new THREE.Vector3(1, 0, 0).applyQuaternion(turn);
  const top = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
  const h = renderOrbits_unspin(nose.x, nose.y, nose.z, spin, tilt);
  const u = renderOrbits_unspin(top.x, top.y, top.z, spin, tilt);
  const position = new THREE.Vector3(p[0], p[1], p[2]).divideScalar(Z_PER_UNIT);
  const forward = new THREE.Vector3(h[0], h[1], h[2]).normalize();
  const belly = new THREE.Vector3(-u[0], -u[1], -u[2]).normalize();
  const side = new THREE.Vector3().crossVectors(forward, belly);
  return { position, quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, forward, belly)) };
}
