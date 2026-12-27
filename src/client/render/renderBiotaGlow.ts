// @file Bioluminescence as drawn: which solids of a complex biota glow (limb tips, feeler ends, eyes, nose, tail, or far more), the shine added to its materials, and the halos of its small glowing parts.
//
// What glows keeps its material group (4 at most): each corner says how much it glows (`biotaGlow`), so a glowing body
// costs one draw call more, its halos. No real light is cast.
import * as THREE from 'three';
import type { RenderBiotaRig } from './renderBiotaRig';
import type { RenderBiotaSolid } from './renderBiotaSolid';
import type { RenderBiotaSpinePlan } from './renderBiotaSpine';
import type { RenderGlowSpot } from './renderGlow';

export type RenderBiotaGlowLook = NonNullable<RenderBiotaSpinePlan['glow']>;

/** Index in renderBiotaSolid_GROUPS: openings and pupils, never lit by a glowing body. */
const DARK = 3;
/** A bulb at the end of a limb or feeler without a tip of its own: its radius against the end's. */
const BULB = { limb: 1.5, feeler: 2.4 };
/** A last link that a bulb would fill more than this much of (radius against its length) glows itself. */
const STUBBY = 0.25;
/** Halos on one creature at most; a halo's radius (before the halo's spread) against its solid's half length. */
const MOST_HALOS = 12;
const HALO = 1.3;
/** The shine of whole limbs and bodies, against a small part's. */
const PLAIN = 0.4;

export function renderBiotaGlow_color(look: RenderBiotaGlowLook): THREE.Color {
  return new THREE.Color().setHSL(look.hue / 360, look.sat / 100, look.light / 100);
}

/** Marks the solids that glow, adding bulbs where a limb or feeler just ends. */
export function renderBiotaGlow_mark(plan: RenderBiotaSpinePlan, solids: RenderBiotaSolid[], rig: RenderBiotaRig): void {
  if (!plan.glow) return;
  const parts = new Set(plan.glow.parts);
  const own = [...solids];
  if (parts.has('body')) for (const solid of own) if (solid.color !== DARK || solid.part) solid.glow = 'plain';
  if (parts.has('limbs')) for (const solid of own) if (solid.limb) solid.glow = 'plain';
  if (parts.has('body')) return;
  for (const solid of own) if ((parts.has('eyes') && solid.part === 'eye') || (parts.has('nose') && solid.part === 'nose')) solid.glow = 'halo';
  if (parts.has('feelers')) for (const solid of own) if (solid.part === 'feeler') renderBiotaGlow_bulb(solids, solid, BULB.feeler);
  if (parts.has('tips')) renderBiotaGlow_tips(own, solids, rig);
  if (parts.has('tail')) {
    // The last link of what trails behind (or stands on top): the spine's end away from the mouth.
    const spine = own.filter((solid) => !solid.limb && !solid.part && solid.color !== DARK && rig.bones[solid.bone ?? 0].kind === 'spine');
    const last = spine.reduce((best, solid) => (rig.bones[solid.bone ?? 0].place > rig.bones[best.bone ?? 0].place ? solid : best), spine[0]);
    if (last) last.glow = 'halo';
  }
}

/** Each limb's own tip; without one its sub-limbs' tips; else a bulb where they, or it, end. Roots under the ground stay dark. */
function renderBiotaGlow_tips(own: readonly RenderBiotaSolid[], solids: RenderBiotaSolid[], rig: RenderBiotaRig): void {
  const byLimb = new Map<string, RenderBiotaSolid[]>();
  for (const solid of own) {
    if (!solid.limb || !solid.part) continue;
    const key = `${solid.limb.set}|${solid.limb.spine}|${solid.limb.row}|${solid.limb.index}`;
    byLimb.set(key, [...(byLimb.get(key) ?? []), solid]);
  }
  const buried = rig.plan.locomotion === 'rooted';
  for (const list of byLimb.values()) {
    const kind = (['tip', 'subTip', 'subEnd', 'end'] as const).find((part) => list.some((solid) => solid.part === part));
    for (const solid of list) {
      if (solid.part !== kind || (buried && solid.to.y <= 0.01)) continue;
      if (kind === 'tip' || kind === 'subTip') solid.glow = 'halo';
      else renderBiotaGlow_bulb(solids, solid, BULB.limb);
    }
  }
}

function renderBiotaGlow_bulb(solids: RenderBiotaSolid[], end: RenderBiotaSolid, wide: number): void {
  // Beads, cones and domes end in a point, whatever their second radius says.
  const r = (end.form === 0 || end.form === 3 ? Math.max(end.r1, end.r0 * 0.4) : end.r0 * 0.35) * wide;
  if (r > STUBBY * end.to.distanceTo(end.from)) {
    end.glow = 'halo';
    return;
  }
  const half = end.to.clone().sub(end.from).setLength(r * 0.86);
  solids.push({ from: end.to.clone().sub(half), to: end.to.clone().add(half), r0: r, r1: r, form: 1, color: end.color, sides: 7, bone: end.bone, limb: end.limb, glow: 'halo' });
}

/** How much each corner of a solid's shape glows: a small part fully, whole limbs and bodies less (they keep their volume), the rest not. */
export function renderBiotaGlow_attribute(geometry: THREE.BufferGeometry, solid: RenderBiotaSolid): void {
  geometry.setAttribute('biotaGlow', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(solid.glow === 'halo' ? 1 : solid.glow ? PLAIN : 0), 1));
}

/** Makes a creature's own material shine where its corners say so, on top of what else was done to it. */
export function renderBiotaGlow_paint<T extends THREE.MeshStandardMaterial>(material: T, look: RenderBiotaGlowLook): T {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  const color = { value: renderBiotaGlow_color(look) };
  const strength = { value: look.strength / 100 };
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.biotaGlowColor = color;
    shader.uniforms.biotaGlowStrength = strength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float biotaGlow;\nvarying float vBiotaGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBiotaGlow = biotaGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBiotaGlow;\nuniform vec3 biotaGlowColor;\nuniform float biotaGlowStrength;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, biotaGlowColor, min(1.0, vBiotaGlow * 2.5));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += biotaGlowColor * (biotaGlowStrength * vBiotaGlow);');
  };
  material.customProgramCacheKey = () => `${key.call(material)}|glow`;
  return material;
}

/** The halos of its small glowing parts, the biggest first, and the bone each goes with; in the solids' space. */
export function renderBiotaGlow_spots(solids: readonly RenderBiotaSolid[], look: RenderBiotaGlowLook): (RenderGlowSpot & { bone: number })[] {
  const color = renderBiotaGlow_color(look);
  return solids.filter((solid) => solid.glow === 'halo')
    .map((solid) => ({ at: solid.from.clone().lerp(solid.to, 0.5), radius: Math.max(solid.r0, solid.r1, solid.from.distanceTo(solid.to) / 2) * HALO, color, bone: solid.bone ?? 0 }))
    .sort((a, b) => b.radius - a.radius)
    .slice(0, MOST_HALOS);
}
