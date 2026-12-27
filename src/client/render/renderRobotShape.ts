// @file Draws a robot from its parts as they are now (renderRobotBuild), or one loose part: one group per part, holding its half joints and growth stubs (decision 0039), and one per solder (decision 0042), with 4 materials: shaped parts, cubes and propellers, joints and plates, lights.
//
// All lights share one unlit material and take their color from the mesh, so a new kind of part with its own light color
// (renderLightColors) adds no material: generated models have at most renderMaterialGroups_MAX.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderHalo_create } from './renderHalo';
import type { RenderLightColorsLight } from './renderLightColors';
import { renderLightColors_MEANING } from './renderLightColors';
import { renderModel_material, renderModel_smooth } from './renderModel';
import { renderSeeThrough_add } from './renderSeeThrough';
import { renderRobotArmMesh_build } from './renderRobotArmMesh';
import type { RenderRobotBuild, RenderRobotBuildPart, RenderRobotBuildPiece } from './renderRobotBuild';
import { renderRobotBuild_base, renderRobotBuild_order } from './renderRobotBuild';
import { renderRobotBuildSolder_pose } from './renderRobotBuildSolder';
import type { RenderRobotDesignConfig, RenderRobotDesignType } from './renderRobotDesign';
import type { RenderRobotChargeMark } from './renderRobotCharge';
import type { RenderRobotThinkMark } from './renderRobotThink';
import { renderRobotJoint_half } from './renderRobotJoint';
import { renderRobotLocomotion_outline } from './renderRobotLocomotion';
import type { RenderRobotPartFace } from './renderRobotPart';
import type { RenderRobotPlanModel } from './renderRobotPlan';
import { renderRobotPropeller_build, renderRobotPropeller_slab } from './renderRobotPropeller';
import { renderRobotSensorMesh_build } from './renderRobotSensorMesh';
import type { RenderVariationValues } from './renderVariation';

/** What each kind of part lights up with; the others have no lights yet. */
export const renderRobotShape_LIGHTS: Partial<Record<RenderRobotDesignType, RenderLightColorsLight>> = {
  energy: renderLightColors_MEANING.power,
  computation: renderLightColors_MEANING.computation,
};
/** A light of a black box. */
const UNLIT = 0x000000;
const DISC_SIDES = 16;
/** Off the face, so a disc never flickers with it. */
const ABOVE = 0.006;
const LIGHTS = renderSeeThrough_add(new THREE.MeshBasicMaterial({ vertexColors: true }));
/** Every solder is this one box, scaled: its base on 0, one long. */
const SOLDER = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

interface RenderRobotShapeMaterials {
  shaped: THREE.Material;
  cubes: THREE.Material;
  joints: THREE.Material;
}

/** A solid and its lights, shared by equal parts. */
interface RenderRobotShapeMade {
  solid: THREE.BufferGeometry;
  lights: THREE.BufferGeometry | null;
  /** What the lights stand on: one plate or a cylinder each. */
  mount: THREE.BufferGeometry | null;
}

/** One robot's colors, for the parts it takes from others too. */
function renderRobotShape_materials(v: RenderVariationValues): RenderRobotShapeMaterials {
  const [shaped, cubes, joints] = [1, 2, 3].map((id) => renderModel_material(
    new THREE.Color().setHSL(v[`material${id}.hue`] / 360, v[`material${id}.sat`] / 100, v[`material${id}.light`] / 100).getHex()));
  return { shaped, cubes, joints };
}

/** A robot (+y up) standing on y = 0 with its base, the ground under its lowest part, on 0: it turns about it. In game units. */
export function renderRobotShape_build(c: RenderRobotDesignConfig, build: RenderRobotBuild, v: RenderVariationValues): THREE.Group {
  const materials = renderRobotShape_materials(v);
  const body = new THREE.Group();
  const order = renderRobotBuild_order(build);
  const made = new Map<object, RenderRobotShapeMade>();
  for (const part of build.parts) {
    const instance = renderRobotShape_instance(c, part, materials, made, (id) => `#${order.indexOf(id)}`);
    instance.name = `#${order.indexOf(part.id)} ${instance.name}`;
    instance.userData.part = true;
    instance.position.set(part.x, part.y, part.z);
    body.add(instance);
  }
  for (const joint of build.joints) {
    const pose = renderRobotBuildSolder_pose(build, joint, c.solder.margin);
    if (!pose) continue;
    const solder = new THREE.Mesh(SOLDER, materials.joints);
    solder.name = `solder #${order.indexOf(joint.from)} – #${order.indexOf(joint.to)}`;
    solder.userData.part = true;
    solder.userData.solderTo = joint.to;
    const [side, axis, front] = [pose.side, pose.axis, pose.front].map((v) => new THREE.Vector3(...v));
    solder.applyMatrix4(new THREE.Matrix4().makeBasis(side, axis, front).scale(new THREE.Vector3(pose.width * 2, pose.length, pose.depth * 2)).setPosition(...pose.at));
    body.add(solder);
  }
  const base = renderRobotBuild_base(build);
  body.position.set(-base.x, -renderRobotShape_low(body), -base.z).multiplyScalar(c.unit);
  body.scale.setScalar(c.unit);
  const holder = new THREE.Group(); // scaled inside, so the things' code may set the outer object's scale (dying)
  holder.name = 'robot';
  holder.add(body);
  return holder;
}

/** A loose part lying on y = 0, in game units, in the colors of `v`. `anchor`: where it is grabbed, and toward where. */
export function renderRobotShape_piece(c: RenderRobotDesignConfig, piece: RenderRobotBuildPiece, v: RenderVariationValues): { object: THREE.Group; anchor: { origin: THREE.Vector3; way: THREE.Vector3 } } {
  const part = renderRobotShape_instance(c, piece.part, renderRobotShape_materials(v), new Map(), () => '');
  const up = -renderRobotShape_low(part);
  part.position.y = up * c.unit;
  part.scale.setScalar(c.unit);
  const object = new THREE.Group();
  object.name = `loose ${part.name}`;
  object.add(part);
  const [x, y, z] = piece.anchor.origin;
  return { object, anchor: { origin: new THREE.Vector3(x, y + up, z).multiplyScalar(c.unit), way: new THREE.Vector3(...piece.anchor.way) } };
}

/** Turns a part's lights off for good: black discs, no halos. */
export function renderRobotShape_unlit(object: THREE.Object3D): void {
  const halos: THREE.Object3D[] = [];
  object.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material === LIGHTS) o.material = renderModel_material(UNLIT);
    if (o instanceof THREE.Sprite) halos.push(o);
  });
  for (const halo of halos) halo.removeFromParent();
}

/** The lowest point of everything but arms, of which only the shoulder ball counts: the rest of an arm moves, and reaches the ground on its own. */
function renderRobotShape_low(object: THREE.Object3D): number {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const renderRobotShape_add = (o: THREE.Object3D) => {
    if (o.userData.arm) {
      const shoulder = o.getObjectByName('shoulder');
      if (shoulder) box.expandByObject(shoulder, false);
      return;
    }
    if (o instanceof THREE.Mesh) box.expandByObject(o, false);
    else for (const child of o.children) renderRobotShape_add(child);
  };
  renderRobotShape_add(object);
  return box.isEmpty() ? new THREE.Box3().setFromObject(object).min.y : box.min.y;
}

/**
 * One part's instance, its center on 0 and never turned: the part as it stands and its half joints (their own joint's
 * design, turned with the part). Units that move turn inside it and leave the halves still.
 */
function renderRobotShape_instance(c: RenderRobotDesignConfig, part: RenderRobotBuildPart, materials: RenderRobotShapeMaterials, made: Map<object, RenderRobotShapeMade>, label: (id: number) => string): THREE.Group {
  const instance = new THREE.Group();
  const object = renderRobotShape_part(c, part, materials, made);
  instance.name = object.name;
  instance.userData.partId = part.id; // its build part, for whoever needs to find it (the lab's grabbing)
  instance.add(object);
  const halves = new THREE.Group();
  halves.name = 'half joints';
  halves.rotation.y = THREE.MathUtils.degToRad(part.turn);
  const hull = part.look.kind === 'body' ? part.look.model.hull : undefined;
  for (const half of part.halves) {
    const mesh = renderRobotJoint_half(part.joint, half, hull, materials.joints);
    mesh.name = half.joined === null ? `free half joint (${half.end})` : `half joint (${half.end}) to ${label(half.joined)}`;
    halves.add(mesh);
  }
  instance.add(halves);
  return instance;
}

/** One part turned as it stands, its center (or its joint's end) on 0. */
function renderRobotShape_part(c: RenderRobotDesignConfig, part: RenderRobotBuildPart, { shaped, cubes, joints }: RenderRobotShapeMaterials, made: Map<object, RenderRobotShapeMade>): THREE.Group {
  const { look } = part;
  if (look.kind === 'locomotion') {
    const group = renderRobotPropeller_build(look.design, joints, cubes, part.way);
    group.name = `${part.way ? 'sideways helix' : part.type} · level ${part.level}`;
    return group;
  }
  if (look.kind === 'sensor') {
    const group = renderRobotSensorMesh_build(look.design, part.way ?? [0, 1, 0], joints, cubes);
    group.name = `${look.design.type} sensor`;
    return group;
  }
  if (look.arm && (part.type === 'grabbing' || part.type === 'laser')) {
    // Its one half joint ends in the shoulder ball, on the part's center; the arm leaves the other way.
    const half = part.halves.find((h) => h.joined !== null) ?? part.halves[0];
    const out = half ? new THREE.Vector3(...half.tip).negate() : new THREE.Vector3(0, 0, 1);
    const group = new THREE.Group();
    group.name = part.type;
    group.rotation.y = THREE.MathUtils.degToRad(part.turn);
    group.add(renderRobotArmMesh_build(look.arm, part.type, out.lengthSq() > 1e-9 ? out : new THREE.Vector3(0, 0, 1),
      { prisms: look.arm.material === 'shaped' ? shaped : cubes, joints, lights: LIGHTS }, c.laser.halo));
    return group;
  }
  const { model } = look;
  const shape = made.get(model) ?? { solid: renderRobotShape_solid(model.faces), lights: renderRobotShape_discs(model), mount: renderRobotShape_mount(model) };
  made.set(model, shape);
  const group = new THREE.Group();
  group.name = `${part.type}${part.level ? ` · level ${part.level}` : ''}`;
  group.rotation.y = THREE.MathUtils.degToRad(part.turn);
  const solid = new THREE.Mesh(shape.solid, model.level ? shaped : cubes);
  solid.name = part.type === 'storage' ? 'shell' : model.level ? 'body' : 'placeholder';
  group.add(solid);
  const light = renderRobotShape_LIGHTS[model.type];
  if (!shape.lights || !light || !model.lights) return group;
  if (shape.mount) {
    const mount = new THREE.Mesh(shape.mount, joints);
    mount.name = model.lights.look.enhance === 1 ? 'light plate' : 'light cylinders';
    group.add(mount);
  }
  const discs = new THREE.Mesh(shape.lights, LIGHTS);
  discs.name = `${part.level} ${light.name} light${part.level === 1 ? '' : 's'}`;
  discs.userData.noShadowCast = true;
  group.add(discs);
  const halos: THREE.Object3D[] = [];
  if (part.type === 'energy') discs.userData.charge = { halos } satisfies RenderRobotChargeMark; // the battery's lights
  if (part.type === 'computation') discs.userData.think = { halos } satisfies RenderRobotThinkMark; // blink while it crafts
  for (const spot of renderRobotShape_places(model)) {
    const at = new THREE.Object3D();
    at.applyMatrix4(spot);
    at.add(renderHalo_create(light.glow, model.lights.look.radius));
    group.add(at);
    halos.push(at);
  }
  return group;
}

function renderRobotShape_solid(faces: RenderRobotPartFace[]): THREE.BufferGeometry {
  const points = faces.flatMap(({ corners }) => corners.slice(2).flatMap((p, i) => [...corners[0], ...corners[i + 1], ...p]));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return renderModel_smooth(geometry);
}

/** One place per light, on top of what it stands on: +z out of the face. */
function renderRobotShape_places(model: RenderRobotPlanModel): THREE.Matrix4[] {
  if (!model.lights) return [];
  const { height } = model.lights.look;
  const normal = new THREE.Vector3(...model.lights.normal);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  return model.lights.spots.map((spot) => new THREE.Matrix4().compose(new THREE.Vector3(...spot).addScaledVector(normal, height + ABOVE), turn, new THREE.Vector3(1, 1, 1)));
}

/** The lights' footprint, offset, as one plate (as a helix's), or each light's own, as cylinders. */
function renderRobotShape_mount(model: RenderRobotPlanModel): THREE.BufferGeometry | null {
  if (!model.lights?.look.enhance) return null;
  const { look, spots, normal } = model.lights;
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...normal));
  const flat = spots.map((spot) => new THREE.Vector3(...spot).applyQuaternion(turn.clone().invert()));
  const centers = flat.map((p): [number, number] => [p.x, p.y]);
  const groups = look.enhance === 1 ? [centers] : centers.map((center) => [center]);
  const slabs = groups.map((group) => renderRobotPropeller_slab(renderRobotLocomotion_outline(group, look.radius + look.offset), null, flat[0].z, flat[0].z + look.height));
  return mergeGeometries(slabs).applyQuaternion(turn);
}

function renderRobotShape_discs(model: RenderRobotPlanModel): THREE.BufferGeometry | null {
  const light = renderRobotShape_LIGHTS[model.type];
  const places = renderRobotShape_places(model);
  if (!light || !model.lights || !places.length) return null;
  const { radius } = model.lights.look;
  const color = new THREE.Color(light.color);
  const discs = places.map((place) => new THREE.CircleGeometry(radius, DISC_SIDES).applyMatrix4(place));
  const all = mergeGeometries(discs);
  const count = all.getAttribute('position').count;
  all.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => color.toArray()).flat(), 3));
  return all;
}
