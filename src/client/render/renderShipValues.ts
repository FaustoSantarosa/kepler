// @file A generated ship as a flat list of parameters (keys as the parametric lab's sliders): their ranges, which ones matter for a ship, and the plan numbers and look they give.
//
// Every possible parameter is listed, also those of links or wings a ship does not have, so the list never depends on
// the values and a variation (renderVariation) can turn a part on and find its numbers already rolled in the reference.
// Choices whose number of options follows from other values (maneuvering layout, fin set) are kept as shares 0 â‰¤ s < 1.
import { renderMaterialGroups_MAX } from './renderMaterialGroups';
import type { RenderShipConfig, RenderShipLook } from './renderShip';
import type { RenderShipFinsWingNumbers } from './renderShipFins';
import { renderShipFins_MAX_WINGS } from './renderShipFins';
import type { RenderShipManeuverNumbers } from './renderShipManeuver';
import type { RenderShipPlanColumn, RenderShipPlanNumbers } from './renderShipPlan';
import { renderShipPlan_maneuverCount, renderShipPlan_maneuverHalved, renderShipPlan_make, renderShipPlan_mirroredSets, renderShipPlan_ringSets } from './renderShipPlan';
import type { RenderShipReactorNumbers } from './renderShipReactor';
import { renderShipReactorOutline_SHAPES, renderShipReactorOutline_uses } from './renderShipReactorOutline';
import type { RenderShipTanksLights, RenderShipTanksNumbers, RenderShipTanksTankNumbers } from './renderShipTanks';
import { renderShipTanks_ENDS, renderShipTanks_MAX } from './renderShipTanks';
import type { RenderShipTipNumbers } from './renderShipTip';
import type { RenderVariationParam, RenderVariationValues } from './renderVariation';

const COLUMN_KEYS: (keyof RenderShipPlanColumn)[] = ['radius', 'height', 'segments', 'chamferTop', 'chamferBottom'];
const WING_KEYS: (keyof RenderShipFinsWingNumbers)[] = ['height', 'thickness', 'baseRatio', 'width', 'tipAt', 'truncation', 'cutAngle'];
const DEVICE_KEYS: (keyof RenderShipManeuverNumbers)[] = ['radius', 'height', 'segments', 'baseToTip'];
const TANK_KEYS: (keyof RenderShipTanksTankNumbers)[] = ['radius', 'length', 'place', 'sides', 'ends', 'endLength', 'sink', 'lights'];
const PAIRS = Math.floor(renderShipFins_MAX_WINGS / 2);
const SHARE = [0, 0.999999];

/** Every parameter of a ship, in a fixed order (the reference rolls them in this order). */
export function renderShipValues_params(c: RenderShipConfig): RenderVariationParam[] {
  const params: RenderVariationParam[] = [];
  const renderShipValues_add = (key: string, r: number[], integer: boolean) => params.push({ key, min: r[0], max: r[1], integer });
  const renderShipValues_bool = (key: string) => params.push({ key, min: 0, max: 1, integer: true, bool: true });
  const t = c.thrusters;
  renderShipValues_add('cone.segments', t.coneSegments, true);
  renderShipValues_add('cone.topRadius', t.coneTopRadius, false);
  renderShipValues_add('cone.baseToTop', t.coneBaseToTop, false);
  renderShipValues_add('cone.height', t.coneHeight, false);
  renderShipValues_add('cone.gap', t.coneGap, false);
  renderShipValues_add('plate.height', t.plateHeight, false);
  renderShipValues_add('plate.diameter', t.plateDiameter, false);
  renderShipValues_add('plate.segments', t.plateSegments, true);
  renderShipValues_add('links', c.column.links, true);
  for (const key of COLUMN_KEYS) renderShipValues_add(`base.${key}`, c.column[key], key === 'segments');
  for (const key of COLUMN_KEYS) renderShipValues_add(`variance.${key}`, c.variance[key], true);
  renderShipValues_add('maneuver.systems', c.maneuver.systems, true);
  renderShipValues_add('maneuver.layout', SHARE, false);
  renderShipValues_bool('maneuver.onEdges');
  renderShipValues_bool('maneuver.shift');
  for (const part of ['base', 'nozzle'] as const) {
    for (const key of DEVICE_KEYS) renderShipValues_add(`maneuver.${part}.${key}`, c.maneuver[part][key], key === 'segments');
  }
  renderShipValues_bool('tip.dome');
  renderShipValues_add('tip.segments', c.tip.segments, true);
  renderShipValues_add('tip.height', c.tip.height, false);
  renderShipValues_add('tip.diameter', c.tip.diameter, false);
  renderShipValues_bool('tip.truncated');
  renderShipValues_add('tip.truncation', c.tip.truncation, true);
  renderShipValues_add('paintSeed', [1, 9999], true);
  for (const id of Object.keys(c.materials).slice(0, renderMaterialGroups_MAX)) {
    const m = c.materials[id as keyof RenderShipConfig['materials']];
    for (const key of ['hue', 'sat', 'light'] as const) renderShipValues_add(`material${id}.${key}`, m[key], true);
  }
  for (let i = 1; i <= c.column.links[1]; i++) {
    const at = `link${i}`;
    for (const key of COLUMN_KEYS) renderShipValues_add(`${at}.${key}`, [-100, 100], true);
    renderShipValues_add(`${at}.finRoll`, [0, 99], true);
    renderShipValues_add(`${at}.finSet`, SHARE, false);
    renderShipValues_bool(`${at}.finsOnEdges`);
    renderShipValues_add(`${at}.wings`, c.fins.wings, true);
    for (const wing of ['center', ...Array.from({ length: PAIRS }, (_, k) => `pair${k + 1}`)]) {
      for (const key of WING_KEYS) renderShipValues_add(`${at}.${wing}.${key}`, c.fins.wing[key], false);
    }
  }
  // Last: the dice of the others stay as they were.
  const l = c.lights;
  renderShipValues_add('lights.pairs', l.pairs, true);
  renderShipValues_add('lights.kind', [0, 2], true);
  renderShipValues_add('lights.angle', [0, 179], true);
  renderShipValues_add('lights.bend', l.bend, true);
  renderShipValues_add('lights.size', l.size, false);
  renderShipValues_add('lights.gapRatio', l.gapRatio, false);
  const r = c.reactor;
  renderShipValues_add('reactor.shape', [0, renderShipReactorOutline_SHAPES.length - 1], true);
  renderShipValues_add('reactor.sides', r.sides, true);
  renderShipValues_add('reactor.turn', [0, 3], true);
  renderShipValues_add('reactor.ratio', r.ratio, false);
  renderShipValues_add('reactor.size', r.size, false);
  renderShipValues_add('reactor.border', r.border, false);
  renderShipValues_add('reactor.height', r.height, false);
  renderShipValues_add('reactor.rise', r.rise, false);
  renderShipValues_add('reactor.depth', r.depth, false);
  renderShipValues_add('reactor.round', r.round, false);
  renderShipValues_add('reactor.leaning', [0, 3], true);
  renderShipValues_add('reactor.lean', r.lean, false);
  renderShipValues_add('reactor.cut', [0, 3], true);
  renderShipValues_add('reactor.hole', r.hole, false);
  renderShipValues_add('reactor.bars', r.bars, true);
  renderShipValues_add('reactor.gap', r.gap, false);
  renderShipValues_add('lights.sides', l.sides, true);
  const k = c.tanks;
  for (const key of ['sides', 'size', 'gapRatio'] as const) renderShipValues_add(`tankLights.${key}`, k.lights[key], key === 'sides');
  for (let i = 1; i <= c.column.links[1]; i++) {
    const at = `link${i}`;
    renderShipValues_add(`${at}.tankRoll`, [0, 99], true);
    renderShipValues_add(`${at}.tankSet`, SHARE, false);
    renderShipValues_bool(`${at}.tanksOnEdges`);
    renderShipValues_bool(`${at}.tanksAcross`);
    renderShipValues_add(`${at}.tanks`, k.count, true);
    renderShipValues_add(`${at}.tanksOffset`, [-100, 100], true);
    renderShipValues_add(`${at}.tanksSpread`, k.spread, true);
    for (let t = 1; t <= renderShipTanks_MAX; t++) {
      for (const key of TANK_KEYS) renderShipValues_add(`${at}.tank${t}.${key}`, renderShipValues_tankRange(c, key), key !== 'endLength');
    }
  }
  return params;
}

/** The keys that change this ship when they change: parts it does not have, and choices with one option, are left out. */
export function renderShipValues_used(c: RenderShipConfig, v: RenderVariationValues): Set<string> {
  const numbers = renderShipValues_numbers(c, v);
  const plan = renderShipPlan_make(numbers);
  const used = new Set(renderShipValues_params(c).filter((p) => !p.key.startsWith('link') || p.key === 'links').map((p) => p.key));
  const links = numbers.links.length;
  if (renderShipPlan_mirroredSets(links, renderShipPlan_maneuverCount(links, numbers.maneuverSystems)).length < 2) used.delete('maneuver.layout');
  if (!renderShipPlan_maneuverHalved(plan.links[plan.maneuverLinks[0]].segments)) used.delete('maneuver.shift');
  if (v['lights.kind'] !== 1) used.delete('lights.bend');
  const uses = renderShipReactorOutline_uses(renderShipValues_reactor(v));
  for (const [key, matters] of Object.entries(uses)) if (!matters) used.delete(`reactor.${key}`);
  if (!uses.bars) used.delete('reactor.gap');
  if (v['tip.truncated'] !== 1) used.delete('tip.truncation');
  plan.links.forEach((link, i) => {
    const at = `link${i + 1}`;
    for (const key of COLUMN_KEYS) used.add(`${at}.${key}`);
    used.add(`${at}.finRoll`);
    used.add(`${at}.tankRoll`);
    if (link.tanks) {
      for (const key of ['tankSet', 'tanksOnEdges', 'tanksAcross', 'tanks', 'tanksOffset']) used.add(`${at}.${key}`);
      if (link.tanks.tanks.length > 1) used.add(`${at}.tanksSpread`);
      link.tanks.tanks.forEach((tank, t) => TANK_KEYS.forEach((key) => (key !== 'endLength' || tank.ends !== 'flat') && used.add(`${at}.tank${t + 1}.${key}`)));
    }
    if (!link.fins) return;
    if (renderShipPlan_ringSets(link.segments).length > 1) used.add(`${at}.finSet`);
    if (!link.maneuver) used.add(`${at}.finsOnEdges`);
    used.add(`${at}.wings`);
    let pair = 0;
    for (const wing of link.fins.wings) for (const key of WING_KEYS) used.add(`${at}.${wing.x > 0 ? `pair${++pair}` : 'center'}.${key}`);
  });
  return used;
}

/** The plan's numbers from a ship's values. */
export function renderShipValues_numbers(c: RenderShipConfig, v: RenderVariationValues): RenderShipPlanNumbers {
  const renderShipValues_column = (prefix: string) => Object.fromEntries(COLUMN_KEYS.map((key) => [key, v[`${prefix}.${key}`]])) as unknown as RenderShipPlanColumn;
  const renderShipValues_wing = (prefix: string) => Object.fromEntries(WING_KEYS.map((key) => [key, v[`${prefix}.${key}`]])) as unknown as RenderShipFinsWingNumbers;
  const renderShipValues_device = (part: 'base' | 'nozzle') => Object.fromEntries(DEVICE_KEYS.map((key) => [key, v[`maneuver.${part}.${key}`]])) as unknown as RenderShipManeuverNumbers;
  const renderShipValues_share = (share: number, count: number) => Math.min(count - 1, Math.floor(share * count));
  const links = Math.max(1, v.links);
  const systems = v['maneuver.systems'];
  const numbers: RenderShipPlanNumbers = {
    maxComponents: c.maxComponents, tankChance: c.tanks.chance, tankLights: renderShipValues_tankLights(v), totalLights: c.tanks.totalLights,
    coneTopRadius: v['cone.topRadius'], coneBaseToTop: v['cone.baseToTop'], coneHeight: v['cone.height'], coneGap: v['cone.gap'],
    plateHeight: v['plate.height'], plateDiameter: v['plate.diameter'], plateSegments: v['plate.segments'],
    base: renderShipValues_column('base'), variance: renderShipValues_column('variance'),
    links: Array.from({ length: links }, (_, i) => {
      const at = `link${i + 1}`;
      return {
        offsets: renderShipValues_column(at), hasFins: v[`${at}.finRoll`] < c.fins.chance, finSet: 0, finsOnEdges: v[`${at}.finsOnEdges`] === 1,
        fin: { wings: v[`${at}.wings`], center: renderShipValues_wing(`${at}.center`), pairs: Array.from({ length: PAIRS }, (_p, k) => renderShipValues_wing(`${at}.pair${k + 1}`)) },
        tanks: renderShipValues_tanks(c, v, at),
      };
    }),
    maneuverSystems: systems,
    maneuverLayout: renderShipValues_share(v['maneuver.layout'], renderShipPlan_mirroredSets(links, renderShipPlan_maneuverCount(links, systems)).length),
    maneuverOnEdges: v['maneuver.onEdges'] === 1, maneuverShift: v['maneuver.shift'],
    maneuverBase: renderShipValues_device('base'), maneuverNozzle: renderShipValues_device('nozzle'),
    tipSegments: v['tip.segments'], tipHeight: v['tip.height'], tipDiameter: v['tip.diameter'],
    tipTruncation: v['tip.truncated'] === 1 ? v['tip.truncation'] : 0,
  };
  // The links' segments (which fin sets there are) follow from the numbers above.
  renderShipPlan_make(numbers).links.forEach((link, i) => {
    numbers.links[i].finSet = renderShipValues_share(v[`link${i + 1}.finSet`], renderShipPlan_ringSets(link.segments).length);
  });
  return numbers;
}

/** The lights on the tip from a ship's values (the lab's sliders have the same keys). */
export function renderShipValues_lights(v: RenderVariationValues): RenderShipTipNumbers {
  return { count: 2 * v['lights.pairs'], kind: v['lights.kind'], angle: v['lights.angle'], bend: v['lights.bend'], size: v['lights.size'], gapRatio: v['lights.gapRatio'], sides: v['lights.sides'] };
}

/** The oxygen tanks' lights from a ship's values (the lab's sliders have the same keys). */
export function renderShipValues_tankLights(v: RenderVariationValues): RenderShipTanksLights {
  return { sides: v['tankLights.sides'] ?? 6, size: v['tankLights.size'] ?? 1, gapRatio: v['tankLights.gapRatio'] ?? 0.25 };
}

/** The range of one tank's number; its place and kind of ends are free. */
export function renderShipValues_tankRange(c: RenderShipConfig, key: keyof RenderShipTanksTankNumbers): number[] {
  if (key === 'place') return [-100, 100];
  return key === 'ends' ? [0, renderShipTanks_ENDS.length - 1] : c.tanks.tank[key];
}

/** The oxygen tanks of the link `at` (the lab's sliders have the same keys; those not rolled yet start their range). */
export function renderShipValues_tanks(c: RenderShipConfig, v: RenderVariationValues, at: string): RenderShipTanksNumbers {
  return {
    roll: v[`${at}.tankRoll`] ?? 99, set: v[`${at}.tankSet`] ?? 0, onEdges: v[`${at}.tanksOnEdges`] === 1, across: v[`${at}.tanksAcross`] === 1,
    count: v[`${at}.tanks`] ?? c.tanks.count[0], offset: v[`${at}.tanksOffset`] ?? 0, spread: v[`${at}.tanksSpread`] ?? 0, least: c.tanks.least,
    tanks: Array.from({ length: renderShipTanks_MAX }, (_, t) => Object.fromEntries(TANK_KEYS.map((key) => [key, v[`${at}.tank${t + 1}.${key}`] ?? renderShipValues_tankRange(c, key)[0]])) as unknown as RenderShipTanksTankNumbers),
  };
}

/** The reactor's light from a ship's values (the lab's sliders have the same keys). */
export function renderShipValues_reactor(v: RenderVariationValues): RenderShipReactorNumbers {
  return {
    shape: v['reactor.shape'], sides: v['reactor.sides'], turn: v['reactor.turn'], ratio: v['reactor.ratio'],
    size: v['reactor.size'], border: v['reactor.border'], height: v['reactor.height'], rise: v['reactor.rise'],
    depth: v['reactor.depth'], round: v['reactor.round'], leaning: v['reactor.leaning'], lean: v['reactor.lean'],
    cut: v['reactor.cut'], hole: v['reactor.hole'], bars: v['reactor.bars'], gap: v['reactor.gap'],
  };
}

/** What the plan does not say: paint, cone segments, tip kind, colors. */
export function renderShipValues_look(c: RenderShipConfig, v: RenderVariationValues): RenderShipLook {
  return {
    paintSeed: v.paintSeed, coneSegments: v['cone.segments'], tipIsDome: v['tip.dome'] === 1, lights: renderShipValues_lights(v), reactor: renderShipValues_reactor(v), tankLights: renderShipValues_tankLights(v),
    colors: Object.keys(c.materials).slice(0, renderMaterialGroups_MAX).map((id) => ({ hue: v[`material${id}.hue`], sat: v[`material${id}.sat`], light: v[`material${id}.light`] })),
  };
}
