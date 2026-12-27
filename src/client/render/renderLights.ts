// @file Disc lights that show a thing's state: oxygen left in a tank (five discs), damaged comms (the helmet's disc turns red), a firing jetpack (orange discs in its thrusters), a robot's battery (renderRobotCharge). Plain data in.
//
// The discs are model parts with `light` and `off` (renderModels.config.json); renderModel_build marks their meshes.
// Firing thrusters are listed for the jetpack gas (renderGas).
import type * as THREE from 'three';
import { renderModel_data } from './renderModel';
import { renderRobotCharge_set } from './renderRobotCharge';
import { renderSuitLights_set } from './renderSuitLights';

/** What the lights read; missing = full tank, comms fine, not firing. */
export interface RenderLightsState {
  /** Tanks: oxygen left, 0..100. */
  level?: number;
  /** Tanks: whoever breathes from it is short of oxygen. Jetpacks and backpacks: battery left in the suit wearing them, 0..100 (renderSuitLights). */
  low?: boolean;
  battery?: number;
  /** Helmets: the comm device is damaged. */
  broken?: boolean;
  /** Jetpacks: firing now. */
  firing?: boolean;
  /** Robots: battery levels left (renderRobotCharge); -1 or missing: not a robot. */
  charge?: number;
  /** Robots: a reactor is filling the battery now. */
  charging?: boolean;
}

interface RenderLightsMark {
  key: string;
  on: THREE.Material | THREE.Material[];
  off: THREE.Material | null;
}

/** The disc meshes of firing thrusters (renderGas puffs gas out of them), with their jetpack's fuel left 0..100. */
const firing = new Map<THREE.Mesh, number>();

/** A firing thruster's disc and its jetpack's fuel left (0..100). */
export interface RenderLightsFiring {
  disc: THREE.Mesh;
  fuel: number;
}

/** Whether a fixed model has lights (things with lights draw as their own objects, not instanced). */
export function renderLights_has(typeKey: string): boolean {
  return typeKey === 'backpack' || (renderModel_data()[typeKey]?.parts.some((p) => p.light) ?? false);
}

/** Switches a thing's lights for its state (when a new list of things arrives). */
export function renderLights_set(object: THREE.Object3D, state: RenderLightsState): void {
  if ((state.charge ?? -1) >= 0) renderRobotCharge_set(object, state.charge ?? 0, state.charging);
  object.traverse((o) => {
    const mark = o.userData.light as RenderLightsMark | undefined;
    if (!mark) return;
    const mesh = o as THREE.Mesh;
    const on = renderLights_on(mark.key, state);
    mesh.material = on || !mark.off ? mark.on : mark.off;
    mesh.visible = on || !!mark.off;
    if (o.userData.halo) (o.userData.halo as THREE.Object3D).visible = on;
    if (mark.key === 'firing' && on) firing.set(mesh, state.level ?? 100);
    else firing.delete(mesh);
  });
  renderSuitLights_set(object, state);
}

/** The state a light can show (a part's `light` in renderModels.config.json): a fifth of the tank, the comms, the jetpack firing. */
export const renderLights_KEYS = ['level1', 'level2', 'level3', 'level4', 'level5', 'comms', 'firing'];

function renderLights_on(key: string, state: RenderLightsState): boolean {
  const fifth = /^level(\d)$/.exec(key);
  if (fifth) return (state.level ?? 100) > (Number(fifth[1]) - 1) * 20;
  if (key === 'comms') return !state.broken;
  if (key === 'firing') return !!state.firing;
  return true;
}

/** Thruster discs firing now and still drawn (removed things drop out). */
export function renderLights_firing(): RenderLightsFiring[] {
  const list: RenderLightsFiring[] = [];
  for (const [mesh, fuel] of firing) {
    let root: THREE.Object3D = mesh;
    let shown = mesh.visible;
    while (root.parent) {
      root = root.parent;
      shown &&= root.visible;
    }
    if (root.type !== 'Scene') firing.delete(mesh);
    else if (shown) list.push({ disc: mesh, fuel });
  }
  return list;
}
