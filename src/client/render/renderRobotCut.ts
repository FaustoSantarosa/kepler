// @file Draws robots burning something with their laser: a rock too big to load (gameRobotCut: from its top down, and it breaks, the game's doing, as the beam reaches the ground), or the broken part of a ship or a suit they repair (gameRobotMend, gameRobotSuit, renderRobotMend). The arm turns to it, then beam and smoke.
//
// The game says who burns what and since when; the phases are the game's (config_ROBOT_CUT, config_ROBOT_MEND). Rocks are drawn in batches
// (renderBatches), so the rock's outline comes from its kind's own mesh. Called by renderRobotCraft_update.
import * as THREE from 'three';
import { config_ROBOT_CUT, config_ROBOT_MEND, config_TICK_RATE_HZ } from '../../shared/config';
import { renderCraftOutline_at, renderCraftOutline_make } from './renderCraftOutline';
import type { RenderParticles } from './renderParticles';
import { renderParticles_emit } from './renderParticles';
import type { RenderRobotArmMeshFound } from './renderRobotArmMesh';
import { renderRobotArmMesh_pose } from './renderRobotArmMesh';
import type { RenderRobotBeam } from './renderRobotBeam';
import { renderRobotBeam_arm, renderRobotBeam_end, renderRobotBeam_make, renderRobotBeam_show } from './renderRobotBeam';
import { renderKinds_key } from './renderKinds';
import { renderRobotMend_aim } from './renderRobotMend';
import { renderShapes_build } from './renderShapes';

/** Of the aiming, the part spent stretching the arm straight; seconds it takes to fold back. */
const ALIGN = 0.45;
const BACK = 0.45;
/** How far the beam shakes to each side of its line (1 = the rock's edge), and how often a second. */
const SHAKE = 0.12;
const SHAKES = 5;
/** Smoke, times the laser shot's. */
const SMOKE = 0.8;
/** The own clock is set to the game's when this far off (seconds). */
const OFF = 0.25;
const GRIP = { open: 0, close: 0 };

/** A thing to draw, as much as this needs (renderThings'). */
export interface RenderRobotCutThing {
  id: number;
  typeKey: string;
  material?: string;
  /** A robot cutting: which rock, for how many seconds. */
  cutting?: { rock: number; elapsed: number } | null;
  /** A robot repairing: which ship or astronaut and what of it, for how many seconds. */
  mending?: { target: number; part: string; elapsed: number } | null;
}

/** What a robot burns now. */
interface RenderRobotCutWork {
  target: number;
  /** The ship's broken system or the suit's instrument; '' = cutting a rock. */
  part: string;
  elapsed: number;
}

interface RenderRobotCutJob {
  robot: THREE.Object3D;
  target: number;
  part: string;
  /** Seconds it aims, and burns. */
  aim: number;
  burn: number;
  arm: RenderRobotArmMeshFound | null;
  /** Where the beam hits now (world). */
  point: (clock: number, dt: number) => THREE.Vector3;
  beam: RenderRobotBeam;
  clock: number;
  /** The last point hit (world): the arm folds back from there once it is done. */
  hit: THREE.Vector3;
}

const jobs = new Map<number, RenderRobotCutJob>();

/** Each frame, after the things moved. `frame`: the things' group; `get`: a thing's object. */
export function renderRobotCut_update(frame: THREE.Object3D, things: readonly RenderRobotCutThing[], get: (id: number) => THREE.Object3D | undefined, smoke: RenderParticles, dt: number): void {
  const seen = new Set<number>();
  for (const thing of things) {
    const { id } = thing;
    const work = renderRobotCut_work(thing);
    const robot = work ? get(id) : undefined;
    const object = work ? get(work.target) : undefined;
    if (!work || !robot || !object) continue;
    let job = jobs.get(id);
    if (job && (job.robot !== robot || job.target !== work.target || job.part !== work.part)) {
      renderRobotCut_end(id, job);
      job = undefined;
    }
    job ??= renderRobotCut_start(frame, robot, object, things.find((t) => t.id === work.target)!, work);
    jobs.set(id, job);
    seen.add(id);
    job.clock += dt;
    if (Math.abs(job.clock - work.elapsed) > OFF) job.clock = work.elapsed;
    renderRobotCut_step(frame, job, smoke, dt);
  }
  for (const [id, job] of jobs) if (!seen.has(id)) renderRobotCut_back(frame, id, job, dt);
}

function renderRobotCut_work({ cutting, mending }: RenderRobotCutThing): RenderRobotCutWork | null {
  if (cutting) return { target: cutting.rock, part: '', elapsed: cutting.elapsed };
  return mending ? { target: mending.target, part: mending.part, elapsed: mending.elapsed } : null;
}

function renderRobotCut_start(frame: THREE.Object3D, robot: THREE.Object3D, object: THREE.Object3D, thing: RenderRobotCutThing, { target, part, elapsed }: RenderRobotCutWork): RenderRobotCutJob {
  robot.updateWorldMatrix(true, true);
  const there = new THREE.Vector3().setFromMatrixPosition(renderRobotCut_matrix(frame, object));
  const arm = renderRobotBeam_arm(robot, there);
  const laser = (arm?.object ?? robot).getWorldPosition(new THREE.Vector3());
  const ticks = part ? config_ROBOT_MEND : config_ROBOT_CUT;
  const aim = ticks.aimTicks / config_TICK_RATE_HZ;
  const burn = ticks.burnTicks / config_TICK_RATE_HZ;
  const point = part ? renderRobotMend_aim(object, part, laser) : renderRobotCut_down(frame, object, thing, laser, aim, burn);
  return { robot, target, part, aim, burn, arm, point, beam: renderRobotBeam_make(frame, arm), clock: elapsed, hit: there };
}

/** Down a rock's outline, as seen from the laser. */
function renderRobotCut_down(frame: THREE.Object3D, object: THREE.Object3D, thing: RenderRobotCutThing, laser: THREE.Vector3, aim: number, burn: number): (clock: number) => THREE.Vector3 {
  const shape = renderShapes_build(renderKinds_key(thing.typeKey, thing.id, thing.material));
  shape.updateMatrixWorld(true);
  const outline = renderCraftOutline_make(shape, laser.applyMatrix4(renderRobotCut_matrix(frame, object).invert()).setY(0));
  const low = Math.max(outline.low, 0); // its foot is under the ground
  return (clock) => {
    const down = Math.min(1, Math.max(0, (clock - aim) / burn));
    const shake = clock >= aim ? SHAKE * Math.sin(clock * SHAKES * 2 * Math.PI) : 0;
    return renderCraftOutline_at(outline, outline.high + (low - outline.high) * down, shake).applyMatrix4(renderRobotCut_matrix(frame, object));
  };
}

function renderRobotCut_step(frame: THREE.Object3D, job: RenderRobotCutJob, smoke: RenderParticles, dt: number): void {
  const { arm, beam, clock } = job;
  const burning = clock >= job.aim;
  job.hit = job.point(clock, dt);
  if (arm) {
    const aim = { straight: renderRobotCut_ease(clock / (job.aim * ALIGN)), turn: renderRobotCut_ease((clock - job.aim * ALIGN) / (job.aim * (1 - ALIGN))), back: 0 };
    renderRobotArmMesh_pose(arm.object, { target: job.hit, reach: 0, grip: 0, firing: true, aim }, GRIP);
  }
  renderRobotBeam_show(frame, beam, arm, job.hit, clock, burning);
  if (!burning) return;
  const at = frame.worldToLocal(job.hit.clone());
  renderParticles_emit(smoke, job, at, at.clone().normalize(), 1, dt, SMOKE, 1.2);
}

/** Where a rock is in the world: a batched one is not in the scene itself (renderBatches), its place is in the things' group. */
function renderRobotCut_matrix(frame: THREE.Object3D, object: THREE.Object3D): THREE.Matrix4 {
  object.updateMatrix();
  frame.updateWorldMatrix(true, false);
  return new THREE.Matrix4().multiplyMatrices(frame.matrixWorld, object.matrix);
}

/** Done, or stopped: the beam is off and the arm folds back. */
function renderRobotCut_back(frame: THREE.Object3D, id: number, job: RenderRobotCutJob, dt: number): void {
  const done = job.aim + job.burn;
  if (job.beam.mesh.visible || job.clock < done) job.clock = done;
  renderRobotBeam_show(frame, job.beam, job.arm, job.hit, 0, false);
  job.clock += dt;
  const back = (job.clock - done) / BACK;
  if (back >= 1 || !job.robot.parent) return renderRobotCut_end(id, job);
  if (job.arm) renderRobotArmMesh_pose(job.arm.object, { target: job.hit, reach: 0, grip: 0, firing: false, aim: { straight: 1, turn: 1, back: renderRobotCut_ease(back) } }, GRIP);
}

function renderRobotCut_end(id: number, job: RenderRobotCutJob): void {
  jobs.delete(id);
  if (job.arm) renderRobotArmMesh_pose(job.arm.object, { target: null, reach: 0, grip: 0, firing: false }, GRIP);
  renderRobotBeam_end(job.beam);
}

/** Eased out, cubic; 0 before, 1 after. */
function renderRobotCut_ease(t: number): number {
  return 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
}
