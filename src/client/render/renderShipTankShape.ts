// @file Draws a ship's oxygen tanks (renderShipTanks): one mesh of all tanks of a place, one of their flat cyan lights (regular polygons) and one of the lights' halos, copied round the link; as many lit as the ship has oxygen for, none without life support.
//
// Each light knows its number in its place (`nth`), and each place, in its instance color, how many of its own are lit.
// Over the whole ship they go out evenly: from any side it shows how much is left.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderGlow_CORNERS, renderGlow_build, renderGlow_make } from './renderGlow';
import { renderLightColors_MEANING } from './renderLightColors';
import { renderSeeThrough_add } from './renderSeeThrough';
import type { RenderShipPlanTanks } from './renderShipPlan';
import { renderShipStack_build, type RenderShipStackLevel } from './renderShipStack';
import type { RenderShipTanksLights, RenderShipTanksTank } from './renderShipTanks';
import { renderShipTanks_flat, renderShipTanks_lights } from './renderShipTanks';

/** Names of a ring's meshes (renderShipDoorModel hands them to the doors' pieces). */
export const renderShipTankShape_NAMES = { tanks: 'oxygen tanks', lights: 'oxygen lights', glow: 'oxygen glow' } as const;
const DOME_LEVELS = 4;
/** What is left of the radius at the end of a bevel and of a cone. */
const TAPER = { bevel: 0.6, cone: 0.15 };
/** A light's top over the tank and its foot in it, × its radius. */
const LIGHT = { rise: 0.22, foot: 0.3 };
/** As the battery's dead lights. */
const DARK = 0x0d0f12;
const LIGHTS = renderShipTankShape_material();
let halo: THREE.ShaderMaterial | null = null;
const count = new THREE.Color();

/** Lit or dark by the light's number and its place's count. */
function renderShipTankShape_material(): THREE.MeshBasicMaterial {
  const material = renderSeeThrough_add(new THREE.MeshBasicMaterial());
  const { onBeforeCompile, customProgramCacheKey } = material; // the see-through part of it stays
  const colors = { uLit: { value: new THREE.Color(renderLightColors_MEANING.oxygen.color) }, uDark: { value: new THREE.Color(DARK) } };
  material.onBeforeCompile = (shader, renderer) => {
    onBeforeCompile.call(material, shader, renderer);
    Object.assign(shader.uniforms, colors);
    shader.vertexShader = `attribute float nth;\nuniform vec3 uLit;\nuniform vec3 uDark;\n${shader.vertexShader}`
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = nth < instanceColor.r ? uLit : uDark;\n#endif');
  };
  material.customProgramCacheKey = () => `shipTankLights ${customProgramCacheKey.call(material)}`;
  return material;
}

/** The three meshes of one link's ring, at `matrices`; `ring`: the link, from 0. */
export function renderShipTankShape_build({ tanks, across }: RenderShipPlanTanks, numbers: RenderShipTanksLights, paint: THREE.Material, matrices: readonly THREE.Matrix4[], ring: number): THREE.InstancedMesh[] {
  const discs: THREE.BufferGeometry[] = [];
  const glows: { at: THREE.Vector3; radius: number; color: number }[] = [];
  const bodies = tanks.map((tank) => {
    const place = new THREE.Matrix4().makeRotationY(tank.tilt).setPosition(tank.x, tank.y, tank.z);
    if (across) place.multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2));
    const lights = renderShipTanks_lights(tank, numbers);
    const out = renderShipTanks_flat(tank);
    for (const at of lights.at) {
      const { rise, foot } = LIGHT;
      // A corner toward the nose, also on a tank that lies across.
      const disc = new THREE.CylinderGeometry(lights.radius, lights.radius, lights.radius * (rise + foot), numbers.sides).rotateY(Math.PI).rotateX(Math.PI / 2);
      if (across) disc.rotateZ(Math.PI / 2);
      discs.push(disc.translate(0, at, out + (lights.radius * (rise - foot)) / 2).applyMatrix4(place));
      glows.push({ at: new THREE.Vector3(0, at, out + lights.radius * rise).applyMatrix4(place), radius: lights.radius, color: renderLightColors_MEANING.oxygen.glow });
    }
    return renderShipStack_build(renderShipTankShape_levels(tank), tank.sides, () => 0).applyMatrix4(place);
  });
  const renderShipTankShape_merge = (shapes: THREE.BufferGeometry[]) => {
    const merged = mergeGeometries(shapes);
    merged.clearGroups();
    return merged;
  };
  discs.forEach((disc, k) => disc.setAttribute('nth', new THREE.Float32BufferAttribute(new Array(disc.getAttribute('position').count).fill(k), 1)));
  const glow = renderGlow_build(glows);
  glow.geometry.setAttribute('nth', new THREE.Float32BufferAttribute(glows.flatMap((_, k) => new Array(renderGlow_CORNERS).fill(k)), 1));
  const meshes = [
    new THREE.InstancedMesh(renderShipTankShape_merge(bodies), paint, matrices.length),
    new THREE.InstancedMesh(renderShipTankShape_merge(discs), LIGHTS, matrices.length),
    new THREE.InstancedMesh(glow.geometry, (halo ??= renderGlow_make({ COUNTED: 1 })), matrices.length),
  ];
  const { tanks: name, lights, glow: halos } = renderShipTankShape_NAMES;
  [name, lights, halos].forEach((each, i) => (meshes[i].name = each));
  meshes[1].userData.noShadowCast = true;
  meshes[2].userData = { ...glow.userData };
  meshes[2].raycast = glow.raycast;
  meshes[2].frustumCulled = false;
  for (const mesh of meshes) matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  for (const mesh of meshes.slice(1)) {
    Object.assign(mesh.userData, { ring, each: discs.length, places: matrices.map((_, i) => i) });
    renderShipTankShape_count(mesh, () => discs.length);
  }
  return meshes;
}

/** Lights this share (0..1) of a ship's oxygen lights: whole ones, the one in use too. */
export function renderShipTankShape_show(ship: THREE.Object3D, share: number): void {
  const meshes: THREE.InstancedMesh[] = [];
  ship.traverse((part) => {
    if (part.name === renderShipTankShape_NAMES.lights || part.name === renderShipTankShape_NAMES.glow) meshes.push(part as THREE.InstancedMesh);
  });
  // Every light of the ship once (a link's places may be on several pieces, renderShipDoorModel), first ones of each place first.
  const all = meshes.filter((mesh) => mesh.name === renderShipTankShape_NAMES.lights).flatMap(({ userData: { ring, each, places } }) => (places as number[]).flatMap((place) => Array.from({ length: each as number }, (_, nth) => ({ at: `${ring}/${place}`, ring: ring as number, place, order: (nth + 1) / each }))));
  all.sort((a, b) => a.order - b.order || a.ring - b.ring || a.place - b.place);
  const lit = new Map<string, number>();
  for (const { at } of all.slice(0, Math.ceil(Math.max(0, Math.min(1, share)) * all.length - 1e-6))) lit.set(at, (lit.get(at) ?? 0) + 1);
  for (const mesh of meshes) renderShipTankShape_count(mesh, (place) => lit.get(`${mesh.userData.ring}/${place}`) ?? 0);
}

/** How many are lit in each of a mesh's places. */
export function renderShipTankShape_count(mesh: THREE.InstancedMesh, of: (place: number) => number): void {
  (mesh.userData.places as number[]).forEach((place, i) => mesh.setColorAt(i, count.setRGB(of(place), 0, 0)));
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/** Its outline along its axis, round its middle. */
function renderShipTankShape_levels({ radius, length, ends, endLength }: RenderShipTanksTank): RenderShipStackLevel[] {
  const body = length / 2 - endLength;
  const upper: RenderShipStackLevel[] = [{ y: body, radius }];
  if (ends === 'dome') {
    for (let i = 1; i <= DOME_LEVELS; i++) {
      const angle = (i / DOME_LEVELS) * (Math.PI / 2);
      upper.push({ y: body + endLength * Math.sin(angle), radius: i === DOME_LEVELS ? 0 : radius * Math.cos(angle) });
    }
  } else if (ends !== 'flat') upper.push({ y: length / 2, radius: radius * TAPER[ends] });
  return [...upper.map((level) => ({ y: -level.y, radius: level.radius })).reverse(), ...upper];
}
