// @file What a complex biota's genome means, before any drawing: its spines and their links, where each limb set sits, how many parts and sensors, how it can move (rooted, terrestrial, free) and its intelligence (1 to 3).
//
// Locomotion comes from the axis (its direction and height), never from the habitat:
//  1. rooted: the axis is steep (config `locomotion.steep`) and an end of the spine is on the ground;
//  2. free (flies, swims): nothing touches the ground, or its flat limbs are big for its body (`locomotion.lift`, %);
//  3. terrestrial: anything else (it stands on limbs or crawls on its spine).
// Intelligence = how complex the build is: sensors, kinds of sensor, limb sets, limb links (as powers of two, so a tree
// of 300 twigs is no genius) and limbs that can hold things; thresholds in the config `intelligence`. Level 3 uses tools,
// so without a limb that can hold one a creature stays at 2, however complex.
import type { LifeBiotaConfig, LifeBiotaValues } from './lifeBiota';
import { lifeBiota_CONFIG, lifeBiota_GASES, lifeBiota_LIQUIDS, lifeBiota_SETS, lifeBiota_SOLIDS, lifeBiota_WASTE, lifeBiota_full } from './lifeBiota';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { LifeBiotaGlowLook } from './lifeBiotaGlow';
import { lifeBiotaGlow_of } from './lifeBiotaGlow';

export type LifeBiotaPlanLocomotion = 'rooted' | 'terrestrial' | 'free';

/** A row of limbs: which spine, which of its links (0 = mouth, last = anus, more = tail), and how far down its set it is (0..100). */
export interface LifeBiotaPlanRow {
  spine: number;
  link: number;
  part: number;
}

export interface LifeBiotaPlan {
  values: LifeBiotaValues;
  mouths: number;
  anuses: number;
  /** Links of each spine, mouth and anus included. */
  spines: number[];
  /** Links all spines have in common, at the end with the one opening. */
  shared: number;
  manyMouths: boolean;
  /** Rows of limbs of each set in use. */
  sets: LifeBiotaPlanRow[][];
  limbs: number;
  subLimbs: number;
  sensors: number;
  sensorKinds: string[];
  /** Has limbs that can hold things (tools need it), which limb sets they are (the first one leads, -1 = none), and how many of them it works with: the operative limbs, never more than the config's `tools.limbs`. */
  grasps: boolean;
  toolSet: number;
  toolSets: number[];
  operative: number;
  /** How far it senses, and so grabs and eats, from its middle (hundredths of a unit). Whatever a sensor looks like, each adds the same. */
  range: number;
  /** What it excretes: kind, of what, and how strongly (%). */
  waste: { kind: (typeof lifeBiota_WASTE)[number]; material: string; power: number };
  /** What of it glows and in which color; null = nothing (most species). */
  glow: LifeBiotaGlowLook | null;
  /** Volumes it is made of, and the most its intelligence allows (dice keep to it; presets and the lab's sliders may not). */
  volumes: number;
  volumesMost: number;
  /** Its longest side once formed, in hundredths of a unit: `look.size` times the size of all, kept between the config's shares of a human. */
  size: number;
  /** How big sensors are, % of what the genome says. */
  sensorScale: number;
  /** Flat limbs' area, % of the body's. */
  lift: number;
  /** What touches the ground. */
  contact: 'spine' | 'limbs' | 'nothing';
  locomotion: LifeBiotaPlanLocomotion;
  complexity: number;
  intelligence: 1 | 2 | 3;
}

export function lifeBiotaPlan_make(genome: LifeBiotaValues, config: LifeBiotaConfig = lifeBiota_CONFIG): LifeBiotaPlan {
  const v = lifeBiota_full(genome);
  const n = v['plan.openings'];
  const shared = n === 1 ? v['spine.links'] : Math.max(1, Math.min(v['spine.shared'], v['spine.links'] - 1));
  const spines: number[] = [];
  for (let i = 0; i < n; i++) {
    const spread = n === 1 ? 0 : v['spine.vary'];
    spines.push(Math.max(shared + 1 - (n === 1 ? 1 : 0), 2, v['spine.links'] + (spread ? gameRandom_range(-spread, spread, v['vary.seed'], i, 0, gameRandom_PURPOSE.biota) : 0)));
  }
  const manyMouths = v['plan.many'] === 0;
  const sets = lifeBiota_SETS.slice(0, v['limb.sets']).map((set) => lifeBiotaPlan_rows(v, set, spines, n === 1 ? spines[0] : shared, manyMouths));
  const lifeBiotaPlan_count = (each: (set: string, rows: number) => number): number => sets.reduce((sum, rows, i) => sum + each(lifeBiota_SETS[i], rows.length), 0);
  const limbs = lifeBiotaPlan_count((s, rows) => rows * v[`${s}.count`]);
  const lifeBiotaPlan_subs = (s: string): number => Math.min(v[`${s}.sub.rows`], v[`${s}.links`]) * v[`${s}.sub.count`];
  const subLimbs = lifeBiotaPlan_count((s, rows) => rows * v[`${s}.count`] * lifeBiotaPlan_subs(s));
  const limbLinks = lifeBiotaPlan_count((s, rows) => rows * v[`${s}.count`] * (v[`${s}.links`] + lifeBiotaPlan_subs(s) * v[`${s}.sub.links`]));

  const stands = v['axis.raised'] === 1 && sets.some((rows, i) => rows.length > 0 && v[`${lifeBiota_SETS[i]}.stands`] === 1);
  const contact = v['axis.raised'] === 0 ? 'spine' : stands ? 'limbs' : 'nothing';
  const lift = Math.floor(lifeBiotaPlan_count((s, rows) => (v[`${s}.stands`] === 0 && v[`${s}.flat`] <= (config.locomotion.flat as number) ? rows * v[`${s}.count`] * v[`${s}.length`] * v[`${s}.girth`] : 0)) / v['spine.girth']);
  const locomotion = Math.abs(v['axis.pitch']) >= (config.locomotion.steep as number) && contact === 'spine' ? 'rooted'
    : contact === 'nothing' || lift >= (config.locomotion.lift as number) ? 'free' : 'terrestrial';

  // Sensors are repeated on every spine's own link there (a mouth of each, a top of each), once on a link they share.
  const senseLink = Math.round((v['sense.at'] / 100) * (spines[0] - 1));
  const heads = (manyMouths ? senseLink >= spines[0] - shared : senseLink < shared) ? 1 : n;
  const senses: [string, number][] = [['vision', v['eyes.count']], ['hearing', v['ears.count']], ['touch', v['feelers.count']], ['smell', v['nose.size'] > 0 ? 1 : 0]];
  const sensors = heads * senses.reduce((sum, [, count]) => sum + count, 0);
  const sensorKinds = senses.filter(([, count]) => count > 0).map(([kind]) => kind);
  // Hands: free limbs ending in two or more fingers, or tentacles. On rooted life only a few limbs off the ground are arms: more are branches, lower ones roots.
  const toolSets = sets.map((_, i) => i).filter((i) => {
    const rows = sets[i];
    const s = lifeBiota_SETS[i];
    if (locomotion === 'rooted' && (v[`${s}.rows`] * v[`${s}.count`] > 4 || (v['axis.pitch'] < 0 ? v[`${s}.at`] : 100 - v[`${s}.at`]) < 30)) return false;
    return rows.length > 0 && v[`${s}.stands`] === 0 && v[`${s}.flat`] > 40 && ((v[`${s}.sub.rows`] === 1 && v[`${s}.sub.count`] >= 2) || v[`${s}.links`] >= 5);
  });
  const toolSet = toolSets[0] ?? -1;
  const grasps = toolSet >= 0;
  const operative = Math.min(config.tools.limbs as number, toolSets.reduce((sum, i) => sum + sets[i].length * v[`${lifeBiota_SETS[i]}.count`], 0));
  const w = config.intelligence as Record<string, number>;
  const complexity = w.sensor * Math.min(sensors, 12) + w.sensorKind * sensorKinds.length + w.limbSet * sets.filter((rows) => rows.length).length + w.limbLinks * lifeBiotaPlan_log2(1 + limbLinks) + (grasps ? w.grasp : 0);
  const intelligence = complexity >= w.level3 && grasps ? 3 : complexity >= w.level2 ? 2 : 1;
  const all = config.size as Record<string, number>;
  const size = Math.max(Math.trunc((all.human * all.least) / 100), Math.min(Math.trunc((all.human * all.most) / 100), Math.trunc((v['look.size'] * all.all) / 100)));
  const sense = config.sense as Record<string, number>;
  const kind = lifeBiota_WASTE[v['waste.kind']];
  return {
    values: v, mouths: manyMouths ? n : 1, anuses: manyMouths ? 1 : n, spines, shared: n === 1 ? spines[0] : shared, manyMouths, sets, limbs, subLimbs, sensors, sensorKinds, grasps, toolSet, toolSets, operative, lift, contact, locomotion, complexity,
    intelligence, volumes: lifeBiotaPlan_volumes(v, spines, n === 1 ? spines[0] : shared, heads, sets), volumesMost: (config.volumes as Record<string, number>)[`level${intelligence}`],
    size, range: Math.trunc((size * Math.min(sense.most, sense.base + sense.sensor * sensors)) / 100),
    waste: { kind, power: v['waste.power'], material: kind === 'solid' ? lifeBiota_SOLIDS[v['waste.solid']] : kind === 'liquid' ? lifeBiota_LIQUIDS[v['waste.liquid']] : kind === 'gas' ? lifeBiota_GASES[v['waste.gas']] : 'light' },
    sensorScale: config.sensors.scale as number,
    glow: lifeBiotaGlow_of(v),
  };
}

/** Volumes it is drawn with: links, sensors, openings, limbs, sub-limbs and tips (renderBiotaBody draws exactly these). */
function lifeBiotaPlan_volumes(v: LifeBiotaValues, spines: number[], shared: number, heads: number, sets: LifeBiotaPlanRow[][]): number {
  const n = spines.length;
  const [mouths, anuses] = v['plan.many'] === 0 ? [n, 1] : [1, n];
  let sum = spines.reduce((a, b) => a + b, 0) - shared * (n - 1) + mouths * v['head.links'] + anuses * v['tail.links'];
  sum += heads * (v['eyes.count'] * (1 + (v['eyes.white'] ? 1 : 0) + (v['eyes.stalk'] > 0 ? 1 : 0)) + v['ears.count'] + 3 * v['feelers.count'] + (v['nose.size'] > 0 && v['sense.at'] < 50 ? 1 : 0));
  if (!v['plan.tips']) sum += (v['mouth.size'] > 0 ? mouths : 0) + (v['vent.open'] > 0 ? anuses : 0);
  sets.forEach((rows, i) => {
    const s = lifeBiota_SETS[i];
    const subs = Math.min(v[`${s}.sub.rows`], v[`${s}.links`]) * v[`${s}.sub.count`] * (v[`${s}.sub.links`] + (v[`${s}.sub.tip`] ? 1 : 0));
    sum += rows.length * v[`${s}.count`] * (v[`${s}.links`] + (v[`${s}.tip`] ? 1 : 0) + subs);
  });
  return sum;
}

/** The links a limb set sits on: `rows` places from `at` to `to`, each link once; links shared by all spines only on the first. */
function lifeBiotaPlan_rows(v: LifeBiotaValues, set: string, spines: number[], shared: number, manyMouths: boolean): LifeBiotaPlanRow[] {
  const out: LifeBiotaPlanRow[] = [];
  const rows = v[`${set}.rows`];
  const tail = v['tail.links'];
  spines.forEach((links, spine) => {
    const used = new Set<number>();
    for (let r = 0; r < rows; r++) {
      const at = v[`${set}.at`] + (rows > 1 ? Math.round(((v[`${set}.to`] - v[`${set}.at`]) * r) / (rows - 1)) : 0);
      const link = at <= 100 ? Math.round((at * (links - 1)) / 100) : links - 1 + Math.ceil(((at - 100) * tail) / 100);
      const common = manyMouths ? link >= links - shared : link < shared;
      if (used.has(link) || (spine > 0 && common)) continue;
      used.add(link);
      out.push({ spine, link, part: rows > 1 ? Math.round((100 * r) / (rows - 1)) : 0 });
    }
  });
  return out;
}

function lifeBiotaPlan_log2(n: number): number {
  return 31 - Math.clz32(Math.max(1, n));
}
