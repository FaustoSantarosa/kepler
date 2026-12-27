// @file Gives a rolled creature's limbs room, so they do not run into each other: spines fan wide enough, limbs sit where spines do not crowd, rows no closer than a limb is wide, no more or thicker limbs than fit around a link, sets apart.
//
// Only for dice (lifeBiotaRoll); presets and the lab's sliders are free. It changes as little as it can, in this order:
// thinner, then fewer. Rooted life may crowd more: foliage is meant to merge. The numbers were set by measuring
// hundreds of rolls (npm run biotaoverlap, LIFE.md §18). Whole numbers only.
import type { LifeBiotaValues } from './lifeBiota';
import { lifeBiota_SETS } from './lifeBiota';

/** Thinnest a limb gets (% of the body's length) before some are left out. */
const THIN = 6;

export function lifeBiotaRoom_fit(v: LifeBiotaValues, rooted: boolean): void {
  const n = v['plan.openings'];
  if (n > 1) lifeBiotaRoom_spines(v, n, rooted);
  // Many stems are branches already: they carry two kinds of limb at most.
  if (rooted && n > 2) v['limb.sets'] = Math.min(2, v['limb.sets']);
  const used = lifeBiota_SETS.slice(0, v['limb.sets']);
  // Every set gets its own stretch of trunk: a longer trunk rather than fewer limbs.
  if (rooted && n < 3) v['spine.links'] = Math.max(v['spine.links'], Math.min(12, 3 + 3 * used.length));
  // Rows of limbs on a body that zigzags or arches a lot cross each other.
  if (used.some((s) => v[`${s}.rows`] > 1)) {
    v['spine.wave'] = Math.min(18, v['spine.wave']);
    v['spine.arch'] = Math.max(-35, Math.min(35, v['spine.arch']));
  }
  used.forEach((s, i) => {
    if (n > 1) lifeBiotaRoom_onSpines(v, s, n, rooted);
    lifeBiotaRoom_shape(v, s, rooted);
    lifeBiotaRoom_apart(v, used, i, rooted);
    lifeBiotaRoom_rows(v, s, rooted);
    lifeBiotaRoom_around(v, s, n, rooted);
    lifeBiotaRoom_subs(v, s, rooted);
  });
}

/** Leaves out a little of what there is most of (rows, limbs around, sub-limbs, links of a limb; then spines); false = nothing left to leave out. `tool`: the set with hands keeps its fingers. */
export function lifeBiotaRoom_fewer(v: LifeBiotaValues, tool: number): boolean {
  let [best, much] = ['', 0];
  lifeBiota_SETS.slice(0, v['limb.sets']).forEach((s, i) => {
    const hand = i === tool;
    const limbs = v[`${s}.rows`] * v[`${s}.count`];
    const lifeBiotaRoom_try = (key: string, least: number, weight: number): void => {
      if (v[key] > least && v[key] * weight * limbs > much) [best, much] = [key, v[key] * weight * limbs];
    };
    lifeBiotaRoom_try(`${s}.rows`, 1, 3);
    lifeBiotaRoom_try(`${s}.count`, v[`${s}.stands`] ? 4 : 2, 2);
    if (!hand && v[`${s}.sub.rows`] > 0) {
      lifeBiotaRoom_try(`${s}.sub.rows`, 0, 3);
      lifeBiotaRoom_try(`${s}.sub.count`, 1, 3);
    }
    lifeBiotaRoom_try(`${s}.links`, hand ? 5 : 3, 1);
  });
  if (!best && v['plan.openings'] > 2) best = 'plan.openings';
  if (!best) return false;
  // Mirrored limbs go in pairs.
  v[best] -= best.endsWith('.count') && !best.includes('sub') && v[`${best[0]}.symmetry`] === 0 && v[best] % 2 === 0 ? 2 : 1;
  return true;
}

/** Spines: a wide enough fan, thinner the more there are, and (for what moves) a real common body. */
function lifeBiotaRoom_spines(v: LifeBiotaValues, n: number, rooted: boolean): void {
  v['fan.open'] = Math.min(85, Math.max(v['fan.open'], v['fan.flat'] ? 14 * n : 24 + 5 * n));
  v['fan.bend'] = Math.max(-10, v['fan.bend']); // no closing again
  v['fan.girth'] = Math.min(v['fan.girth'], 110 - 9 * n);
  if (!rooted) {
    v['spine.links'] = Math.max(6, v['spine.links']);
    v['spine.shared'] = Math.max(v['spine.shared'], Math.trunc(v['spine.links'] / 2));
    v['head.size'] = Math.min(v['head.size'], 120 - 8 * n);
  }
}

/** Limbs of a creature with several spines: on the common body when it moves; few and short on each stem when rooted. */
function lifeBiotaRoom_onSpines(v: LifeBiotaValues, s: string, n: number, rooted: boolean): void {
  if (rooted) {
    v[`${s}.length`] = Math.min(v[`${s}.length`], Math.trunc(120 / n) + 12);
    v[`${s}.count`] = Math.min(v[`${s}.count`], n > 4 ? 4 : 5);
    v[`${s}.rows`] = Math.min(v[`${s}.rows`], n > 4 ? 1 : 2);
    return;
  }
  if (v[`${s}.at`] > 100 && v['plan.many'] === 0) return; // on the one tail
  const last = v['spine.links'] - 1;
  // The common links are at the end with the one opening. Its first and last places, off the opening itself.
  const [from, to] = v['plan.many'] === 0 ? [Math.trunc((100 * (last - v['spine.shared'] + 1)) / last) + 1, 100] : [Math.trunc(100 / last), Math.trunc((100 * (v['spine.shared'] - 1)) / last)];
  const lifeBiotaRoom_into = (at: number): number => from + Math.trunc((Math.max(0, to - from) * Math.min(100, at)) / 100);
  v[`${s}.at`] = lifeBiotaRoom_into(v[`${s}.at`]);
  v[`${s}.to`] = lifeBiotaRoom_into(v[`${s}.to`]);
}

/** One limb: no thicker than a third of its length (wings are flat, not thick), and a branch does not fold back onto the trunk. */
function lifeBiotaRoom_shape(v: LifeBiotaValues, s: string, rooted: boolean): void {
  if (v[`${s}.flat`] > 40) v[`${s}.girth`] = Math.max(THIN, Math.min(v[`${s}.girth`], Math.trunc(v[`${s}.length`] / 3)));
  if (!rooted) return;
  // From how steep it starts to nearly upright (75 degrees) at most.
  const rise = v['axis.pitch'] < 0 ? v[`${s}.angle`] - 90 : 90 - v[`${s}.angle`];
  v[`${s}.bend`] = Math.max(Math.min(0, rise - 75), v[`${s}.bend`]);
}

/** Two sets never start from the same place: rooted ones share out the trunk, others turn to another side of the body. */
function lifeBiotaRoom_apart(v: LifeBiotaValues, used: readonly string[], i: number, rooted: boolean): void {
  const s = used[i];
  if (rooted) {
    if (used.length < 2) return;
    const top = Math.max(v[`${s}.to`], v[`${s}.at`]);
    const part = Math.trunc((top - 15) / used.length);
    v[`${s}.at`] = 15 + part * i;
    v[`${s}.to`] = v[`${s}.at`] + Math.max(0, part - Math.trunc(100 / v['spine.links']));
    return;
  }
  const link = Math.trunc(100 / v['spine.links']);
  for (const o of used.slice(0, i)) {
    const near = v[`${s}.at`] <= v[`${o}.to`] + link && v[`${s}.to`] >= v[`${o}.at`] - link;
    const turned = v[`${s}.roll`] - v[`${o}.roll`];
    if (!near || Math.abs(turned) >= 55) continue;
    // Legs and wings leave the belly or the sides: the later set goes to the back.
    v[`${s}.roll`] = v[`${o}.roll`] >= 95 ? v[`${o}.roll`] - 60 : v[`${o}.roll`] + 60;
  }
}

/** Rows: as many as fit between the first and the last, each as far from the next as a limb is wide. */
function lifeBiotaRoom_rows(v: LifeBiotaValues, s: string, rooted: boolean): void {
  if (v[`${s}.rows`] < 2) return;
  const wide = v[`${s}.across`] ? Math.trunc((v[`${s}.girth`] * v[`${s}.flat`]) / 100) : v[`${s}.girth`];
  const span = Math.trunc((Math.abs(v[`${s}.to`] - v[`${s}.at`]) * lifeBiotaRoom_sine(v[`${s}.angle`])) / 100);
  // In a spiral the next row fills the gaps of this one.
  const room = Math.trunc((span * (v[`${s}.symmetry`] === 2 ? 2 : 1) * (rooted ? 20 : 11)) / 10);
  const gaps = v[`${s}.rows`] - 1;
  if (wide * gaps <= room) return;
  const thinner = Math.max(THIN, Math.trunc((v[`${s}.girth`] * 5) / 10));
  const now = Math.max(1, Math.trunc((wide * thinner) / v[`${s}.girth`]));
  v[`${s}.girth`] = thinner;
  v[`${s}.rows`] = Math.max(1, Math.min(v[`${s}.rows`], 1 + Math.trunc(room / now)));
}

/** Around one link: limbs, and what sits on their tips, side by side. */
function lifeBiotaRoom_around(v: LifeBiotaValues, s: string, n: number, rooted: boolean): void {
  const count = v[`${s}.count`];
  if (count < 2) return;
  if (v[`${s}.symmetry`] === 0) {
    // Mirrored pairs keep off the middle line, and a second pair off the first.
    const pairs = count >> 1;
    v[`${s}.step`] = Math.max(35, v[`${s}.step`]);
    const reach = v[`${s}.step`] * (pairs - 1);
    v[`${s}.roll`] = Math.max(30, Math.min(150 - reach, v[`${s}.roll`]));
  }
  const trunk = Math.trunc((v['spine.girth'] * (n > 1 && rooted ? v['fan.girth'] : 100)) / 100);
  // How far around the limbs have spread one fifth of the way out.
  const sine = lifeBiotaRoom_sine(v[`${s}.angle`]);
  const ring = 2 * trunk + Math.trunc((v[`${s}.length`] * sine) / 80);
  const lifeBiotaRoom_wide = (): number => (v[`${s}.across`] ? v[`${s}.girth`] : Math.trunc((v[`${s}.girth`] * v[`${s}.flat`]) / 100));
  const fits = Math.trunc((ring * (rooted ? 16 : 12)) / 10);
  if (lifeBiotaRoom_wide() * count > fits) {
    v[`${s}.girth`] = Math.max(THIN, Math.trunc((v[`${s}.girth`] * fits) / (lifeBiotaRoom_wide() * count)));
    if (v[`${s}.symmetry`] !== 0) v[`${s}.count`] = Math.max(2, Math.min(count, Math.trunc(fits / Math.max(1, lifeBiotaRoom_wide()))));
  }
  v[`${s}.tipSize`] = Math.max(8, lifeBiotaRoom_tip(v, s, v[`${s}.tipSize`], v[`${s}.length`], v[`${s}.count`], trunk, rooted));
}

/** Sub-limbs: their reach and their tips (leaves, fingers) against the circle around the creature they all lie on. */
function lifeBiotaRoom_subs(v: LifeBiotaValues, s: string, rooted: boolean): void {
  if (!v[`${s}.sub.rows`]) return;
  v[`${s}.sub.length`] = Math.min(v[`${s}.sub.length`], rooted ? 65 : 50);
  const length = Math.trunc((v[`${s}.length`] * v[`${s}.sub.length`]) / 100);
  v[`${s}.sub.tipSize`] = Math.max(12, lifeBiotaRoom_tip(v, s, v[`${s}.sub.tipSize`], length, v[`${s}.count`] * v[`${s}.sub.count`], v['spine.girth'], rooted));
}

/** The biggest tip (% of the length of what it sits on, up to `size`) with room for all: side by side on the circle they lie on, and past the rows within its own width. */
function lifeBiotaRoom_tip(v: LifeBiotaValues, s: string, size: number, length: number, around: number, trunk: number, rooted: boolean): number {
  const circle = 3 * trunk + Math.trunc((6 * v[`${s}.length`] * lifeBiotaRoom_sine(v[`${s}.angle`])) / 100);
  const rows = v[`${s}.rows`];
  const span = Math.abs(v[`${s}.to`] - v[`${s}.at`]);
  let fit = size;
  while (fit > 8) {
    const wide = Math.trunc((fit * length) / 100);
    // Percent of a row, and of those it reaches into.
    const reached = Math.min(100 * rows, 100 + Math.trunc((100 * wide * (rows - 1)) / Math.max(1, span)));
    if (around * wide * reached <= circle * (rooted ? 150 : 80)) break;
    fit -= Math.max(1, Math.trunc(fit / 12));
  }
  return fit;
}

/** The sine of an angle, in %, in whole numbers (Bhaskara's formula: at most 1 off). */
function lifeBiotaRoom_sine(degrees: number): number {
  const a = degrees * (180 - degrees);
  return Math.trunc((400 * a) / (40500 - a));
}
