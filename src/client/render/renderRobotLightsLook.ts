// @file How a robot's lights look, per type of part (energy, computation): the size of the whole array and its gap ratio, from which each light's size and gap follow; for computation also what they stand on: the face, one plate around them all, or a cylinder each. No 3D.
import type { RenderRobotDesignConfig, RenderRobotDesignShaped } from './renderRobotDesign';
import type { RenderVariationParam, RenderVariationValues } from './renderVariation';

/** Of all the levels of a type. */
export interface RenderRobotLightsLook {
  /** The array's longest side, from the outside of its first light to the outside of its last, without plate or cylinders. */
  size: number;
  /** The gap between two lights, × a light's width. */
  gapRatio: number;
  /** Kept free between a light, or what it stands on, and the face's edge. */
  edge: number;
  /** 0 on the face, 1 on one plate (the lights' footprint, offset), 2 on a cylinder each. Always 0 for energy. */
  enhance: number;
  /** How far the plate or the cylinder reaches past a light. */
  offset: number;
  /** How high the lights stand over the face. */
  height: number;
}

/** Of one level: its number and line of lights decide how big each one is. */
export interface RenderRobotLightsLookSized extends RenderRobotLightsLook {
  radius: number;
  /** Between two lights, or between two cylinders. */
  gap: number;
}

export function renderRobotLightsLook_params(c: RenderRobotDesignConfig): RenderVariationParam[] {
  const { energy, computation } = c.lights;
  const renderRobotLightsLook_param = (key: string, [min, max]: number[], integer = false): RenderVariationParam => ({ key: `lights.${key}`, min, max, integer });
  return [
    renderRobotLightsLook_param('energy.size', energy.size),
    renderRobotLightsLook_param('energy.gapRatio', energy.gapRatio),
    renderRobotLightsLook_param('computation.size', computation.size),
    renderRobotLightsLook_param('computation.gapRatio', computation.gapRatio),
    renderRobotLightsLook_param('computation.enhance', computation.enhance, true),
    renderRobotLightsLook_param('computation.offset', computation.offset),
    renderRobotLightsLook_param('computation.plateHeight', computation.plateHeight),
    renderRobotLightsLook_param('computation.cylinderHeight', computation.cylinderHeight),
  ];
}

export function renderRobotLightsLook_unused(v: RenderVariationValues): string[] {
  const enhance = v['lights.computation.enhance'] ?? 0;
  return [
    ...(enhance ? [] : ['lights.computation.offset']),
    ...(enhance === 1 ? [] : ['lights.computation.plateHeight']),
    ...(enhance === 2 ? [] : ['lights.computation.cylinderHeight']),
  ];
}

export function renderRobotLightsLook_make(c: RenderRobotDesignConfig, v: RenderVariationValues, type: RenderRobotDesignShaped): RenderRobotLightsLook {
  const { edge } = c.lights;
  const size = v[`lights.${type}.size`] ?? c.lights[type].size[0];
  const gapRatio = v[`lights.${type}.gapRatio`] ?? c.lights[type].gapRatio[0];
  const enhance = type === 'computation' ? v['lights.computation.enhance'] ?? 0 : 0;
  if (!enhance) return { size, gapRatio, edge, enhance, offset: 0, height: 0 };
  return { size, gapRatio, edge, enhance, offset: v['lights.computation.offset'] ?? 0, height: v[`lights.computation.${enhance === 1 ? 'plateHeight' : 'cylinderHeight'}`] ?? 0 };
}

/** `spread`: the farthest two lights' middles, in steps from one light to the next (0 for a single light, which fills the array). */
export function renderRobotLightsLook_sized(look: RenderRobotLightsLook, spread: number): RenderRobotLightsLookSized {
  const width = look.size / (spread * (1 + look.gapRatio) + 1);
  return { ...look, radius: width / 2, gap: width * look.gapRatio };
}

/** From one light's middle to the next. Cylinders push the lights apart, so the gap stays free between them. */
export function renderRobotLightsLook_pitch(look: RenderRobotLightsLookSized): number {
  return 2 * (look.radius + (look.enhance === 2 ? look.offset : 0)) + look.gap;
}
