// @file A robot's battery as lights: one disc of its energy parts per level, off (dark, no halo) for each level used, like a tank's (renderLights).
//
// All of a part's discs are one mesh (renderRobotShape), so a part whose lights change gets its own copy of the mesh's
// colors: no material and no draw call more. The last lights go off first. With none left (the emergency battery state,
// gameRobotCharge) they all blink together (renderRobotCharge_blink); while a reactor fills it they blink hard, with big
// halos (renderCharging).
import * as THREE from 'three';
import { renderCharging_glow, renderCharging_lights, renderCharging_lit } from './renderCharging';

/** As the off discs of an oxygen tank. */
const OFF = new THREE.Color('#0d0f12');

/** On a part's discs mesh (userData.charge): one halo per disc, in the same order. */
export interface RenderRobotChargeMark {
  halos: THREE.Object3D[];
}

/** A blink, on and off again (seconds): medium speed (user). */
const BLINK = 0.8;

interface RenderRobotChargeShown {
  discs: { mesh: THREE.Mesh; halos: THREE.Object3D[]; on: THREE.Color; own: boolean; glow: THREE.Mesh | null }[];
  charge: number;
  charging: boolean;
  /** Charging: the half of the blink it shows. */
  lit: boolean;
}

const shown = new WeakMap<THREE.Object3D, RenderRobotChargeShown>();
/** Robots with no charge left. */
const empty = new Set<THREE.Object3D>();
/** Robots a reactor is filling now. */
const charging = new Set<THREE.Object3D>();
let clock = 0;
let lit = true;

/** Every frame, after renderCharging_update: the lights of empty and of charging batteries. */
export function renderRobotCharge_blink(dt: number): void {
  for (const robot of charging) {
    const state = shown.get(robot);
    if (!robot.parent || !state) charging.delete(robot);
    else if (state.lit !== renderCharging_lit()) renderRobotCharge_flash(state, !state.lit);
  }
  clock = (clock + dt) % BLINK;
  const on = clock < BLINK / 2;
  if (on === lit) return;
  lit = on;
  for (const robot of empty) {
    const state = shown.get(robot);
    if (!robot.parent || !state) empty.delete(robot);
    else renderRobotCharge_light(state, lit ? Infinity : 0);
  }
}

/** `charge`: levels left; `fills`: a reactor is charging it now. Cheap when nothing changed. */
export function renderRobotCharge_set(robot: THREE.Object3D, charge: number, fills = false): void {
  let state = shown.get(robot);
  if (!state) {
    state = { discs: [], charge: -1, charging: false, lit: false };
    const { discs } = state;
    robot.traverse((o) => {
      const mark = o.userData.charge as RenderRobotChargeMark | undefined;
      if (!mark) return;
      const mesh = o as THREE.Mesh;
      discs.push({ mesh, halos: mark.halos, on: new THREE.Color().fromBufferAttribute(mesh.geometry.getAttribute('color') as THREE.BufferAttribute, 0), own: false, glow: null });
    });
    shown.set(robot, state);
  }
  if (state.charge === charge && state.charging === fills) return;
  const began = fills && !state.charging;
  Object.assign(state, { charge, charging: fills });
  if (fills) {
    empty.delete(robot);
    charging.add(robot);
    if (began) renderRobotCharge_flash(state, renderCharging_lit());
    return;
  }
  if (charging.delete(robot)) renderRobotCharge_flash(state, false);
  if (charge > 0) empty.delete(robot);
  else empty.add(robot);
  renderRobotCharge_light(state, charge > 0 ? charge : lit ? Infinity : 0);
}

/** Charging: every light and its big halo on, or all dark. */
function renderRobotCharge_flash(state: RenderRobotChargeShown, on: boolean): void {
  state.lit = on;
  renderRobotCharge_light(state, on ? Infinity : 0);
  for (const disc of state.discs) {
    if (!disc.glow) {
      if (!on) continue;
      disc.glow = renderCharging_glow(renderCharging_lights(disc.halos), 'battery');
      disc.mesh.parent?.add(disc.glow);
    }
    disc.glow.visible = on;
  }
}

function renderRobotCharge_light(state: RenderRobotChargeShown, levels: number): void {
  let left = levels;
  for (const disc of state.discs) {
    if (!disc.own) disc.mesh.geometry = disc.mesh.geometry.clone();
    disc.own = true;
    const colors = disc.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const each = colors.count / disc.halos.length;
    disc.halos.forEach((halo, i) => {
      const on = i < left;
      halo.visible = on;
      const { r, g, b } = on ? disc.on : OFF;
      for (let k = i * each; k < (i + 1) * each; k++) colors.setXYZ(k, r, g, b);
    });
    colors.needsUpdate = true;
    left -= disc.halos.length;
  }
}
