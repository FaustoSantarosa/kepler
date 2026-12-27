// @file A robot's global numbers: speed, battery, computing, load, senses and weight, each added up over the parts it has now. No 3D. Decisions 0034, 0038.
import type { RenderRobotBuild } from './renderRobotBuild';
import { renderRobotBuild_isUpright } from './renderRobotBuild';

export interface RenderRobotTotals {
  /** Speeds on flat ground, game units a second: all wheels together, and all helices together (0: none), slowed by the weight. The sideways helix adds to both, but gives neither by itself. */
  ground: number;
  flight: number;
  /** Levels of all energy, computation and storage systems. */
  battery: number;
  computing: number;
  load: number;
  /** The sensor types it has (each allows its own behaviours). */
  senses: string[];
  /** Every type has one fixed weight, whatever its level. */
  weight: number;
}

export function renderRobotTotals_make(c: { weight: Record<string, number>; slowPerWeight: number }, build: RenderRobotBuild): RenderRobotTotals {
  const renderRobotTotals_levels = (type: string) => build.parts.reduce((sum, p) => sum + (p.type === type ? p.level : 0), 0);
  const weight = build.parts.reduce((sum, p) => sum + c.weight[p.type], 0);
  const speeds = { wheels: 0, helix: 0, side: 0 };
  for (const p of build.parts) if (p.look.kind === 'locomotion') speeds[renderRobotBuild_isUpright(p) ? p.look.design.kind : 'side'] += p.look.design.speed;
  const renderRobotTotals_speed = (own: number) => (own ? (own + speeds.side) / (1 + c.slowPerWeight * weight) : 0);
  return {
    ground: renderRobotTotals_speed(speeds.wheels),
    flight: renderRobotTotals_speed(speeds.helix),
    battery: renderRobotTotals_levels('energy'),
    computing: renderRobotTotals_levels('computation'),
    load: renderRobotTotals_levels('storage'),
    senses: build.parts.flatMap((p) => (p.look.kind === 'sensor' ? [p.look.design.type] : [])),
    weight,
  };
}
