// @file Liquid surfaces (seas: seaWater, seaMethane…; molten cores: coreNickel…): one tunable shader material, its presets from renderLiquid.config.json, a surface mesh over any ground.
//
// Drawing only. A liquid is a flat sheet at its level whose vertices know the depth of the liquid under them
// (`aDepth`); the shader (renderLiquidShader) does the rest. Every preset is the same shader with other numbers,
// tuned in the materials lab (dev/lab/materials.html). In the game a planet's sea is one (renderLiquid_seaGeometry,
// renderLiquid_seaMaterial), its level following the tide (renderLiquid_setTide).
import * as THREE from 'three';
import config from './renderLiquid.config.json';
import { renderHalo_uniforms } from './renderHalo';
import { renderLiquidPlain_uniforms } from './renderLiquidPlain';
import { renderLiquidShader_FRAGMENT, renderLiquidShader_VERTEX } from './renderLiquidShader';
import { renderSkyDome_uniforms } from './renderSkyDome';

/** One liquid's look. Colors are '#rrggbb'; lengths in world units; angles in degrees. */
export interface RenderLiquidLook {
  /** Color where the liquid is thin, and where it is deep. */
  shallowColor: string;
  deepColor: string;
  /** Depth over which the color turns from shallow to deep (~63%) and the opacity rises. */
  absorption: number;
  /** Opacity at the shore and in the deep (0 clear … 1 solid). */
  opacityShallow: number;
  opacityDeep: number;
  /** Cartoon depth: color and opacity in this many flat bands from shallow to deep (0 or 1 = smooth gradient). */
  depthSteps: number;
  /** 1 = the bands follow the depth only; 0 = also the look's slant (deeper-looking at grazing angles). */
  depthFlat: number;
  /** Waves: height of the biggest, its length, speed (1 = as on Earth for that length), sharpness 0…1, heading. */
  waveHeight: number;
  waveLength: number;
  /** Size of the whole wave field: multiplies height and length together (1 = as set). */
  waveScale: number;
  /** Cartoon wave caps: the top share of each crest (0 = none … 1 = whole wave) drawn flat and lighter, and how
   * much lighter (0 = shallow color … 1 = white). */
  waveCaps: number;
  waveCapLight: number;
  waveSpeed: number;
  waveSteepness: number;
  waveDirection: number;
  /** Waves fade out where the liquid is shallower than this (0 = never). */
  shoreCalm: number;
  /** Small ripples on top: size (bigger = finer), how much they bend the light, how fast they slide. */
  rippleScale: number;
  rippleStrength: number;
  rippleSpeed: number;
  /** Cartoon ripples: the sun's light on them in this many flat bands (0 or 1 = smooth). */
  rippleSteps: number;
  /** Ripples' fine detail: 0 = one smooth octave (round, defined shapes) … 1 = full noise (fine, ragged). */
  rippleDetail: number;
  /** The whole surface flows (ripples, foam, crust ride it): units per second, heading. */
  flowSpeed: number;
  flowDirection: number;
  /** Sky reflection 0…1, how fast it grows at grazing angles (Fresnel power), sun glint strength and tightness. */
  reflection: number;
  fresnelPower: number;
  /** Cartoon reflection: its amount and the sky's heights in it in this many flat bands, crisp glint (0 or 1 = smooth). */
  reflectionSteps: number;
  specular: number;
  shininess: number;
  /** Foam, cartoon style (flat colors, crisp edges, drawn over everything). Primary foam: the solid band along the
   * shore: color, its width (depth it reaches), glow (own light, 0 none). */
  primaryFoamColor: string;
  primaryFoamWidth: number;
  primaryFoamGlow: number;
  /** Secondary foam: the thin line washing in: color, line width, how much farther out it starts (travel; it always
   * lands stitched to the primary band's edge), glow. Glowing foam has a halo, as lights do: its size and look are renderHalo's (renderHalo.config.json). */
  secondaryFoamColor: string;
  secondaryFoamWidth: number;
  secondaryFoamGap: number;
  secondaryFoamGlow: number;
  /** Size of the foam edges' wobble (bigger = finer); primary-foam blobs on wave crests. */
  foamScale: number;
  foamCrest: number;
  /** Own glow (lava): color and strength (seen at night too). */
  emissiveColor: string;
  emissive: number;
  /** Cooled crust plates 0 none … 1 all; their color, plate size (smaller = bigger plates), glow flicker. */
  crust: number;
  crustColor: string;
  crustScale: number;
  pulse: number;
}

/** The presets by name, tuned in the materials lab: sea<Liquid> (seaWater, seaMethane, seaAmmonia) and core<Core> (coreHydrogen, coreNickel, coreSilicate: lava). */
export const renderLiquid_PRESETS = config as Record<string, RenderLiquidLook>;

/** Seconds since start, shared by every liquid (advanced by renderLiquid_tick). */
const time = { value: 0 };
/** The tide, shared by every liquid: up to 4 pullers (direction in the planet frame, bulge height in world units). */
const tide = { uTideDirs: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 1, 0)) }, uTideHeights: { value: [0, 0, 0, 0] } };

/** A material for a liquid (transparent; meshes need `aDepth`, see renderLiquid_geometry). */
export function renderLiquid_material(look: RenderLiquidLook): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    vertexShader: renderLiquidShader_VERTEX,
    fragmentShader: renderLiquidShader_FRAGMENT,
    // The sky's and halo's uniforms are shared objects: one renderSkyDome_update or renderHalo_setLook reaches every liquid.
    // uTideResponse is each liquid's own: how strongly it answers the shared tide (1 = fully; lava little).
    uniforms: { ...renderSkyDome_uniforms, ...renderHalo_uniforms, ...renderLiquidPlain_uniforms, ...tide, uTideResponse: { value: 1 }, uTime: time },
    transparent: true,
  });
  renderLiquid_setLook(material, look);
  return material;
}

/** Changes a liquid material's look in place (the lab's sliders). */
export function renderLiquid_setLook(material: THREE.ShaderMaterial, look: RenderLiquidLook): void {
  const u = material.uniforms;
  const renderLiquid_color = (key: string, hex: string) => {
    if (!u[key]) u[key] = { value: new THREE.Color() };
    (u[key].value as THREE.Color).set(hex);
  };
  const renderLiquid_num = (key: string, value: number) => {
    if (u[key]) u[key].value = value;
    else u[key] = { value };
  };
  const rad = THREE.MathUtils.degToRad;
  renderLiquid_color('uShallowColor', look.shallowColor);
  renderLiquid_color('uDeepColor', look.deepColor);
  renderLiquid_color('uPrimaryFoamColor', look.primaryFoamColor);
  renderLiquid_color('uSecondaryFoamColor', look.secondaryFoamColor);
  renderLiquid_color('uEmissiveColor', look.emissiveColor);
  renderLiquid_color('uCrustColor', look.crustColor);
  renderLiquid_num('uAbsorption', look.absorption);
  renderLiquid_num('uOpacityShallow', look.opacityShallow);
  renderLiquid_num('uOpacityDeep', look.opacityDeep);
  renderLiquid_num('uDepthSteps', look.depthSteps ?? 0);
  renderLiquid_num('uDepthFlat', look.depthFlat ?? 0);
  // waveScale sizes the whole wave field: height and length together, same shape.
  const waveScale = look.waveScale ?? 1;
  renderLiquid_num('uWaveHeight', look.waveHeight * waveScale);
  renderLiquid_num('uWaveLength', look.waveLength * waveScale);
  renderLiquid_num('uWaveSpeed', look.waveSpeed);
  renderLiquid_num('uWaveSteepness', look.waveSteepness);
  renderLiquid_num('uWaveDirection', rad(look.waveDirection));
  renderLiquid_num('uShoreCalm', look.shoreCalm);
  renderLiquid_num('uRippleScale', look.rippleScale);
  renderLiquid_num('uRippleStrength', look.rippleStrength);
  renderLiquid_num('uRippleSpeed', look.rippleSpeed);
  renderLiquid_num('uReflection', look.reflection);
  renderLiquid_num('uFresnelPower', look.fresnelPower);
  renderLiquid_num('uReflectionSteps', look.reflectionSteps ?? 0);
  renderLiquid_num('uRippleSteps', look.rippleSteps ?? 0);
  renderLiquid_num('uRippleDetail', look.rippleDetail ?? 1);
  renderLiquid_num('uWaveCaps', look.waveCaps ?? 0);
  renderLiquid_num('uWaveCapLight', look.waveCapLight ?? 0.4);
  renderLiquid_num('uSpecular', look.specular);
  renderLiquid_num('uShininess', look.shininess);
  renderLiquid_num('uPrimaryFoamWidth', look.primaryFoamWidth);
  renderLiquid_num('uPrimaryFoamGlow', look.primaryFoamGlow);
  renderLiquid_num('uSecondaryFoamWidth', look.secondaryFoamWidth);
  renderLiquid_num('uSecondaryFoamGap', look.secondaryFoamGap);
  renderLiquid_num('uSecondaryFoamGlow', look.secondaryFoamGlow);
  renderLiquid_num('uFoamScale', look.foamScale);
  renderLiquid_num('uFoamCrest', look.foamCrest);
  renderLiquid_num('uEmissive', look.emissive);
  renderLiquid_num('uCrust', look.crust);
  renderLiquid_num('uCrustScale', look.crustScale);
  renderLiquid_num('uPulse', look.pulse);
  const flow = new THREE.Vector2(Math.cos(rad(look.flowDirection)), Math.sin(rad(look.flowDirection))).multiplyScalar(look.flowSpeed);
  if (u.uFlow) (u.uFlow.value as THREE.Vector2).copy(flow);
  else u.uFlow = { value: flow };
}

/**
 * The halo sheet for a liquid: glowing foam's whole halo, over the liquid and spilling past the shore onto the
 * ground, as added light (the surface itself draws none). Shares the
 * surface material's uniforms (one renderLiquid_setLook changes both). Use with renderLiquid_haloGeometry.
 */
export function renderLiquid_haloMaterial(surface: THREE.ShaderMaterial): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: renderLiquidShader_VERTEX,
    fragmentShader: renderLiquidShader_FRAGMENT,
    uniforms: surface.uniforms,
    defines: { HALO_ONLY: 1 },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    // Drawn on the ground it lies on: pulled toward the eye so the ground never hides it.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

/**
 * A planet's sea (whole sphere, SPHERE shader): its look, drawn after the ground and see-through, writing no depth so
 * things under it still show. `depthScale`: its depth counts this many times over for color, foam and calm.
 */
export function renderLiquid_seaMaterial(look: RenderLiquidLook, depthScale: number): THREE.ShaderMaterial {
  const material = renderLiquid_material(look);
  material.uniforms.uDepthScale = { value: depthScale };
  material.defines = { SPHERE: 1 };
  material.depthWrite = false;
  return material;
}

/**
 * The sea's sphere from the planet's own grid: one vertex per cell at the sea's radius, `aDepth` the water over that
 * cell's ground (world units), the ground's triangles. Triangles the water never reaches (all three corners higher
 * than `reach` above the sea, the highest tide) are left out.
 */
export function renderLiquid_seaGeometry(directions: Float32Array, triangles: Uint32Array, ground: Float32Array, radius: number, reach: number): THREE.BufferGeometry {
  const cells = ground.length;
  const position = new Float32Array(cells * 3);
  const depth = new Float32Array(cells);
  for (let c = 0; c < cells; c++) {
    for (let k = 0; k < 3; k++) position[c * 3 + k] = directions[c * 3 + k] * radius;
    depth[c] = radius - ground[c];
  }
  const kept: number[] = [];
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t];
    const b = triangles[t + 1];
    const c = triangles[t + 2];
    if (Math.max(depth[a], depth[b], depth[c]) > -reach) kept.push(a, b, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
  geometry.setIndex(kept);
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Each frame: the tide (worldTide) every liquid follows: each puller's unit direction from the planet's center, in
 * the planet's frame, and its bulge height (world units, for a liquid answering fully). Empty = still.
 */
export function renderLiquid_setTide(pulls: readonly { dir: [number, number, number]; height: number }[]): void {
  for (let i = 0; i < 4; i++) {
    const pull = pulls[i];
    if (pull) tide.uTideDirs.value[i].set(pull.dir[0], pull.dir[1], pull.dir[2]).normalize();
    tide.uTideHeights.value[i] = pull ? pull.height : 0;
  }
}

/** Each frame: moves every liquid's waves, ripples and flow. */
export function renderLiquid_tick(dt: number): void {
  time.value += dt;
}

/**
 * A square sheet (side `size`, `segments` per side, centered on 0) at height `level`, lying in x/z; `ground(x, z)` is
 * the floor's height under each vertex, so the shader knows the depth. Finer sheets give smoother shores.
 */
export function renderLiquid_geometry(size: number, segments: number, level: number, ground: (x: number, z: number) => number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments).rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  const depth = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, level);
    depth[i] = level - ground(x, z);
  }
  geometry.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
  return geometry;
}

/**
 * The halo sheet's shape: like renderLiquid_geometry, but lying on the ground (a hair above it) where the ground is
 * above the liquid's level, so the foam's halo can light the shore. `aDepth` there is below 0 (height over the level).
 */
export function renderLiquid_haloGeometry(size: number, segments: number, level: number, ground: (x: number, z: number) => number): THREE.BufferGeometry {
  const geometry = renderLiquid_geometry(size, segments, level, ground);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setY(i, Math.max(level, ground(position.getX(i), position.getZ(i))) + 0.03);
  geometry.computeVertexNormals();
  return geometry;
}
