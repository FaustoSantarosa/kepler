// @file A body's atmosphere sphere: a see-through shell round a planet or moon holding all its clouds, glowing at the
// rim, lit by the sun (its color on the day side, darker and a little thinner on the night side): almost opaque from
// far away, still mostly opaque where the body's gravity starts to pull, half see-through only right over the air. From
// within the air its far side is drawn instead, at the close-by opacity, so it never vanishes on the way down. Slow
// swirls over it (renderBodiesAirShader; none in low quality) are thinner and thicker than that. Under it a second, inner
// layer: the same sphere again, lower, a little off the outer one's numbers (by the body's seed), with a color per air (none in low quality). Used by
// renderBodies (far bodies) and renderWorld (the planet left behind or landed on: fades out over a landing, in over a take-off).
import * as THREE from 'three';
import type { RenderCloudsLook } from './renderClouds';
import type { RenderBodiesAirShaderLook } from './renderBodiesAirShader';
import { renderBodiesAirShader_material, renderBodiesAirShader_drift } from './renderBodiesAirShader';
import { renderBodiesAirColor_of } from './renderBodiesAirColor';
import { renderQuality_on } from './renderQuality';
import { renderWeather_top } from './renderWeather';
import config from './renderBodiesAir.config.json';

/** A body's atmosphere: its height over the surface (world units), its material, its swirls. */
export interface RenderBodiesAir extends RenderBodiesAirShaderLook {
  height: number;
  /** Its material (oxygen, nitrogen, methane, co2, helium): picks both layers' color ranges. */
  kind: string;
  /** How far from the body's center its gravity starts to pull a ship (world units). */
  reach: number;
}

let planetAir: THREE.Mesh | null = null;
/** How much the planet's own sphere shows: 1 in space … 0 on the ground, along the landing and take-off moves. */
let planetShow = 1;
/** The drawn game tick: the swirls' clock. */
let drawnTick = 0;
/** The light in the drawn frame, shared by every atmosphere sphere: direction to it and its color. */
const sunUniform = { value: new THREE.Vector3(0, 1, 0) };
const sunColorUniform = { value: new THREE.Color(0xffffff) };

/**
 * An atmosphere's opacity (planet lab, "Atmosphere" box), across its face and added at its rim (sharper with a
 * higher `rimPower`), by the eye's distance from its center: `near` at `nearRadii` sphere radii or closer (and from
 * within), `far` at `farRadii` or farther. Where the body's gravity starts to pull it has gone only `pullShare` of the
 * way from far to near (the same for every body, whatever its size); smooth in between; all times `opacity`. From close
 * by its night side keeps `nightAlpha` of that (from far all of it); it is dimmed to `night` of the sun's color; its day side takes the sun's color. Read at every draw.
 *
 * `swirls`: how much thinner and thicker than that they make the air across the face (`contrast`, by the same distance:
 * from far the body stays a ball, and where gravity starts even the thinnest swirl is less see-through than the air is
 * from close by); how much darker and brighter (`shade`); how fine they are (`scale`), from the thinnest to the tallest
 * air (`heights`, world units); how fast they drift (`speed`).
 *
 * `steps`: not realistic: the swirls, the glow at the rim and the day's edge each in this many flat bands, the same in
 * every game (0 or 1 = smooth), as the liquids' own steps.
 *
 * `colors`: per air, the range of the `outer` layer's color (also the sky's, seen from the ground: renderSky_color) and
 * of the `inner`'s: two colors each, a body's drawn between them by its seed (renderBodiesAirColor).
 *
 * `inner`: the inner layer. `offset`: how far it lies under the outer one, as a share of the atmosphere's height (0 =
 * on it, 1 = on the ground). All its other numbers are the outer's, each off by a random share drawn per body from its
 * [least, most] range in `variance` (-0.2 = 20 % less, 0.2 = 20 % more; [0, 0] = the same). Two layers together are less see-through than one.
 */
export type RenderBodiesAirConfig = typeof config;
export const renderBodiesAir_CONFIG: RenderBodiesAirConfig = config;

/** What the inner layer varies from the outer one. The order picks each one's own random draw: add at the end. */
const VARIED = ['opacity', 'contrast', 'shade', 'scale', 'morph', 'speed'] as const;
const CENTER = new THREE.Vector3();
const SCALE = new THREE.Vector3();
const EYE = new THREE.Vector3();

/** How close the eye is to an atmosphere sphere of this radius and gravity reach (unscaled): 0 far … `pullShare` at the reach … 1 near (or within it). */
function renderBodiesAir_near(mesh: THREE.Object3D, radius: number, reach: number, camera: THREE.Camera): { near: number; inside: boolean } {
  mesh.getWorldPosition(CENTER);
  const r = radius * mesh.getWorldScale(SCALE).x;
  const radii = CENTER.distanceTo(EYE.setFromMatrixPosition(camera.matrixWorld)) / Math.max(1e-6, r);
  if (radii <= 1) return { near: 1, inside: true };
  const pull = Math.max(reach / radius, config.nearRadii);
  const near = radii > pull
    ? config.pullShare * (1 - THREE.MathUtils.smoothstep(radii, pull, Math.max(pull + 1e-6, config.farRadii)))
    : THREE.MathUtils.lerp(1, config.pullShare, THREE.MathUtils.smoothstep(radii, config.nearRadii, pull + 1e-6));
  return { near, inside: false };
}

/** How high a body's atmosphere sphere stands over its surface: its air's height, raised so every cloud puff stays
 * inside it (the clouds stay where they are). */
export function renderBodiesAir_height(air: RenderBodiesAir, clouds: RenderCloudsLook | null): number {
  return Math.max(air.height, clouds ? renderWeather_top(clouds) : 0);
}

/** A body's atmosphere (ground radius, how high it stands over it): the outer sphere, the inner layer its child;
 * `planet`: the entered planet's (fades with the landing). */
export function renderBodiesAir_sphere(ground: number, height: number, air: RenderBodiesAir, planet = false): THREE.Mesh {
  // Made first: of two see-through things at the same place and order, three.js draws the older one first.
  const inner = renderBodiesAir_layer(ground + height * (1 - THREE.MathUtils.clamp(config.inner.offset, 0, 1)), air, planet, true);
  const outer = renderBodiesAir_layer(ground + height, air, planet, false);
  inner.visible = renderQuality_on('innerAir');
  outer.add(inner);
  return outer;
}

/** One layer. Its distance is known only when drawn: set right before (every camera, also the labs'), with the config's
 * numbers of now (a lab edits them live). From within, its far side (the near side is behind the eye). */
function renderBodiesAir_layer(radius: number, air: RenderBodiesAir, planet: boolean, isInner: boolean): THREE.Mesh {
  const seed = air.seed + (isInner ? 500 : 0); // its own swirls
  const material = renderBodiesAirShader_material({ ...air, seed }, { uSunDir: sunUniform, uSunColor: sunColorUniform });
  material.userData.bothSides = true; // turned below: another program (renderWarm)
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 5), material);
  mesh.renderOrder = 3; // after the sea
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const { near, inside } = renderBodiesAir_near(mesh, radius, air.reach, camera);
    material.side = inside ? THREE.BackSide : THREE.FrontSide;
    if (!isInner) {
      for (const child of mesh.children) child.visible = renderQuality_on('innerAir'); // from the next frame
      mesh.renderOrder = inside ? 2.9 : 3; // from within, the outer layer's far side lies behind the inner one
    }
    renderBodiesAir_look(material.uniforms, air, near, planet ? planetShow : 1, isInner);
    material.uniformsNeedUpdate = true;
  };
  return mesh;
}

/** What a layer's number is multiplied by: 1 for the outer one; for the inner one drawn from its `variance` range by the
 * body's seed (the same on every crew member's screen). */
function renderBodiesAir_vary(key: (typeof VARIED)[number], seed: number, isInner: boolean): number {
  if (!isInner) return 1;
  const [least, most] = config.inner.variance[key];
  const wave = Math.sin((seed % 10007) * 12.9898 + (VARIED.indexOf(key) + 1) * 78.233) * 43758.5453;
  return Math.max(0, 1 + THREE.MathUtils.lerp(least, most, wave - Math.floor(wave)));
}

/** Sets a layer's numbers for this draw. */
function renderBodiesAir_look(u: Record<string, THREE.IUniform>, air: RenderBodiesAir, near: number, shown: number, isInner: boolean): void {
  const S = config.swirls;
  const vary = (key: (typeof VARIED)[number]): number => renderBodiesAir_vary(key, air.seed, isInner);
  const show = config.opacity * shown * vary('opacity');
  u.uFace.value = Math.min(1, show * THREE.MathUtils.lerp(config.far.face, config.near.face, near));
  u.uEdge.value = show * THREE.MathUtils.lerp(config.far.rim, config.near.rim, near);
  u.uRimPower.value = config.rimPower;
  u.uSteps.value = config.steps;
  u.uNight.value = config.night;
  u.uNightAlpha.value = THREE.MathUtils.lerp(1, config.nightAlpha, near);
  const swirls = renderQuality_on('airSwirls') ? 1 : 0;
  u.uContrast.value = swirls * Math.min(1, vary('contrast') * THREE.MathUtils.lerp(S.contrast.far, S.contrast.near, near));
  u.uShade.value = swirls * Math.min(1, vary('shade') * S.shade);
  u.uScale.value = vary('scale') * THREE.MathUtils.lerp(S.scale[0], S.scale[1], THREE.MathUtils.clamp((air.height - S.heights[0]) / Math.max(1e-6, S.heights[1] - S.heights[0]), 0, 1));
  u.uMorph.value = THREE.MathUtils.clamp(air.morph * vary('morph'), 0, 1);
  u.uTime.value = renderBodiesAirShader_drift(drawnTick, S.speed * vary('speed'));
  (u.uColor.value as THREE.Color).set(renderBodiesAirColor_of(air.kind, isInner ? 'inner' : 'outer', air.seed));
}

/** Each frame: the light's direction and color in the drawn frame (every atmosphere sphere), and how much the entered
 * planet's sphere shows (`space`: 0 on the ground … 1 in space, along the landing and take-off moves); `tick`: the
 * drawn game tick (the swirls' clock). */
export function renderBodiesAir_light(sunDir: THREE.Vector3, sunColor: THREE.Color, space: number, tick: number): void {
  drawnTick = tick;
  sunUniform.value.copy(sunDir).normalize();
  sunColorUniform.value.copy(sunColor);
  planetShow = THREE.MathUtils.clamp(space, 0, 1);
  if (planetAir) planetAir.visible = planetShow > 0;
}

/** The entered planet's atmosphere sphere, under its surface group, holding its clouds (shown in space and over the
 * landing and take-off moves); null = no air. */
export function renderBodiesAir_setPlanet(parent: THREE.Object3D, radius: number, air: RenderBodiesAir | null, clouds: RenderCloudsLook | null): void {
  if (planetAir) {
    planetAir.parent?.remove(planetAir);
    planetAir.traverse((layer) => {
      (layer as THREE.Mesh).geometry.dispose();
      ((layer as THREE.Mesh).material as THREE.Material).dispose();
    });
  }
  planetAir = air ? renderBodiesAir_sphere(radius, renderBodiesAir_height(air, clouds), air, true) : null;
  if (planetAir) parent.add(planetAir);
}
