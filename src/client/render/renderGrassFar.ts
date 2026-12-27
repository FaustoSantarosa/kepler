// @file The simpler tuft each grass kind turns into far from the eye: fewer, wider blades of three triangles and four-cornered tip faces (decision 0064).
//
// Every corner of the full tuft gets a place on the simple one (`to`), so the shader can slide it there with distance:
// kept blades straighten onto their simple blade, the others thin out to nothing. Once all the way there the full tuft
// looks the same as the simple one, and the simple one is drawn instead, with no jump.
import * as THREE from 'three';

/** A corner: place (x, y, z), bend by the wind, normal (x, y, z). */
export type RenderGrassFarCorner = number[];

/** A tuft taken apart: per blade its corners (two a level from the root up, then its end), per tip face its middle and outline. */
export interface RenderGrassFarTuft {
  blades: RenderGrassFarCorner[][];
  /** The tip face of each blade, or none. */
  tips: (RenderGrassFarCorner[] | undefined)[];
}

export interface RenderGrassFarMade {
  /** Per corner of the full tuft, where it goes. */
  to: RenderGrassFarTuft;
  /** The simple tuft: blades of 5 corners (root pair, middle pair, end), tip faces of 4. */
  blades: RenderGrassFarCorner[][];
  tips: RenderGrassFarCorner[][];
}

/** Tufts of this many blades or fewer keep them all; others about half. */
const KEEP_ALL = 4;
/** Kept blades (tip faces) grow to cover for the lost ones, up to this many times. */
const WIDEST = 2.5;
const LARGEST_TIP = 1.6;

const renderGrassFar_mix = (a: RenderGrassFarCorner, b: RenderGrassFarCorner, t: number): RenderGrassFarCorner => a.map((v, i) => v + (b[i] - v) * t);
const renderGrassFar_gap = (a: RenderGrassFarCorner, b: RenderGrassFarCorner): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function renderGrassFar_make(tuft: RenderGrassFarTuft): RenderGrassFarMade {
  const n = tuft.blades.length;
  const keep = Math.max(Math.min(n, KEEP_ALL), Math.ceil(n / 2));
  // One blade of each run of neighbors, one with a tip face if there is any.
  const kept = new Set<number>();
  for (let k = 0; k < keep; k++) {
    const from = Math.floor((k * n) / keep);
    const run = Array.from({ length: Math.floor(((k + 1) * n) / keep) - from }, (_, i) => from + i);
    kept.add(run.find((i) => tuft.tips[i]) ?? from);
  }
  const allTips = tuft.tips.filter(Boolean).length;
  const keptTips = [...kept].filter((i) => tuft.tips[i]).length;
  const larger = Math.min(LARGEST_TIP, Math.sqrt(allTips / Math.max(1, keptTips)));
  const out: RenderGrassFarMade = { to: { blades: [], tips: [] }, blades: [], tips: [] };
  tuft.blades.forEach((blade, i) => {
    const tip = tuft.tips[i];
    if (!kept.has(i)) {
      out.to.blades.push(renderGrassFar_thin(blade));
      out.to.tips.push(tip?.map(() => tip[0]));
      return;
    }
    const simple = renderGrassFar_blade(blade, n / keep);
    out.to.blades.push(simple.to);
    out.blades.push(simple.corners);
    const face = tip && renderGrassFar_tip(tip, larger);
    out.to.tips.push(face?.to);
    if (face) out.tips.push(face.corners);
  });
  return out;
}

/** A blade that goes: each level's two corners meet in its middle. */
function renderGrassFar_thin(blade: RenderGrassFarCorner[]): RenderGrassFarCorner[] {
  return blade.map((corner, i) => (i === blade.length - 1 ? corner : renderGrassFar_mix(blade[i & ~1], blade[i | 1], 0.5)));
}

/** A blade that stays: root, middle level and end, widened to cover what it did and `cover` times that. */
function renderGrassFar_blade(blade: RenderGrassFarCorner[], cover: number): { corners: RenderGrassFarCorner[]; to: RenderGrassFarCorner[] } {
  const levels = (blade.length - 1) / 2;
  const middle = Math.max(1, Math.round(levels / 2));
  const end = blade[blade.length - 1];
  const thin = renderGrassFar_thin(blade);
  const heights = [0];
  for (let s = 1; s <= levels; s++) heights.push(heights[s - 1] + renderGrassFar_gap(thin[s * 2 - 2], s === levels ? end : thin[s * 2]));
  const widths = Array.from({ length: levels + 1 }, (_, s) => (s === levels ? 0 : renderGrassFar_gap(blade[s * 2], blade[s * 2 + 1])));
  const renderGrassFar_area = (at: number[]): number => at.slice(1).reduce((sum, s, k) => sum + ((widths[s] + widths[at[k]]) / 2) * (heights[s] - heights[at[k]]), 0);
  const wider = Math.min(WIDEST, (cover * renderGrassFar_area(widths.map((_, s) => s))) / Math.max(1e-6, renderGrassFar_area([0, middle, levels])));
  const renderGrassFar_wide = (i: number): RenderGrassFarCorner => renderGrassFar_mix(thin[i], blade[i], wider);
  const corners = [renderGrassFar_wide(0), renderGrassFar_wide(1), renderGrassFar_wide(middle * 2), renderGrassFar_wide(middle * 2 + 1), end];
  const to = blade.map((_, i) => {
    if (i === blade.length - 1) return end;
    const [s, side] = [i >> 1, i & 1];
    if (s <= middle) return renderGrassFar_mix(corners[side], corners[2 + side], heights[s] / heights[middle]);
    return renderGrassFar_mix(corners[2 + side], end, (heights[s] - heights[middle]) / (heights[levels] - heights[middle]));
  });
  return { corners, to };
}

/** A tip face that stays: a diamond as large as its outline, `larger` times. */
function renderGrassFar_tip(tip: RenderGrassFarCorner[], larger: number): { corners: RenderGrassFarCorner[]; to: RenderGrassFarCorner[] } {
  const [middle, ...ring] = tip;
  const n = ring.length;
  const quarters = [0, 1, 2, 3].map((q) => {
    const at = (q * n) / 4;
    return renderGrassFar_mix(ring[Math.floor(at)], ring[Math.ceil(at) % n], at % 1);
  });
  const grow = larger * Math.sqrt(renderGrassFar_faceArea(middle, ring) / Math.max(1e-9, renderGrassFar_faceArea(middle, quarters)));
  const corners = quarters.map((corner) => renderGrassFar_mix(middle, corner, grow));
  const to = ring.map((_, k) => {
    const at = (k * 4) / n;
    return renderGrassFar_mix(corners[Math.floor(at)], corners[Math.ceil(at) % 4], at % 1);
  });
  return { corners, to: [middle, ...to] };
}

function renderGrassFar_faceArea(middle: RenderGrassFarCorner, ring: RenderGrassFarCorner[]): number {
  const center = new THREE.Vector3().fromArray(middle);
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  return ring.reduce((sum, corner, k) => sum + a.fromArray(corner).sub(center).cross(b.fromArray(ring[(k + 1) % ring.length]).sub(center)).length() / 2, 0);
}
