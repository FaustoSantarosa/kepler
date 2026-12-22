// @file Robots, a placeholder parametric model (decision 0025): the fixed `robot` model (renderModels.config.json) stretched, recolored and maybe with an antenna; the crew's from the story's seed, other missions' as variations, alien species' of their own design.
//
// Few parameters on purpose, until the real robot is designed (dev/TASKS.md). Ranges in renderRobot.config.json.
// Drawing only: the game's rules still see a robot on one cell.
import * as THREE from 'three';
import robotConfig from './renderRobot.config.json';
import { renderModel_build, renderModel_material } from './renderModel';
import type { RenderVariationAsk, RenderVariationOwn, RenderVariationParam, RenderVariationValues } from './renderVariation';
import { renderVariation_family } from './renderVariation';

const ANTENNA_COLOR = 0x6a6f76;
const TIP = { color: 0xff6a4a, glow: 0x802010 };

/** Every parameter of a robot, in a fixed order. */
export function renderRobot_params(c = robotConfig): RenderVariationParam[] {
  const params: RenderVariationParam[] = [];
  const renderRobot_add = (key: string, r: number[], integer: boolean) => params.push({ key, min: r[0], max: r[1], integer });
  renderRobot_add('size.height', c.size.height, true);
  renderRobot_add('size.width', c.size.width, true);
  renderRobot_add('color.hue', c.color.hue, true);
  renderRobot_add('color.sat', c.color.sat, true);
  renderRobot_add('color.light', c.color.light, true);
  params.push({ key: 'antenna', min: 0, max: 1, integer: true, bool: true });
  renderRobot_add('antenna.height', c.antenna.height, false);
  return params;
}

const PARAMS = renderRobot_params();

/** The keys that change this robot: the antenna's height only when it has one. */
export function renderRobot_used(v: RenderVariationValues, params: readonly RenderVariationParam[] = PARAMS): Set<string> {
  const used = new Set(params.map((p) => p.key));
  if (v.antenna !== 1) used.delete('antenna.height');
  return used;
}

let family = renderVariation_family(PARAMS, (v) => renderRobot_used(v), 1, []);

/** The crew robot's seed (story `crewRobotSeed`), other missions' variations (timeline order) and alien designs. */
export function renderRobot_set(crewSeed: number, asks: readonly RenderVariationAsk[], own: readonly RenderVariationOwn[] = []): void {
  family = renderVariation_family(PARAMS, (v) => renderRobot_used(v), crewSeed, asks, own);
}

/** The values of a robot: group 0 is the crew's; another group a mission's variation or an alien design. */
export function renderRobot_values(group = 0): RenderVariationValues {
  return family.get(group) ?? family.get(0)!;
}

/** A new robot (+y up, standing on y = 0, facing +z): the crew's, or another group's. */
export function renderRobot_build(group = 0): THREE.Object3D {
  const robot = renderRobot_fromValues(renderRobot_values(group));
  robot.name = group === 0 ? 'crew robot' : 'other robot';
  return robot;
}

/** A robot from its values (keys of renderRobot_params). */
export function renderRobot_fromValues(v: RenderVariationValues): THREE.Object3D {
  const model = renderModel_build('robot') ?? new THREE.Group();
  const recolored = new Map<THREE.Material, THREE.Material>();
  const renderRobot_recolor = (material: THREE.Material): THREE.Material => {
    if (!(material instanceof THREE.MeshStandardMaterial) || material.emissive.getHex() !== 0) return material; // lights keep their color
    let out = recolored.get(material);
    if (!out) {
      const hsl = material.color.getHSL({ h: 0, s: 0, l: 0 });
      const color = new THREE.Color().setHSL((hsl.h + v['color.hue'] / 360 + 1) % 1, THREE.MathUtils.clamp(hsl.s + v['color.sat'] / 100, 0, 1), THREE.MathUtils.clamp(hsl.l + v['color.light'] / 100, 0.05, 0.95));
      out = renderModel_material(color.getHex(), { opacity: material.opacity });
      recolored.set(material, out);
    }
    return out;
  };
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map(renderRobot_recolor) : renderRobot_recolor(o.material);
  });
  const top = new THREE.Box3().setFromObject(model).max.y;
  if (v.antenna === 1) {
    const height = v['antenna.height'];
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, height, 5), renderModel_material(ANTENNA_COLOR));
    rod.name = 'antenna';
    rod.position.y = top + height / 2 - 0.02;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), renderModel_material(TIP.color, { emissive: TIP.glow }));
    tip.name = 'antenna tip';
    tip.position.y = top + height;
    model.add(rod, tip);
  }
  const holder = new THREE.Group(); // scaled inside, so the things' code may set the outer object's scale (dying)
  holder.name = 'robot';
  model.scale.set(v['size.width'] / 100, v['size.height'] / 100, v['size.width'] / 100);
  holder.add(model);
  return holder;
}
