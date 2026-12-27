// @file What a complex biota gives off (LIFE.md §18): lumps that fall to the floor, a squirt of any liquid (renderLiquidSquirt), puffs of any gas (renderParticles) or a laser, out of each anus, as weak or strong as its genome says. Drawn in the creature's own space.
import * as THREE from 'three';
import type { RenderBiotaBody } from './renderBiotaBody';
import type { RenderBiotaFall } from './renderBiotaFall';
import { renderBiotaFall_new, renderBiotaFall_step } from './renderBiotaFall';
import type { RenderBiotaRig, RenderBiotaRigOpening } from './renderBiotaRig';
import { renderBodiesAirColor_of } from './renderBodiesAirColor';
import { renderClouds_gasMaterial } from './renderClouds';
import { renderLiquid_PRESETS } from './renderLiquid';
import type { RenderLiquidSquirt } from './renderLiquidSquirt';
import { renderLiquidSquirt_CONFIG, renderLiquidSquirt_create, renderLiquidSquirt_emit, renderLiquidSquirt_update } from './renderLiquidSquirt';
import { renderModel_material } from './renderModel';
import type { RenderParticles } from './renderParticles';
import { renderParticles_create, renderParticles_emit, renderParticles_KINDS, renderParticles_update } from './renderParticles';
import type { RenderRobotBeam } from './renderRobotBeam';
import { renderRobotBeam_draw, renderRobotBeam_ray } from './renderRobotBeam';

/** When it comes out, and for how long at no and at full power (seconds). */
const [OPENS, SHORT, LONG] = [1.45, 0.6, 1.5];
/** Lumps: most from one opening, seconds between two, seconds they lie before they are gone. */
const LUMPS = { most: 4, every: 0.28, lie: 6 };
/** Solids' [hue, saturation, light, glow %], as the game's rocks. */
export const renderBiotaWaste_SOLIDS: Record<string, [number, number, number, number]> = {
  dung: [28, 45, 16, 0], silicon: [35, 14, 52, 0], iron: [9, 45, 30, 0], sulfur: [52, 78, 57, 0], carbon: [220, 5, 12, 0], sodium: [40, 13, 86, 0], copper: [26, 75, 52, 0], nickel: [200, 22, 61, 0], lithium: [55, 96, 58, 55], uranium: [115, 89, 43, 70],
};
/** Which gases are lighter than the air (rise) and which sink, units/s². */
export const renderBiotaWaste_RISES: Record<string, number> = { helium: 1.4, methane: 0.7, oxygen: 0.15, nitrogen: 0.25, co2: -0.5 };
/** The particles' own "up" points away from their frame's middle: far below, it is the creature's up. */
const BELOW = 200;
const LUMP = new THREE.IcosahedronGeometry(1, 0);

interface RenderBiotaWasteLump {
  mesh: THREE.Mesh;
  fall: RenderBiotaFall;
  r: number;
  age: number;
}

export interface RenderBiotaWaste {
  rig: RenderBiotaRig;
  group: THREE.Group;
  lumps: RenderBiotaWasteLump[];
  /** Lumps out this round, per opening. */
  dropped: number;
  gas: { system: RenderParticles; frame: THREE.Group } | null;
  squirts: RenderLiquidSquirt[];
  beams: RenderRobotBeam[];
  clock: number;
}

export function renderBiotaWaste_create(body: RenderBiotaBody): RenderBiotaWaste {
  const { rig, object } = body;
  const { kind, material } = rig.plan.waste;
  const group = new THREE.Group();
  group.name = 'waste';
  object.add(group);
  const waste: RenderBiotaWaste = { rig, group, lumps: [], dropped: 0, gas: null, squirts: [], beams: [], clock: 0 };
  if (kind === 'gas') {
    const frame = new THREE.Group();
    frame.position.y = -BELOW;
    group.add(frame);
    const color = new THREE.Color(renderBodiesAirColor_of(material, 'outer'));
    const renderBiotaWaste_rgb = (c: THREE.Color): [number, number, number] => {
      const { r, g, b } = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
      return [r * 255, g * 255, b * 255];
    };
    const own = { ...renderParticles_KINDS.biotaGas, rise: renderBiotaWaste_RISES[material] ?? 0, colorStart: renderBiotaWaste_rgb(color), colorEnd: renderBiotaWaste_rgb(color.clone().lerp(new THREE.Color(0xffffff), 0.45)) };
    waste.gas = { frame, system: renderParticles_create(frame, own, renderClouds_gasMaterial()) };
    waste.gas.system.mesh.userData.noBounds = true;
  } else if (kind === 'liquid') {
    waste.squirts = rig.vents.map((vent) => renderLiquidSquirt_create(group, renderLiquid_PRESETS[material], THREE.MathUtils.clamp((vent.r * 0.8) / renderLiquidSquirt_CONFIG.radius, 0.25, 5)));
  } else if (kind === 'laser') {
    waste.beams = rig.vents.map((vent) => renderRobotBeam_ray(group, vent.r * (0.5 + (0.9 * rig.plan.waste.power) / 100)));
  }
  return waste;
}

/** Each frame, after the pose: `t` seconds into excreting, `weight` how much of it shows. What is out goes on by itself. */
export function renderBiotaWaste_update(waste: RenderBiotaWaste, t: number, weight: number, dt: number): void {
  const { rig, group } = waste;
  const power = rig.plan.waste.power / 100;
  const size = rig.plan.size / 100;
  const on = weight > 0.5 && t > OPENS && t < OPENS + SHORT + (LONG - SHORT) * power;
  waste.clock += dt;
  if (t < OPENS) waste.dropped = 0;
  // Lumps come one by one.
  const lumps = rig.plan.waste.kind === 'solid' && weight > 0.5 && t > OPENS && waste.dropped < 1 + Math.floor(power * (LUMPS.most - 0.01)) && t > OPENS + waste.dropped * LUMPS.every;
  if (lumps) waste.dropped++;
  rig.vents.forEach((vent, i) => {
    const { at, out } = renderBiotaWaste_mouth(rig, vent);
    if (lumps) renderBiotaWaste_lump(waste, vent, at, out, power, size);
    // Puffs: two or three pushes, not one long hiss.
    if (on && waste.gas) renderParticles_emit(waste.gas.system, vent, at.clone().setY(at.y + BELOW), out, THREE.MathUtils.clamp(vent.r / 0.05, 0.4, 5), dt, (0.35 + 0.9 * power) * (0.25 + Math.max(0, Math.sin((t - OPENS) * 9))), 0.3);
    if (on && waste.squirts[i]) renderLiquidSquirt_emit(waste.squirts[i], at, out, power, dt);
    if (waste.beams[i]) {
      const reach = (rig.plan.range / 100) * (0.5 + 1.1 * power);
      // Down to the floor at most.
      const far = out.y < -0.01 ? Math.min(reach, at.y / -out.y) : reach;
      group.updateWorldMatrix(true, false);
      const hit = group.localToWorld(at.clone().addScaledVector(out, Math.max(0.01, far)));
      renderRobotBeam_draw(group, waste.beams[i], group.localToWorld(at.clone()), hit, waste.clock, on);
    }
  });
  if (waste.gas) renderParticles_update(waste.gas.system, dt);
  for (const squirt of waste.squirts) renderLiquidSquirt_update(squirt, dt, () => 0);
  waste.lumps = waste.lumps.filter((lump) => {
    lump.age += dt;
    renderBiotaFall_step(lump.fall, dt, lump.r * 0.7);
    lump.mesh.position.copy(lump.fall.at);
    lump.mesh.quaternion.copy(lump.fall.quat);
    lump.mesh.scale.setScalar(lump.r * Math.min(1, lump.age / 0.12) * Math.min(1, Math.max(0, LUMPS.lie - lump.age) / 0.6));
    if (lump.age < LUMPS.lie) return true;
    lump.mesh.removeFromParent();
    return false;
  });
}

/** An opening in the pose of this frame: just outside it, and which way it faces. */
function renderBiotaWaste_mouth(rig: RenderBiotaRig, vent: RenderBiotaRigOpening): { at: THREE.Vector3; out: THREE.Vector3 } {
  const bone = rig.bones[vent.bone];
  // Straight down between its legs nobody would see it: a little to the back.
  const out = vent.out.clone().add(new THREE.Vector3(0, 0, vent.out.y < -0.6 && rig.plan.locomotion !== 'rooted' ? -0.6 : 0)).applyQuaternion(bone.quat).normalize();
  const at = vent.at.clone().sub(bone.at).applyQuaternion(bone.quat).add(bone.pos).addScaledVector(out, vent.r * 0.3);
  return { at: at.setY(Math.max(at.y, vent.r * 0.3)), out };
}

function renderBiotaWaste_lump(waste: RenderBiotaWaste, vent: RenderBiotaRigOpening, at: THREE.Vector3, out: THREE.Vector3, power: number, size: number): void {
  const [hue, sat, light, glow] = renderBiotaWaste_SOLIDS[waste.rig.plan.waste.material] ?? renderBiotaWaste_SOLIDS.dung;
  const color = new THREE.Color().setHSL(hue / 360, sat / 100, light / 100);
  const mesh = new THREE.Mesh(LUMP, renderModel_material(color.getHex(), glow ? { emissive: color.clone().multiplyScalar(glow / 100).getHex() } : {}));
  mesh.name = 'lump';
  mesh.castShadow = true;
  mesh.scale.setScalar(0);
  mesh.userData.noBounds = true;
  waste.group.add(mesh);
  const fall = renderBiotaFall_new(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, 0)));
  const speed = Math.sqrt(size) * (0.25 + 2 * power) * (0.8 + Math.random() * 0.4);
  fall.velocity.copy(out).multiplyScalar(speed).add(new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(0.35 * speed));
  fall.velocity.y -= 0.001;
  fall.spin.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
  waste.lumps.push({ mesh, fall, r: vent.r * (0.75 + 0.5 * Math.random()), age: 0 });
}
