// @file Where a robot's wheels and helices go: under its bottom parts, over its top parts, and one helix sideways on an outer part. No 3D. Decisions 0033, 0038.
import type { RenderRobotLocomotionConfig, RenderRobotLocomotionDesign, RenderRobotLocomotionKind, RenderRobotLocomotionUnit } from './renderRobotLocomotion';
import { renderRobotLocomotion_ground } from './renderRobotLocomotion';
import type { RenderRobotSensorPlaceBox } from './renderRobotSensorPlace';
import { renderRobotSensorPlace_crosses, renderRobotSensorPlace_overlap } from './renderRobotSensorPlace';

export interface RenderRobotLocomotionPlacePoint {
  x: number;
  y: number;
  z: number;
}

export interface RenderRobotLocomotionPlaceBody extends RenderRobotLocomotionPlacePoint {
  /** From its center to its highest and to its lowest point. */
  up: number;
  down: number;
  /** Open at the top (storage): no helix goes over it. */
  open: boolean;
  /** Has its one joint and takes no other (grabbing). */
  final: boolean;
}

/** A part that may carry the sideways helix. */
export interface RenderRobotLocomotionPlaceHost extends RenderRobotLocomotionPlacePoint {
  /** Its index (or id), handed back in the unit. */
  host: number;
  turn: number;
  box: RenderRobotSensorPlaceBox;
}

/** The most joints a part has side by side (line), and how far out a joint may be lengthened to find room. */
export const renderRobotLocomotionPlace_SIDES = 2;
export const renderRobotLocomotionPlace_LONGER = [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.4, 1.6];
const EPS = 1e-3;

/** The body's bottom parts (indexes) for wheels, its top parts for helices, by their height alone, final parts (grabbing) left out; the nearest to the robot's center first. */
export function renderRobotLocomotionPlace_hosts(kind: RenderRobotLocomotionKind, body: readonly RenderRobotLocomotionPlaceBody[], range: number): number[] {
  const up = kind === 'wheels' ? -1 : 1;
  const last = Math.max(...body.filter((p) => !p.final).map((p) => up * p.y));
  const [mx, mz] = [body.reduce((sum, p) => sum + p.x, 0) / body.length, body.reduce((sum, p) => sum + p.z, 0) / body.length];
  const renderRobotLocomotionPlace_off = (i: number) => Math.round(Math.hypot(body[i].x - mx, body[i].z - mz) / EPS);
  return body.map((_, i) => i).filter((i) => !body[i].final && last - up * body[i].y <= range + EPS && !(up > 0 && body[i].open)).sort((p, q) => renderRobotLocomotionPlace_off(p) - renderRobotLocomotionPlace_off(q) || p - q);
}

/** Half the distance between the two nearest of these parts seen from above, less the clearance (one part: no limit). */
export function renderRobotLocomotionPlace_room(hosts: readonly number[], body: readonly RenderRobotLocomotionPlaceBody[], clearance: number): number {
  return Math.min(Infinity, ...hosts.flatMap((p, i) => hosts.slice(0, i).map((q) => (Math.hypot(body[p].x - body[q].x, body[p].z - body[q].z) - clearance) / 2)));
}

/**
 * Every place for a unit of this kind, one per host. All are at one height, beyond every body part, whatever their hosts'
 * heights: the joints make up for it. It depends only on the body, so adding or losing units moves nothing. `free`: whether
 * the joint has a clear way. A host with no way, or no room beside the units before it, has no place.
 */
export function renderRobotLocomotionPlace_places(design: RenderRobotLocomotionDesign, hosts: readonly number[], body: readonly RenderRobotLocomotionPlaceBody[], clearance: number, free: (unit: RenderRobotLocomotionUnit) => boolean): RenderRobotLocomotionUnit[] {
  const up = design.kind === 'helix' ? 1 : -1;
  const y = up * (Math.max(...body.map((p) => up * p.y + (up > 0 ? p.up : p.down))) + clearance + design.distance + design.hostSide);
  const units: RenderRobotLocomotionUnit[] = [];
  for (const host of hosts) {
    const unit = { kind: design.kind, host, x: body[host].x, y, z: body[host].z };
    if (units.some((u) => Math.hypot(u.x - unit.x, u.z - unit.z) < 2 * design.across - EPS) || !free(unit)) continue;
    units.push(unit);
  }
  return units;
}

/** The room a unit takes, however it tilts or turns. */
export function renderRobotLocomotionPlace_box(c: RenderRobotLocomotionConfig, d: RenderRobotLocomotionDesign, at: RenderRobotLocomotionPlacePoint, way?: readonly [number, number, number]): RenderRobotSensorPlaceBox {
  const out = d.lift + d.depth;
  if (way) {
    const middle = (out - d.ball) / 2;
    return { x: at.x + way[0] * middle, y: at.y, z: at.z + way[2] * middle, hx: d.reach, hy: d.reach, hz: (out + d.ball) / 2, turn: Math.atan2(way[0], way[2]) };
  }
  const side = Math.hypot(d.reach, Math.max(...d.plates) + out);
  const [up, down] = d.kind === 'wheels' ? [d.hostSide, -renderRobotLocomotion_ground(d)] : [d.reach * Math.sin((c.locomotion.helix.maxTilt * Math.PI) / 180) + out, d.hostSide];
  return { x: at.x, y: at.y + (up - down) / 2, z: at.z, hx: side, hy: (up + down) / 2, hz: side, turn: 0 };
}

/**
 * The sideways helix: on an outer part (the outermost first), looking away from the robot's middle, with the shortest joint
 * that keeps it clear of every box and joint, and over `low`. null: no room.
 */
export function renderRobotLocomotionPlace_side(c: RenderRobotLocomotionConfig, d: RenderRobotLocomotionDesign, hosts: readonly RenderRobotLocomotionPlaceHost[], middle: readonly [number, number], boxes: readonly RenderRobotSensorPlaceBox[], joints: readonly [RenderRobotLocomotionPlacePoint, RenderRobotLocomotionPlacePoint][], low: number): RenderRobotLocomotionUnit | null {
  const renderRobotLocomotionPlace_far = (h: RenderRobotLocomotionPlacePoint) => Math.round(Math.hypot(h.x - middle[0], h.z - middle[1]) / EPS);
  const outer = [...hosts].sort((p, q) => renderRobotLocomotionPlace_far(q) - renderRobotLocomotionPlace_far(p) || p.host - q.host);
  for (const longer of renderRobotLocomotionPlace_LONGER) {
    for (const h of outer) {
      for (const side of [0, 90, 270, 180]) {
        const turn = ((h.turn + side) * Math.PI) / 180;
        const way: [number, number, number] = [Math.sin(turn), 0, Math.cos(turn)];
        if (way[0] * (h.x - middle[0]) + way[2] * (h.z - middle[1]) < -EPS) continue;
        const far = (side % 180 ? h.box.hx : h.box.hz) + c.clearance + d.distance + d.ball + longer;
        const unit: RenderRobotLocomotionUnit = { kind: 'helix', host: h.host, x: h.x + way[0] * far, y: h.y, z: h.z + way[2] * far, way };
        const box = renderRobotLocomotionPlace_box(c, d, unit, way);
        if (box.y - box.hy < low - EPS || boxes.some((other) => renderRobotSensorPlace_overlap(other, box, c.clearance / 2))) continue;
        if (joints.some(([a, b]) => renderRobotSensorPlace_crosses(box, a, b))) continue;
        if (boxes.some((other) => other !== h.box && renderRobotSensorPlace_crosses(other, h, unit))) continue;
        return unit;
      }
    }
  }
  return null;
}
