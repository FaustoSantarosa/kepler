// @file A crafting robot's purple computation lights (user 2026-12-27): they blink hard, all lit with a big halo, then all dark, on the clock of the charging lights (renderCharging); steady again when it ends.
import * as THREE from 'three';
import { renderCharging_glow, renderCharging_lights, renderCharging_lit } from './renderCharging';
import { renderModel_material } from './renderModel';

/** As the battery's lights when off (renderRobotCharge). */
const DARK = 0x0d0f12;

/** On a computation part's discs mesh (userData.think): the halos of its lights. */
export interface RenderRobotThinkMark {
  halos: THREE.Object3D[];
}

interface RenderRobotThinkLights {
  mesh: THREE.Mesh;
  halos: THREE.Object3D[];
  on: THREE.Material | THREE.Material[];
  glow: THREE.Mesh;
  /** On the part being made: only its big halo blinks, its materials and small halos are the craft's. */
  made: boolean;
}

/** A craft under way: by which robot; `print`: the part it makes on its own body, whose materials are the craft's (renderCraftGlow). */
export interface RenderRobotThinkCraft {
  robot: THREE.Object3D | undefined;
  print: { piece: THREE.Object3D } | null;
}

/** Robots crafting now, with their lights. */
const thinking = new Map<THREE.Object3D, RenderRobotThinkLights[]>();

/** Every frame, with every craft drawn now. */
export function renderRobotThink_update(crafts: readonly RenderRobotThinkCraft[]): void {
  for (const [robot, lights] of thinking) {
    if (crafts.some((craft) => craft.robot === robot)) continue;
    renderRobotThink_show(lights, true, false);
    for (const { glow } of lights) {
      glow.removeFromParent();
      glow.geometry.dispose();
    }
    thinking.delete(robot);
  }
  for (const { robot, print } of crafts) {
    if (!robot) continue;
    let lights = thinking.get(robot);
    if (!lights) thinking.set(robot, (lights = renderRobotThink_of(robot, print?.piece)));
    renderRobotThink_show(lights, renderCharging_lit(), renderCharging_lit());
  }
}

/** Its computation lights but those of the part being made; only those when it has no others (its one computation system growing a level). */
function renderRobotThink_of(robot: THREE.Object3D, piece: THREE.Object3D | undefined): RenderRobotThinkLights[] {
  const lights = renderRobotThink_find(robot, piece);
  return lights.length > 0 || !piece ? lights : renderRobotThink_find(piece, undefined, true);
}

function renderRobotThink_find(object: THREE.Object3D, skip: THREE.Object3D | undefined, made = false, found: RenderRobotThinkLights[] = []): RenderRobotThinkLights[] {
  if (object === skip) return found;
  const mark = object.userData.think as RenderRobotThinkMark | undefined;
  if (mark && object.parent) {
    const mesh = object as THREE.Mesh;
    const glow = renderCharging_glow(renderCharging_lights(mark.halos), 'computation');
    found.push({ mesh, halos: mark.halos, on: mesh.material, glow, made });
  }
  for (const child of object.children) renderRobotThink_find(child, skip, made, found);
  return found;
}

function renderRobotThink_show(lights: readonly RenderRobotThinkLights[], on: boolean, big: boolean): void {
  for (const { mesh, halos, on: lit, glow, made } of lights) {
    if (!glow.parent) mesh.parent?.add(glow);
    glow.visible = big;
    if (made) continue;
    mesh.material = on ? lit : renderModel_material(DARK);
    for (const halo of halos) halo.visible = on;
  }
}
