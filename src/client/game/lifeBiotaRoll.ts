// @file Rolls a complex biota's genome from a seed: first the big dice (how many openings, which end has them, rooted / terrestrial / free, symmetry), then every other number near its default, then the ties that keep a body sensible; also small variations of a genome.
//
// Same seed, same creature. A wanted intelligence sets how many sensors and limb sets are rolled and rolls again until
// the build really has it (lifeBiotaPlan measures it: intelligence is never written down, it is what the body is).
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { LifeBiotaConfig, LifeBiotaParam, LifeBiotaValues } from './lifeBiota';
import { lifeBiota_CONFIG, lifeBiota_GASES, lifeBiota_LIQUIDS, lifeBiota_SETS, lifeBiota_SOLIDS, lifeBiota_WASTE, lifeBiota_full, lifeBiota_matters, lifeBiota_params } from './lifeBiota';
import type { LifeBiotaPlanLocomotion } from './lifeBiotaPlan';
import { lifeBiotaPlan_make } from './lifeBiotaPlan';
import { lifeBiotaRoom_fewer, lifeBiotaRoom_fit } from './lifeBiotaRoom';

type Dice = (min: number, max: number) => number;
/** Tries to reach the wanted intelligence. */
const TRIES = 80;

/** A creature from a seed; `level` 0 = any intelligence. */
export function lifeBiotaRoll_genome(seed: number, level = 0, config: LifeBiotaConfig = lifeBiota_CONFIG): LifeBiotaValues {
  let made: LifeBiotaValues = {};
  for (let attempt = 0; attempt < TRIES; attempt++) {
    let counter = 0;
    const lifeBiotaRoll_dice: Dice = (min, max) => gameRandom_range(Math.min(min, max), Math.max(min, max), seed, attempt, ++counter, gameRandom_PURPOSE.biota);
    made = lifeBiotaRoll_within(lifeBiotaRoll_once(lifeBiotaRoll_dice, level || lifeBiotaRoll_dice(1, 3), config), config);
    if (!level || lifeBiotaPlan_make(made, config).intelligence === level) break;
  }
  return made;
}

/** Leaves parts out until it has no more volumes than its intelligence allows. */
function lifeBiotaRoll_within(genome: LifeBiotaValues, config: LifeBiotaConfig): LifeBiotaValues {
  const v = lifeBiota_full(genome);
  for (let plan = lifeBiotaPlan_make(v, config); plan.volumes > plan.volumesMost && lifeBiotaRoom_fewer(v, plan.toolSet); ) plan = lifeBiotaPlan_make(v, config);
  return v;
}

/** Near its default: both sides equally likely, far values rare. */
function lifeBiotaRoll_near(p: LifeBiotaParam, roll: Dice): number {
  const far = roll(0, 100);
  const way = roll(0, 1) ? p.max - p.start : p.min - p.start;
  return p.start + Math.trunc((way * far * far) / 10000);
}

function lifeBiotaRoll_once(roll: Dice, level: number, config: LifeBiotaConfig): LifeBiotaValues {
  const params = lifeBiota_params(config);
  const v: LifeBiotaValues = {};
  for (const p of params) v[p.key] = Math.max(p.min, Math.min(p.max, p.names || p.key === 'waste.power' ? p.start : lifeBiotaRoll_near(p, roll)));
  const lifeBiotaRoll_chance = (percent: number): boolean => roll(1, 100) <= percent;
  const lifeBiotaRoll_pick = <T>(list: readonly T[]): T => list[roll(0, list.length - 1)];

  // Dice 1 and 2: how many openings, and of which kind.
  const most = params[0].max;
  v['plan.openings'] = lifeBiotaRoll_chance(60) ? 1 : roll(2, most);
  v['plan.many'] = roll(0, 1);
  const moves: LifeBiotaPlanLocomotion = lifeBiotaRoll_pick(['rooted', 'terrestrial', 'free'] as const);
  const rooted = moves === 'rooted';
  v['spine.links'] = roll(3, rooted ? 9 : 7);
  v['spine.shared'] = roll(1, v['spine.links'] - 1);
  v['spine.girth'] = rooted ? roll(6, 45) : roll(20, 75);
  v['spine.form'] = lifeBiotaRoll_pick([0, 0, 1, 1, 2, 3]);
  v['fan.flat'] = rooted ? 0 : roll(0, 1);
  v['look.hue'] = roll(0, 359);
  v['look.hueShift'] = roll(0, 359);
  v['vary.seed'] = roll(1, 9999);

  // The axis: rooted life stands on one end, the others lie along the ground or stand up with a head turned forward.
  v['plan.tips'] = 0;
  if (rooted) {
    v['axis.raised'] = 0;
    v['axis.pitch'] = -90 + roll(0, 12);
    // The single opening is the base when the many are above.
    if (v['plan.openings'] > 1 && v['plan.many'] === 0) v['axis.pitch'] *= -1;
    v['neck.links'] = 0;
    v['head.size'] = v['plan.openings'] > 1 && v['plan.many'] === 0 ? roll(60, 200) : roll(100, 130);
    v['vent.size'] = lifeBiotaRoll_chance(40) ? roll(150, 500) : 90;
    v['vent.form'] = lifeBiotaRoll_pick([0, 1, 4]);
    v['vent.color'] = 1;
    v['tail.links'] = 0;
  } else {
    const upright = lifeBiotaRoll_chance(25);
    v['axis.raised'] = moves === 'free' || lifeBiotaRoll_chance(80) ? 1 : 0;
    v['axis.pitch'] = !v['axis.raised'] ? 0 : upright ? roll(45, 85) : roll(-10, 25);
    v['neck.links'] = roll(0, 3);
    if (upright) v['neck.bend'] = 0;
    v['head.bend'] = -v['axis.pitch'] - roll(0, 20);
    v['tail.links'] = lifeBiotaRoll_chance(60) ? roll(1, 5) : 0;
    v['head.links'] = roll(0, 1);
    v['head.snoutForm'] = lifeBiotaRoll_pick([0, 0, 2]);
    v['head.snoutColor'] = roll(0, 1);
    if (!v['axis.raised']) v['spine.links'] = roll(5, 14);
  }

  // Limbs: more sets with more intelligence; symmetry follows the way it moves.
  const sets = Math.min(4, level === 1 ? roll(rooted ? 1 : 0, rooted ? 2 : 1) : level === 2 ? roll(1, 3) : roll(2, 4));
  v['limb.sets'] = v['axis.raised'] && moves === 'terrestrial' ? Math.max(1, sets) : sets;
  const symmetry = rooted ? roll(1, 2) : lifeBiotaRoll_chance(80) ? 0 : 1;
  lifeBiota_SETS.forEach((s, i) => {
    v[`${s}.symmetry`] = symmetry;
    v[`${s}.color`] = lifeBiotaRoll_pick([0, 0, 1]);
    v[`${s}.tip`] = roll(0, 4);
    v[`${s}.tipColor`] = roll(0, 3);
    v[`${s}.links`] = roll(1, 4);
    v[`${s}.form`] = lifeBiotaRoll_pick([0, 0, 1, 2]);
    if (rooted) {
      v[`${s}.at`] = roll(30, 70);
      v[`${s}.to`] = 100;
      v[`${s}.rows`] = roll(1, 6);
      v[`${s}.count`] = roll(2, 7);
      // Up and out, whichever end is in the ground (angles count from the mouth).
      v[`${s}.angle`] = v['axis.pitch'] < 0 ? roll(80, 150) : 180 - roll(80, 150);
      v[`${s}.grow`] = -roll(0, 90);
      v[`${s}.sub.rows`] = lifeBiotaRoll_chance(50) ? roll(1, 2) : 0;
      v[`${s}.sub.count`] = roll(1, 3);
      v[`${s}.tipColor`] = 1;
      v[`${s}.sub.tip`] = lifeBiotaRoll_pick([0, 1, 3]);
      v[`${s}.sub.tipColor`] = 1;
    } else if (i === 0 && moves === 'terrestrial') {
      Object.assign(v, lifeBiotaRoll_legs(roll, s, symmetry));
    } else if (i === 0 && lifeBiotaRoll_chance(75)) {
      Object.assign(v, lifeBiotaRoll_wings(roll, s));
    } else {
      v[`${s}.at`] = v[`${s}.to`] = roll(0, 9) * 20;
      v[`${s}.rows`] = 1;
      v[`${s}.count`] = symmetry ? roll(3, 8) : lifeBiotaRoll_pick([1, 2, 2, 2, 4]);
      if (v[`${s}.count`] === 1) v[`${s}.roll`] = 180;
      v[`${s}.length`] = roll(15, 80);
    }
  });
  // Sensors: more with more intelligence; rooted life has them on top.
  v['sense.at'] = rooted && v['axis.pitch'] < 0 ? 100 : 0;
  v['eyes.count'] = level === 1 ? (rooted ? 0 : lifeBiotaRoll_pick([0, 1, 2, 2])) : level === 2 ? lifeBiotaRoll_pick([1, 2, 2, 2, 4]) : lifeBiotaRoll_pick([2, 2, 3, 4, 6]);
  v['eyes.stalk'] = lifeBiotaRoll_chance(25) ? roll(30, 150) : 0;
  v['ears.count'] = level > 1 && lifeBiotaRoll_chance(level * 28) ? 2 : 0;
  v['feelers.count'] = lifeBiotaRoll_chance(level * 20) ? roll(1, 4) : 0;
  v['nose.size'] = level > 1 && lifeBiotaRoll_chance(60) ? roll(10, 35) : 0;
  lifeBiotaRoll_tie(v, rooted);
  lifeBiotaRoom_fit(v, rooted);
  if (level === 3) lifeBiotaRoll_hands(v, roll, rooted);
  // What it gives off: any kind, of any material, as weak or strong as the range allows.
  const power = config.waste.power as [number, number];
  Object.assign(v, {
    'waste.kind': roll(0, lifeBiota_WASTE.length - 1), 'waste.solid': roll(0, lifeBiota_SOLIDS.length - 1), 'waste.liquid': roll(0, lifeBiota_LIQUIDS.length - 1), 'waste.gas': roll(0, lifeBiota_GASES.length - 1),
    'waste.power': roll(power[0], power[1]),
  });
  for (const p of params) v[p.key] = Math.max(p.min, Math.min(p.max, v[p.key]));
  return v;
}

/** Keeps every part visible: a head clear of the body, limbs neither hairs nor longer than makes sense, a plant's top free for its sensors. */
function lifeBiotaRoll_tie(v: LifeBiotaValues, rooted: boolean): void {
  const lifeBiotaRoll_hold = (key: string, min: number, max: number): void => void (v[key] = Math.max(min, Math.min(max, v[key])));
  lifeBiotaRoll_hold('eyes.size', 16, 45);
  if (rooted) {
    v['spine.links'] = Math.max(4, v['spine.links']);
  } else {
    v['spine.links'] = Math.max(v['neck.links'] + 3, v['spine.links']);
    if (v['neck.links'] === 0) lifeBiotaRoll_hold('head.length', 90, 200);
    lifeBiotaRoll_hold('head.size', 45, 130);
    lifeBiotaRoll_hold('vent.size', 50, 150);
    lifeBiotaRoll_hold('vent.length', 50, 160);
    lifeBiotaRoll_hold('spine.tall', 45, 140);
  }
  v['spine.shared'] = Math.min(v['spine.shared'], v['spine.links'] - 1);
  const senses = v['eyes.count'] + v['ears.count'] + v['feelers.count'] > 0;
  for (const s of lifeBiota_SETS) {
    const stands = v[`${s}.stands`] === 1;
    lifeBiotaRoll_hold(`${s}.girth`, rooted ? 5 : stands ? Math.max(7, Math.trunc(v['spine.girth'] / 5)) : 7, 60);
    lifeBiotaRoll_hold(`${s}.length`, 10, rooted ? 90 : 160);
    lifeBiotaRoll_hold(`${s}.sub.girth`, 45, 130);
    lifeBiotaRoll_hold(`${s}.tipSize`, 8, rooted ? 80 : 40);
    lifeBiotaRoll_hold(`${s}.sub.tipSize`, 10, 120);
    if (rooted && senses) v[`${s}.to`] = 80;
  }
  if (rooted && senses) lifeBiotaRoll_hold('vent.size', 90, 260);
}

/** Hands, for those that should use tools: a pair of limbs of the last set ends in fingers; near the head, or high on what is rooted. */
function lifeBiotaRoll_hands(v: LifeBiotaValues, roll: Dice, rooted: boolean): void {
  // The first set may be the legs or the wings.
  v['limb.sets'] = Math.max(rooted ? 1 : 2, v['limb.sets']);
  const s = lifeBiota_SETS[v['limb.sets'] - 1];
  const up = v['axis.pitch'] < 0;
  Object.assign(v, {
    [`${s}.rows`]: 1, [`${s}.count`]: 2, [`${s}.links`]: roll(2, 3), [`${s}.flat`]: 100, [`${s}.stands`]: 0, [`${s}.tip`]: 0, [`${s}.length`]: Math.max(40, 30 + v['spine.girth'], v[`${s}.length`]), [`${s}.roll`]: Math.max(60, Math.min(110, v[`${s}.roll`])),
    [`${s}.sub.rows`]: 1, [`${s}.sub.count`]: roll(2, 4), [`${s}.sub.length`]: roll(20, 40), [`${s}.sub.symmetry`]: 0,
  });
  if (rooted) Object.assign(v, { [`${s}.at`]: up ? 70 : 30, [`${s}.grow`]: 0 });
  else if (v['plan.openings'] === 1) v[`${s}.at`] = 25;
}

/** Limbs it stands on. */
function lifeBiotaRoll_legs(roll: Dice, s: string, symmetry: number): LifeBiotaValues {
  const rows = symmetry ? 1 : roll(1, 4);
  return {
    [`${s}.at`]: rows === 1 ? 70 : 25, [`${s}.to`]: 100, [`${s}.rows`]: rows, [`${s}.count`]: symmetry ? roll(3, 8) : 2, [`${s}.roll`]: roll(20, 90), [`${s}.angle`]: 90,
    [`${s}.stands`]: 1, [`${s}.flat`]: 100, [`${s}.links`]: roll(2, 3), [`${s}.bend`]: roll(60, 150), [`${s}.curl`]: 0, [`${s}.knee`]: roll(-30, 30), [`${s}.grow`]: 0, [`${s}.tip`]: roll(0, 1) * 4,
    [`${s}.length`]: roll(40, 130), [`${s}.sub.rows`]: 0,
  };
}

/** Flat limbs it flies or swims with. */
function lifeBiotaRoll_wings(roll: Dice, s: string): LifeBiotaValues {
  return {
    [`${s}.at`]: 30, [`${s}.to`]: 60, [`${s}.rows`]: roll(1, 2), [`${s}.count`]: 2, [`${s}.symmetry`]: 0, [`${s}.roll`]: roll(80, 120), [`${s}.angle`]: roll(80, 115), [`${s}.flat`]: roll(6, 18),
    [`${s}.links`]: roll(1, 3), [`${s}.length`]: roll(50, 160), [`${s}.girth`]: roll(20, 55), [`${s}.taper`]: roll(20, 70), [`${s}.color`]: 1, [`${s}.tip`]: 0, [`${s}.bend`]: roll(-20, 30), [`${s}.curl`]: 0,
    [`${s}.knee`]: 0, [`${s}.sub.rows`]: 0, [`${s}.stands`]: 0,
  };
}

/** Another of the same kind: every number that matters moves by up to `percent` of its range; choices, limb sets and the way it moves stay. */
export function lifeBiotaRoll_vary(base: LifeBiotaValues, percent: number, seed: number, config: LifeBiotaConfig = lifeBiota_CONFIG): LifeBiotaValues {
  const full = lifeBiota_full(base);
  const v = { ...full };
  lifeBiota_params(config).forEach((p, i) => {
    if (p.names || p.key === 'limb.sets' || p.key === 'plan.openings' || !lifeBiota_matters(p.key, full)) return;
    // Where limbs sit and how many there are make the kind: only big variety moves them.
    if (percent < 40 && /\.(at|to|rows|count|seat)$|^neck\.links$/.test(p.key)) return;
    const reach = Math.trunc(((p.max - p.min) * percent) / 200);
    v[p.key] = Math.max(p.min, Math.min(p.max, full[p.key] + gameRandom_range(-reach, reach, seed, i, 0, gameRandom_PURPOSE.biota)));
  });
  return percent > 0 ? lifeBiotaRoll_within(v, config) : v;
}
