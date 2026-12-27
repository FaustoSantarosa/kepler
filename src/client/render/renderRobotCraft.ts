// @file Draws robots crafting (gameRobotCraft): the laser aims at the foot of the piece, climbs it eased out with smoke all the way, and the piece appears under the beam red hot (renderCraftGlow), then cools to its own colors. On the ground, or on its own body (self-craft).
//
// The game says who makes what and since when; the phases are the game's (config_ROBOT_CRAFT). Between ticks each browser
// runs its own clock, kept in step. The beam follows the piece's outline at each height, sweeping from side to side.
import * as THREE from 'three';
import { config_ROBOT_CRAFT, config_ROBOT_MADE, config_TICK_RATE_HZ } from '../../shared/config';
import { renderClouds_gasMaterial } from './renderClouds';
import type { RenderCraftGlow } from './renderCraftGlow';
import { renderCraftGlow_end, renderCraftGlow_follow, renderCraftGlow_start } from './renderCraftGlow';
import type { RenderCraftOutline } from './renderCraftOutline';
import { renderCraftOutline_at, renderCraftOutline_make } from './renderCraftOutline';
import type { RenderParticles } from './renderParticles';
import { renderParticles_KINDS, renderParticles_create, renderParticles_emit, renderParticles_update } from './renderParticles';
import type { RenderRobotArmMeshFound } from './renderRobotArmMesh';
import { renderRobotArmMesh_pose } from './renderRobotArmMesh';
import type { RenderRobotBeam } from './renderRobotBeam';
import { renderRobotBeam_arm, renderRobotBeam_end, renderRobotBeam_make, renderRobotBeam_sample, renderRobotBeam_show } from './renderRobotBeam';
import type { RenderRobotCutThing } from './renderRobotCut';
import { renderRobotCut_update } from './renderRobotCut';
import type { RenderRobotGamePrint } from './renderRobotGame';
import type { RenderSnapWay } from './renderSnap';
import { renderSnap_new, renderSnap_step } from './renderSnap';
import { renderRobotThink_update } from './renderRobotThink';
import { renderRobotGame_piece, renderRobotGame_print, renderRobotGame_update } from './renderRobotGame';

/** Seconds of each phase. */
const AIM = config_ROBOT_CRAFT.aimTicks / config_TICK_RATE_HZ;
const RISE = config_ROBOT_CRAFT.riseTicks / config_TICK_RATE_HZ;
const COOL = config_ROBOT_CRAFT.coolTicks / config_TICK_RATE_HZ;
/** Of the aiming, the part spent stretching the arm straight; seconds the arm takes to fold back. */
const ALIGN = 0.45;
const BACK = 0.45;
/** The beam's side to side sweeps a second. */
const SWEEP = 1.7;
/** Smoke, times the laser shot's (it burns for seconds, not a moment). */
const SMOKE = 0.55;
/** The own clock is set to the game's when this far off (seconds). */
const OFF = 0.25;
const GRIP = { open: 0, close: 0 };
const REST = { target: null, reach: 0, grip: 0, firing: false };

/** A thing to draw, as much as this needs (renderThings'). */
interface RenderRobotCraftThing extends RenderRobotCutThing {
  /** Being crafted: by which robot, for how many seconds. By itself: a robot printing its last fitted part on its body. */
  making?: { by: number; elapsed: number } | null;
}

interface RenderRobotCraftJob {
  /** The drawn thing: the piece, or the robot printing one on itself (`print`). */
  object: THREE.Object3D;
  piece: THREE.Object3D;
  print: RenderRobotGamePrint | null;
  robot: THREE.Object3D | undefined;
  arm: RenderRobotArmMeshFound | null;
  glow: RenderCraftGlow;
  outline: RenderCraftOutline;
  beam: RenderRobotBeam;
  /** Its clock: the laser lights and goes out on the music. */
  way: RenderSnapWay;
}

const jobs = new Map<number, RenderRobotCraftJob>();
let smoke: RenderParticles | null = null;

/** Each frame, after the things moved: robots' own motion (renderRobotGame_update), then what they craft, and cut or repair (renderRobotCut). `frame`: the things' group (its origin = the planet's center); `get`: a thing's object. */
export function renderRobotCraft_update(frame: THREE.Object3D, things: readonly RenderRobotCraftThing[], get: (id: number) => THREE.Object3D | undefined, dt: number): void {
  renderRobotGame_update(dt);
  smoke ??= renderRobotCraft_ready(frame);
  const seen = new Set<number>();
  for (const { id, making } of things) {
    const object = making ? get(id) : undefined;
    if (!making || !object) continue;
    const robot = get(making.by);
    let job = jobs.get(id);
    if (job && (job.object !== object || job.robot !== robot)) {
      renderRobotCraft_end(id, job);
      job = undefined;
    }
    job ??= renderRobotCraft_start(frame, object, robot, making.elapsed) ?? undefined;
    if (!job) continue;
    jobs.set(id, job);
    seen.add(id);
    renderSnap_step(job.way, dt);
    if (Math.abs(job.way.real - making.elapsed) > OFF) job.way = renderRobotCraft_way(making.elapsed);
    renderRobotCraft_step(frame, job, dt);
  }
  for (const [id, job] of jobs) if (!seen.has(id)) renderRobotCraft_end(id, job);
  renderRobotThink_update([...jobs.values()]);
  renderRobotCut_update(frame, things, get, smoke, dt);
  if (smoke.list.length > 0 || smoke.mesh.count > 0) renderParticles_update(smoke, dt);
}

/** The smoke, and one hidden of everything else a craft draws, so it is all compiled behind the loading screen. */
function renderRobotCraft_ready(frame: THREE.Object3D): RenderParticles {
  const sample = new THREE.Group();
  sample.name = 'craft samples (hidden)';
  sample.visible = false;
  const piece = renderRobotGame_piece(0, config_ROBOT_MADE);
  piece.traverse((o) => void (o.castShadow = o.receiveShadow = (o as THREE.Mesh).isMesh));
  renderCraftGlow_start(piece, 0);
  sample.add(piece, ...renderRobotBeam_sample());
  frame.add(sample);
  return renderParticles_create(frame, renderParticles_KINDS.laserSmoke, renderClouds_gasMaterial());
}

function renderRobotCraft_start(frame: THREE.Object3D, object: THREE.Object3D, robot: THREE.Object3D | undefined, elapsed: number): RenderRobotCraftJob | null {
  const print = object === robot ? renderRobotGame_print(object) : null;
  if (object === robot && !print) return null; // the part found no joint: nothing to show
  const piece = print?.piece ?? object;
  piece.updateWorldMatrix(true, true);
  const arm = renderRobotBeam_arm(robot, piece.getWorldPosition(new THREE.Vector3()));
  // On its own body the laser stands at its arm's shoulder; from the robot's middle a piece on the ground is as good.
  const laser = print ? arm?.object : robot;
  const outline = renderCraftOutline_make(piece, (laser ? piece.worldToLocal(laser.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3(0, 0, 1)).setY(0));
  return { object, piece, print, robot, arm, glow: renderCraftGlow_start(piece, outline.low - 1), outline, beam: renderRobotBeam_make(frame, arm), way: renderRobotCraft_way(elapsed) };
}

function renderRobotCraft_way(elapsed: number): RenderSnapWay {
  return renderSnap_new(AIM + RISE + COOL, [AIM, AIM + RISE], elapsed);
}

function renderRobotCraft_end(id: number, job: RenderRobotCraftJob): void {
  jobs.delete(id);
  renderCraftGlow_end(job.glow);
  job.print?.end();
  if (job.arm) renderRobotArmMesh_pose(job.arm.object, REST, GRIP);
  renderRobotBeam_end(job.beam);
}

function renderRobotCraft_step(frame: THREE.Object3D, job: RenderRobotCraftJob, dt: number): void {
  const clock = job.way.drawn;
  const { glow, outline, arm, beam } = job;
  const rise = (clock - AIM) / RISE;
  const cool = (clock - AIM - RISE) / COOL;
  const burning = rise >= 0 && rise < 1;
  const height = outline.low + (outline.high - outline.low) * renderRobotCraft_ease(rise);
  glow.cut.value = rise < 0 ? outline.low - 1 : rise >= 1 ? outline.high + 1 : height;
  const fade = Math.min(1, Math.max(0, cool));
  glow.glow.value = 1 - fade * fade * (3 - 2 * fade);
  job.print?.settle(renderRobotCraft_ease(clock / AIM));
  renderCraftGlow_follow(glow);
  const hit = job.piece.localToWorld(renderCraftOutline_at(outline, rise < 0 ? outline.low : height, Math.sin(clock * SWEEP * 2 * Math.PI)));
  if (arm) renderRobotCraft_aim(arm, hit, clock);
  renderRobotBeam_show(frame, beam, arm, hit, clock, burning);
  if (!burning || !smoke) return;
  const at = frame.worldToLocal(hit.clone());
  renderParticles_emit(smoke, job, at, at.clone().normalize(), 1, dt, SMOKE, 1.2);
}

/** The arm at this moment: straight out of its joint, turned to the hit point (bent when that is near), there while it burns, back to rest. */
function renderRobotCraft_aim(arm: RenderRobotArmMeshFound, hit: THREE.Vector3, clock: number): void {
  const aim = {
    straight: renderRobotCraft_ease(clock / (AIM * ALIGN)),
    turn: renderRobotCraft_ease((clock - AIM * ALIGN) / (AIM * (1 - ALIGN))),
    back: renderRobotCraft_ease((clock - AIM - RISE) / BACK),
  };
  renderRobotArmMesh_pose(arm.object, { target: hit, reach: 0, grip: 0, firing: clock < AIM + RISE, aim }, GRIP);
}

/** Eased out, cubic; 0 before, 1 after. */
function renderRobotCraft_ease(t: number): number {
  return 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
}
