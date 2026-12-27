// @file Which materials each CB of the solar system has, from the seed: one roll for how many, then that many different ones drawn by frequency; the system as a whole has every material, and at least so much of each.
//
// No second roll (user 2026-12-25): the draws are narrowed instead, as the guaranteed bodies are (decision 0028). While
// there are just enough places left in the system for the materials nobody has yet, only those are drawn. A cave material
// needs a CB with caves; in a system without any, it lies on the surface. Iron is only frequent: a CB may have none; but the
// landing CB always has what mends the ship, iron and copper (user 2026-12-27; how much and where: gameMendRocks).
import type { GameMaterialsKey } from './gameMaterials';
import { gameMaterials_CONFIG, gameMaterials_LIST } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { WorldSystem } from './worldSystem';

export interface GameMaterialsCbEntry {
  key: GameMaterialsKey;
  place: 'surface' | 'cave';
  /** Units of it this CB has at least, so the system reaches its own least. */
  least: number;
}

/** What repairing a ship takes (gameRobot_mendCost): on the landing CB in every system. */
export const gameMaterialsCb_MEND: readonly GameMaterialsKey[] = ['iron', 'copper'];
/** Fewest materials there: room for those of its caves too. */
const LANDING_LEAST = 4;

/** Worked out once per system. */
const plans = new WeakMap<WorldSystem, Map<number, GameMaterialsCbEntry[]>>();

/** The materials of a CB (its body index), in the order drawn; none for a sun. */
export function gameMaterialsCb_of(system: WorldSystem, body: number): readonly GameMaterialsCbEntry[] {
  let plan = plans.get(system);
  if (!plan) plans.set(system, (plan = gameMaterialsCb_plan(system)));
  return plan.get(body) ?? [];
}

/** Every CB's materials (not remembered: the labs change the numbers). */
export function gameMaterialsCb_plan(system: WorldSystem): Map<number, GameMaterialsCbEntry[]> {
  const { rocks, perCb, systemLeast } = gameMaterials_CONFIG;
  const { seed } = system;
  const bodies = system.values.flatMap((v) => (v ? [{ index: v.index, caves: v.caves && v.holes > 0 }] : []));
  const anyCaves = bodies.some((b) => b.caves);
  const gameMaterialsCb_place = (key: GameMaterialsKey) => (rocks[key].place === 'cave' && anyCaves ? 'cave' : 'surface');
  const gameMaterialsCb_can = (key: GameMaterialsKey, caves: boolean) => caves || gameMaterialsCb_place(key) === 'surface';
  const counts = bodies.map((b) => Math.min(Math.max(b.index === system.landing ? LANDING_LEAST : 0, gameRandom_range(perCb[0], perCb[1], seed, b.index, 0, gameRandom_PURPOSE.materials)), gameMaterials_LIST.filter((key) => gameMaterialsCb_can(key, b.caves)).length));
  let places = counts.reduce((sum, n) => sum + n, 0);
  let cavePlaces = counts.reduce((sum, n, i) => sum + (bodies[i].caves ? n : 0), 0);
  // The landing CB's own two are set beforehand: nobody else needs to bring them.
  const landing = bodies.find((b) => b.index === system.landing);
  if (landing) places -= gameMaterialsCb_MEND.length;
  if (landing?.caves) cavePlaces -= gameMaterialsCb_MEND.length;
  const missing = new Set<GameMaterialsKey>(gameMaterials_LIST.filter((key) => !landing || !gameMaterialsCb_MEND.includes(key)));
  const plan = new Map<number, GameMaterialsCbEntry[]>();
  bodies.forEach(({ index, caves }, b) => {
    const own: GameMaterialsCbEntry[] = index === landing?.index ? gameMaterialsCb_MEND.map((key) => ({ key, place: 'surface', least: 0 })) : [];
    for (let i = own.length; i < counts[b]; i++) {
      const missingCave = [...missing].filter((key) => gameMaterialsCb_place(key) === 'cave');
      const free = gameMaterials_LIST.filter((key) => gameMaterialsCb_can(key, caves) && !own.some((e) => e.key === key));
      const only = caves && missingCave.length > 0 && missingCave.length >= cavePlaces ? missingCave : missing.size >= places ? [...missing] : free;
      const narrowed = free.filter((key) => only.includes(key));
      const from = narrowed.length > 0 ? narrowed : free;
      const key = gameMaterialsCb_draw(from, seed, index, i + 1);
      own.push({ key, place: gameMaterialsCb_place(key), least: 0 });
      missing.delete(key);
      places--;
      if (caves) cavePlaces--;
    }
    plan.set(index, own);
  });
  // The system's least of each, shared by the CBs that have it.
  for (const key of gameMaterials_LIST) {
    const having = [...plan.values()].flatMap((own) => own.filter((e) => e.key === key));
    for (const entry of having) entry.least = Math.ceil((key === 'iron' ? systemLeast.iron : systemLeast.other) / having.length);
  }
  return plan;
}

function gameMaterialsCb_draw(from: readonly GameMaterialsKey[], seed: number, body: number, draw: number): GameMaterialsKey {
  const { rocks } = gameMaterials_CONFIG;
  let pick = gameRandom_below(Math.max(1, from.reduce((sum, key) => sum + rocks[key].frequency, 0)), seed, body, draw, gameRandom_PURPOSE.materials);
  for (const key of from) {
    pick -= rocks[key].frequency;
    if (pick < 0) return key;
  }
  return from[from.length - 1];
}
