// @file A flying ship's maneuvering devices drawn puffing (renderGas): from every device's nozzle tip, sideways against the roll for Q / E, toward the nose for K, toward the tail for L, out from the axis on the devices that turn the ship for W / S / A / D. Appearance only: the turn and the thrust are gameShipFlight's.
//
// Which puffs fire comes from the game view (`maneuver`: gameShipFlight_MANEUVER bits, the pilot's keys under the same
// conditions as the real turn or thrust). Every device fires for every maneuver. Directions, in the ship model's frame
// (+y the nose, r̂ the device's own way out from the axis):
//   roll (Q / E): the tangent ±(ŷ × r̂), against the way the tip moves in the turn, within `roll.coneDegrees`;
//   back (K):     toward the nose, leaning out by `back.tiltOutDegrees` (cos·ŷ + sin·r̂), within the wider `back.coneDegrees`.
//   forward (L):  the same toward the tail (−cos·ŷ + sin·r̂), by `forward.tiltOutDegrees` within `forward.coneDegrees`.
//   pitch, yaw (W / S, A / D): only the devices that turn the ship that way, each by its share
//                 (renderShipManeuverTurn): straight out with two rings or more, tilted by `turn.singleRingTiltDegrees`
//                 with one; within `turn.coneDegrees`. W and A together turn both ways at once (one mixed turn).
// Settings: renderThingsManeuver.config.json (directions); the puffs' look is the kind it names in renderParticles.config.json.
import * as THREE from 'three';
import config from './renderThingsManeuver.config.json';
import type { RenderShipManeuverVector } from './renderShipManeuver';
import { renderShipManeuverTurn_puffs } from './renderShipManeuverTurn';

/** gameShipFlight_MANEUVER (the game's bits; render does not import the game). */
const BIT = { rollLeft: 1, rollRight: 2, back: 4, pitchDown: 8, pitchUp: 16, yawLeft: 32, yawRight: 64, forward: 128 } as const;
/**
 * Each key's turn as an angular velocity in the ship model's frame (game +X nose → model +y, game +Y top → model −z,
 * game +Z right → model −x; renderOrbits_ship). W: −angle about game +Z = +x. A: +angle about game +Y = −z.
 */
const SPIN: [number, [number, number, number]][] = [[BIT.pitchDown, [1, 0, 0]], [BIT.pitchUp, [-1, 0, 0]], [BIT.yawLeft, [0, 0, -1]], [BIT.yawRight, [0, 0, 1]]];
const TURN_BITS = BIT.pitchDown | BIT.pitchUp | BIT.yawLeft | BIT.yawRight;
const DEGREES = Math.PI / 180;

/** The loaded numbers (the parametric lab edits them in place). */
export const renderThingsManeuver_CONFIG = config;
/** The particle kind the puffs use (renderParticles.config.json). */
export const renderThingsManeuver_KIND: string = config.kind;

/** One puffing vent this frame: `source` stays the same while it keeps puffing the same way (renderParticles groups by it). */
export interface RenderThingsManeuverPuff {
  source: object;
  /** The drawn ship it is on. */
  ship: THREE.Object3D;
  vent: THREE.Object3D;
  /** Unit, in the ship model's frame. */
  direction: THREE.Vector3;
  /** Half-angle of the cone the puffs spread in (radians). */
  cone: number;
  strength: number;
}

interface RenderThingsManeuverVent {
  object: THREE.Object3D;
  /** Its nozzle tip (plan units, model frame) and its way out from the ship's axis (unit). */
  position: [number, number, number];
  radial: THREE.Vector3;
  /** One key object per maneuver, so a roll, a push and a turn from the same vent are separate plumes. */
  keys: { roll: object; push: object; turn: object };
}

/** A ship's vents and its puffs by maneuver bits (worked out once per combination). */
interface RenderThingsManeuverShip {
  vents: RenderThingsManeuverVent[];
  byBits: Map<number, RenderThingsManeuverPuff[]>;
}

/** Ships puffing now, with their vents' puffs. */
const puffing = new Map<THREE.Object3D, RenderThingsManeuverPuff[]>();
const NOSE = new THREE.Vector3(0, 1, 0);

/** Adds a vent at every device's nozzle tip under `ship` (the scaled model, +y its nose); kept in `holder.userData.vents`. */
export function renderThingsManeuver_build(holder: THREE.Object3D, ship: THREE.Object3D, vectors: readonly RenderShipManeuverVector[]): void {
  const vents = vectors.map((v): RenderThingsManeuverVent => {
    const object = new THREE.Object3D();
    object.name = 'maneuver vent';
    object.position.set(...v.position);
    ship.add(object);
    return { object, position: v.position, radial: new THREE.Vector3(...v.direction).normalize(), keys: { roll: {}, push: {}, turn: {} } };
  });
  holder.userData.vents = { vents, byBits: new Map() } satisfies RenderThingsManeuverShip;
}

/** Each frame for a ship with vents: `bits` = its maneuver now (0 = quiet). */
export function renderThingsManeuver_update(holder: THREE.Object3D, bits: number): void {
  const ship = holder.userData.vents as RenderThingsManeuverShip | undefined;
  if (!ship?.vents.length || !bits) {
    puffing.delete(holder);
    return;
  }
  let list = ship.byBits.get(bits);
  if (!list) ship.byBits.set(bits, (list = renderThingsManeuver_make(holder, ship.vents, bits)));
  puffing.set(holder, list);
}

function renderThingsManeuver_make(ship: THREE.Object3D, vents: readonly RenderThingsManeuverVent[], bits: number): RenderThingsManeuverPuff[] {
  const roll = bits & BIT.rollLeft ? 1 : bits & BIT.rollRight ? -1 : 0;
  const list: RenderThingsManeuverPuff[] = [];
  for (const vent of vents) {
    // Q turns the ship about its nose the negative way: the tip moves along −(ŷ × r̂), so it puffs along +(ŷ × r̂).
    if (roll) list.push({ ship, source: vent.keys.roll, vent: vent.object, direction: new THREE.Vector3().crossVectors(NOSE, vent.radial).multiplyScalar(roll).normalize(), cone: config.roll.coneDegrees * DEGREES, strength: config.roll.strength });
    for (const [bit, push, way] of [[BIT.back, config.back, 1], [BIT.forward, config.forward, -1]] as const) {
      if (!(bits & bit)) continue;
      const lean = push.tiltOutDegrees * DEGREES;
      list.push({ ship, source: vent.keys.push, vent: vent.object, direction: NOSE.clone().multiplyScalar(way * Math.cos(lean)).addScaledVector(vent.radial, Math.sin(lean)), cone: push.coneDegrees * DEGREES, strength: push.strength });
    }
  }
  if (bits & TURN_BITS) {
    const spin: [number, number, number] = [0, 0, 0];
    for (const [bit, axis] of SPIN) if (bits & bit) axis.forEach((a, k) => (spin[k] += a));
    const turn = renderShipManeuverTurn_puffs(vents.map((v) => v.position), vents.map((v) => v.radial.toArray()), spin, config.turn.singleRingTiltDegrees * DEGREES);
    for (const puff of turn) {
      const vent = vents[puff.index];
      list.push({ ship, source: vent.keys.turn, vent: vent.object, direction: new THREE.Vector3(...puff.direction), cone: config.turn.coneDegrees * DEGREES, strength: config.turn.strength * puff.strength });
    }
  }
  return list;
}

/** Every vent puffing now on a ship still drawn (removed or hidden ships drop out). */
export function renderThingsManeuver_puffs(): RenderThingsManeuverPuff[] {
  const out: RenderThingsManeuverPuff[] = [];
  for (const [holder, list] of puffing) {
    let root: THREE.Object3D = holder;
    let shown = holder.visible;
    while (root.parent) {
      root = root.parent;
      shown &&= root.visible;
    }
    if (root.type !== 'Scene') puffing.delete(holder);
    else if (shown) out.push(...list);
  }
  return out;
}
