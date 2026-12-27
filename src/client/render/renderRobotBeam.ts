// @file A robot's laser beam from its lens to the point it hits, with a halo there: for crafting (renderRobotCraft) and cutting rocks (renderRobotCut).
import * as THREE from 'three';
import { renderHalo_create } from './renderHalo';
import { renderLightColors_MEANING } from './renderLightColors';
import type { RenderRobotArmMeshFound } from './renderRobotArmMesh';
import { renderRobotArmMesh_find } from './renderRobotArmMesh';

/** The beam's width, times the lens's. */
const BEAM_WIDTH = 0.8;

export interface RenderRobotBeam {
  mesh: THREE.Mesh;
  halo: THREE.Sprite;
  haloSize: number;
  /** World width. */
  width: number;
}

const BEAM = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const BEAM_MATERIAL = new THREE.MeshBasicMaterial({ color: renderLightColors_MEANING.laser.glow, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

/** The robot's laser arm nearest to a point (world); null: it has none. */
export function renderRobotBeam_arm(robot: THREE.Object3D | undefined, there: THREE.Vector3): RenderRobotArmMeshFound | null {
  const lasers = robot ? renderRobotArmMesh_find(robot).filter((arm) => arm.tipKind === 'laser') : [];
  const renderRobotBeam_far = (arm: RenderRobotArmMeshFound) => arm.object.getWorldPosition(new THREE.Vector3()).distanceTo(there);
  return lasers.length > 0 ? lasers.reduce((best, a) => (renderRobotBeam_far(a) < renderRobotBeam_far(best) ? a : best)) : null;
}

/** A beam for this arm, still off. `frame`: the things' group. */
export function renderRobotBeam_make(frame: THREE.Object3D, arm: RenderRobotArmMeshFound | null): RenderRobotBeam {
  const unit = arm ? arm.object.getWorldScale(new THREE.Vector3()).x : 1;
  const width = arm ? Math.max(arm.design.laser.lens.x, arm.design.laser.lens.y) * unit * BEAM_WIDTH : 0.03;
  const mesh = new THREE.Mesh(BEAM, BEAM_MATERIAL);
  mesh.name = 'laser beam';
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  const halo = renderHalo_create(renderLightColors_MEANING.laser.glow, width * 4);
  mesh.visible = halo.visible = false;
  frame.add(mesh, halo);
  return { mesh, halo, haloSize: halo.scale.x, width };
}

/** A beam of its own, no arm needed (world `width`): move it with renderRobotBeam_draw. */
export function renderRobotBeam_ray(frame: THREE.Object3D, width: number): RenderRobotBeam {
  const beam = renderRobotBeam_make(frame, null);
  beam.width = width;
  beam.halo.scale.setScalar((beam.haloSize *= width / 0.03));
  return beam;
}

/** This frame: on or off, from the arm's lens (already posed) to `hit` (world). `clock`: seconds, for its flicker. */
export function renderRobotBeam_show(frame: THREE.Object3D, beam: RenderRobotBeam, arm: RenderRobotArmMeshFound | null, hit: THREE.Vector3, clock: number, on: boolean): void {
  if (on && arm) arm.tip.updateWorldMatrix(true, false);
  const from = arm ? arm.tip.localToWorld(new THREE.Vector3(0, arm.design.laser.base.z + arm.design.laser.lens.z, 0)) : hit;
  renderRobotBeam_draw(frame, beam, from, hit, clock, on && !!arm);
}

/** This frame: the beam from one point to another (world). */
export function renderRobotBeam_draw(frame: THREE.Object3D, beam: RenderRobotBeam, from: THREE.Vector3, hit: THREE.Vector3, clock: number, on: boolean): void {
  const { mesh, halo } = beam;
  mesh.visible = halo.visible = on;
  if (!on) return;
  const flicker = 0.85 + 0.15 * Math.sin(clock * 61) * Math.sin(clock * 37);
  // Its matrix is set as it is drawn: it faces whichever camera draws it.
  mesh.onBeforeRender = (_renderer, _scene, camera) => renderRobotBeam_face(mesh, from, hit, beam.width * flicker, camera);
  halo.position.copy(frame.worldToLocal(hit.clone()));
  halo.scale.setScalar(beam.haloSize * (0.8 + 0.4 * flicker));
}

export function renderRobotBeam_end(beam: RenderRobotBeam): void {
  beam.mesh.removeFromParent();
  beam.halo.removeFromParent();
}

/** One to compile behind the loading screen. */
export function renderRobotBeam_sample(): THREE.Object3D[] {
  return [new THREE.Mesh(BEAM, BEAM_MATERIAL), renderHalo_create(renderLightColors_MEANING.laser.glow, 0.1)];
}

/** A flat rectangle from `from` to `to`, turned about its length to face the camera. */
function renderRobotBeam_face(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, width: number, camera: THREE.Camera): void {
  const y = to.clone().sub(from);
  const x = new THREE.Vector3().crossVectors(y, new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld).sub(from));
  if (x.lengthSq() < 1e-12) return;
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  mesh.matrixWorld.makeBasis(x.multiplyScalar(width), y, z).setPosition(from);
}
