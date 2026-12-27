// @file What an ecosystem's individuals excrete as the game draws it by the hundred: small lumps and drops that fall and lie a moment, puffs of gas that rise or sink, and a flash of light; one instanced mesh for all of them. (A single creature's own, in detail: renderBiotaWaste.)
import * as THREE from 'three';
import type { RenderBiotaBake } from './renderBiotaBake';
import type { RenderBiotaSpinePlan } from './renderBiotaSpine';
import { renderBiotaWaste_RISES, renderBiotaWaste_SOLIDS } from './renderBiotaWaste';
import { renderBodiesAirColor_of } from './renderBodiesAirColor';
import { renderLiquid_PRESETS } from './renderLiquid';
import { renderSeeThrough_add } from './renderSeeThrough';

/** Most at once (the oldest make room), and how many come out at a time, a moment apart (seconds). */
const [MOST, EACH, APART] = [96, 3, 0.18];
/** Seconds each lasts, by what it is; the last share of it shrinking. */
const LASTS: Record<RenderBiotaSpinePlan['waste']['kind'], number> = { solid: 6, liquid: 2.5, gas: 2.2, laser: 0.5 };
const [GRAVITY, FADES] = [7, 0.3];

interface RenderBiotaLeftPiece {
  from: THREE.Object3D;
  bake: RenderBiotaBake;
  waste: RenderBiotaSpinePlan['waste'];
  born: number;
  /** Out yet: from then on it goes its own way. */
  out: boolean;
  at: THREE.Vector3;
  speed: THREE.Vector3;
  floor: number;
  r: number;
}

let mesh: THREE.InstancedMesh | null = null;
let pieces: RenderBiotaLeftPiece[] = [];
const [up, push, scale, matrix, color] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Color()];
const level = new THREE.Quaternion();

/** For the CB's things (also after a landing); nothing lies there yet. */
export function renderBiotaLeft_init(parent: THREE.Object3D): void {
  if (!mesh) {
    mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), renderSeeThrough_add(new THREE.MeshStandardMaterial({ roughness: 0.8 })), MOST);
    mesh.setColorAt(0, color.set(0xffffff));
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.name = 'left';
  }
  mesh.count = 0;
  pieces = [];
  parent.add(mesh);
}

/** One excretes: `clock`: when it starts to come out. */
export function renderBiotaLeft_add(from: THREE.Object3D, bake: RenderBiotaBake, waste: RenderBiotaSpinePlan['waste'], clock: number): void {
  if (!bake.vent || !mesh) return;
  for (let i = 0; i < EACH; i++) pieces.push({ from, bake, waste, born: clock + i * APART, out: false, at: new THREE.Vector3(), speed: new THREE.Vector3(), floor: 0, r: 0 });
  if (pieces.length > MOST) pieces.splice(0, pieces.length - MOST);
}

export function renderBiotaLeft_step(clock: number, dt: number): void {
  if (!mesh || (!pieces.length && !mesh.count)) return;
  pieces = pieces.filter((p) => clock < p.born + LASTS[p.waste.kind]);
  let shown = 0;
  for (const piece of pieces) {
    if (clock < piece.born) continue;
    if (!piece.out) renderBiotaLeft_comeOut(piece);
    const { kind, material } = piece.waste;
    up.copy(piece.at).normalize();
    if (kind === 'gas') piece.speed.addScaledVector(up, (renderBiotaWaste_RISES[material] ?? 0) * dt);
    else if (kind !== 'laser') piece.speed.addScaledVector(up, -GRAVITY * dt);
    piece.at.addScaledVector(piece.speed, dt);
    if (kind !== 'laser' && piece.at.length() < piece.floor) (piece.at.setLength(piece.floor), piece.speed.set(0, 0, 0));
    const age = (clock - piece.born) / LASTS[kind];
    const size = piece.r * Math.min(1, (1 - age) / FADES) * (kind === 'gas' ? 1 + 2.5 * age : 1);
    mesh.setMatrixAt(shown, matrix.compose(piece.at, level, scale.setScalar(Math.max(1e-4, size))));
    mesh.setColorAt(shown, renderBiotaLeft_color(kind, material));
    shown++;
  }
  mesh.count = shown;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

function renderBiotaLeft_comeOut(piece: RenderBiotaLeftPiece): void {
  const { from, bake, waste } = piece;
  const vent = bake.vent as NonNullable<RenderBiotaBake['vent']>;
  piece.out = true;
  piece.at.copy(vent.at).applyQuaternion(from.quaternion).add(from.position);
  piece.r = Math.max(0.02, vent.r * (waste.kind === 'gas' ? 1.1 : 0.7));
  piece.floor = from.position.length() + piece.r * 0.6;
  piece.speed.copy(push.copy(vent.out).applyQuaternion(from.quaternion)).multiplyScalar(waste.kind === 'laser' ? 9 : 0.4 + waste.power / 80);
}

function renderBiotaLeft_color(kind: RenderBiotaSpinePlan['waste']['kind'], material: string): THREE.Color {
  if (kind === 'laser') return color.set(0xff5a4a);
  if (kind === 'gas') return color.set(renderBodiesAirColor_of(material, 'outer'));
  if (kind === 'liquid') return color.set(renderLiquid_PRESETS[material]?.shallowColor ?? '#4aa3d8');
  const [h, s, l] = renderBiotaWaste_SOLIDS[material] ?? renderBiotaWaste_SOLIDS.dung;
  return color.setHSL(h / 360, s / 100, l / 100);
}
