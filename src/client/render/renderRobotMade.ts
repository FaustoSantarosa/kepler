// @file A part a robot crafts (config_ROBOT_KINDS) at any level: loose, of the robot's own design, even of a kind it has none of. No 3D.
//
// Wheels and helices are the group's own at that level, sensors its own of that type, a battery its own energy system
// with that many lights, a storage its own shape grown to that level's room, grabbers and lasers its own arm. Parts that
// hold others have a growth half joint on every end; the rest have their one, free, as long as a growth one, so all of
// them join a robot like any loose part (renderRobotBuildAdd).
import type { config_ROBOT_KINDS } from '../../shared/config';
import { renderRobotArm_level } from './renderRobotArm';
import type { RenderRobotBuildLook, RenderRobotBuildPart, RenderRobotBuildPiece } from './renderRobotBuild';
import { renderRobotBuild_orient } from './renderRobotBuild';
import type { RenderRobotBuildHalf } from './renderRobotBuildHalf';
import { renderRobotBuildHalf_growth, renderRobotBuildHalf_length } from './renderRobotBuildHalf';
import type { RenderRobotDesignConfig } from './renderRobotDesign';
import { renderRobotLocomotion_design } from './renderRobotLocomotion';
import type { RenderRobotPartVector } from './renderRobotPart';
import type { RenderRobotPlanModel, RenderRobotPlanRobot } from './renderRobotPlan';
import { renderRobotPlan_key, renderRobotPlan_solid } from './renderRobotPlan';
import { renderRobotStorage_key, renderRobotStorage_make } from './renderRobotStorage';
import type { RenderVariationValues } from './renderVariation';

export type RenderRobotMadeKind = (typeof config_ROBOT_KINDS)[number];

export function renderRobotMade_piece(c: RenderRobotDesignConfig, v: RenderVariationValues, robot: RenderRobotPlanRobot, kind: RenderRobotMadeKind, level: number): RenderRobotBuildPiece {
  const { length, sideAngle } = c.growth;
  if (kind === 'wheels' || kind === 'helix') {
    const design = renderRobotLocomotion_design(c, v, kind, level, robot.joint.reach, robot.room[kind]);
    return renderRobotMade_final(robot, kind, level, { kind: 'locomotion', design }, (kind === 'wheels' ? design.hostSide : design.ball) + length, kind === 'wheels' ? 'top' : 'bottom');
  }
  if (kind === 'light' || kind === 'magnetism' || kind === 'radiation') return renderRobotMade_final(robot, 'sensor', 0, { kind: 'sensor', design: robot.sensor[kind] }, length, 'bottom');
  const type = kind === 'battery' ? 'energy' : kind;
  const model = type === 'storage' ? renderRobotMade_storage(c, v, level) : robot.models.get(renderRobotPlan_key(type, level)) ?? (type === 'energy' ? renderRobotPlan_solid(c, v, robot.design, robot.joint.reach, 'energy', level) : robot.models.get(type) as RenderRobotPlanModel);
  const final = type === 'grabbing' || type === 'laser';
  const halves = renderRobotBuildHalf_growth(model.hull ?? model.faces, [], type === 'storage', length, sideAngle);
  // An arm has its one joint, at a side.
  return renderRobotMade_loose({ id: 0, type, level, look: { kind: 'body', model, ...(final ? { arm: renderRobotArm_level(robot.arm, level) } : {}) }, x: 0, y: 0, z: 0, turn: 0, joint: robot.joint, halves: final ? halves.filter((h) => h.end === 'left') : halves });
}

function renderRobotMade_final(robot: RenderRobotPlanRobot, type: 'wheels' | 'helix' | 'sensor', level: number, look: RenderRobotBuildLook, long: number, end: RenderRobotBuildHalf['end']): RenderRobotBuildPiece {
  return renderRobotMade_loose(renderRobotBuild_orient({ id: 0, type, level, look, x: 0, y: 0, z: 0, turn: 0, joint: robot.joint, halves: [{ end, tip: [0, long, 0], front: [0, 0, 1], joined: null, hand: -1 }] }, undefined));
}

function renderRobotMade_loose(part: RenderRobotBuildPart): RenderRobotBuildPiece {
  const { tip } = part.halves[0];
  const long = renderRobotBuildHalf_length(tip);
  return { part, anchor: { origin: tip, way: tip.map((k) => -k / long) as RenderRobotPartVector } };
}

/** The robot's own storage shape, as big as makes it this level. */
function renderRobotMade_storage(c: RenderRobotDesignConfig, v: RenderVariationValues, level: number): RenderRobotPlanModel {
  const at = renderRobotStorage_key(1);
  const wanted = (level - 0.5) * c.storage.capacityPerLevel;
  const renderRobotMade_shell = (scale: number) => renderRobotStorage_make(c, { ...v, [`${at}.radiusX`]: v[`${at}.radiusX`] * scale, [`${at}.radiusY`]: v[`${at}.radiusY`] * scale }, 1);
  let [low, high] = [0.2, 12];
  for (let i = 0; i < 24; i++) {
    const half = (low + high) / 2;
    if (renderRobotMade_shell(half).capacity < wanted) low = half;
    else high = half;
  }
  const { faces, hull, capacity } = renderRobotMade_shell(high);
  return { type: 'storage', level, shape: null, faces, hull, capacity, lights: null };
}
