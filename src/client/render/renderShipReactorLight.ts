// @file Draws a ship's reactor light (renderShipReactor): a flat green light on its base, on one side of one link, dark while the reactor does not work.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderGlow_build } from './renderGlow';
import { renderLightColors_MEANING } from './renderLightColors';
import { renderModel_material } from './renderModel';
import { renderSeeThrough_add } from './renderSeeThrough';
import type { RenderShipReactorLight, RenderShipReactorSpot } from './renderShipReactor';
import type { RenderShipReactorOutlinePart } from './renderShipReactorOutline';

export const renderShipReactorLight_NAME = 'reactor';
const LIT = renderSeeThrough_add(new THREE.MeshBasicMaterial({ color: renderLightColors_MEANING.reactor.color }));
/** A dead reactor's glass. */
const DEAD = 0x16241a;
/** Most halos along a long light. */
const HALOS = 5;

/** The light as a part of its link, facing +z until renderShipReactorLight_stand. Its userData.show(works) sets it. */
export function renderShipReactorLight_build(reactor: RenderShipReactorLight, mount: THREE.Material): THREE.Group {
  const { parts, base, foot, height, rise, width, tall } = reactor;
  const group = new THREE.Group();
  group.name = renderShipReactorLight_NAME;
  const stand = new THREE.Mesh(renderShipReactorLight_slab({ outline: base }, -foot, height), mount);
  stand.name = 'reactor base';
  const face = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(mergeGeometries(parts.map((part) => renderShipReactorLight_slab(part, height - rise, height + rise))), LIT);
  face.name = 'reactor light';
  face.userData.noShadowCast = true;
  // Round halos in a row along the longer side, so a long light glows along all of it.
  const radius = Math.min(width, tall) / 2;
  const [longer, across] = [Math.max(width, tall), width >= tall];
  const count = Math.min(HALOS, Math.max(1, Math.round(longer / (2 * radius))));
  const color = new THREE.Color(renderLightColors_MEANING.reactor.glow);
  const glow = renderGlow_build(Array.from({ length: count }, (_, i) => {
    const at = count > 1 ? (i / (count - 1) - 0.5) * (longer - 2 * radius) : 0;
    return { at: new THREE.Vector3(across ? at : 0, across ? 0 : at, height + rise), radius, color };
  }));
  group.add(stand, face, glow);
  group.userData.show = (works: boolean) => {
    face.material = works ? LIT : renderModel_material(DEAD);
    glow.visible = works;
  };
  return group;
}

/** Puts it on its spot. */
export function renderShipReactorLight_stand(group: THREE.Object3D, { angle, distance }: RenderShipReactorSpot, y: number): void {
  group.rotation.y = angle;
  group.position.set(Math.sin(angle) * distance, y, Math.cos(angle) * distance);
}

function renderShipReactorLight_slab({ outline, hole }: RenderShipReactorOutlinePart, from: number, to: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  if (hole) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  const slab = new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false }).translate(0, 0, from);
  slab.clearGroups();
  return slab;
}
