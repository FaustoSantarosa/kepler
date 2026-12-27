// @file The societies of the history as the simulation has to have them (decision 0087): after each year of cards, who is on which CB, how many, and what they know and have; the difference with what the simulation has is what it is told to do (arrive, leave, lose some, change).
import type { ChronicleTypesRun } from '../story/chronicleTypes';
import { storyExpr_isEntity } from '../story/storyExpr';
import type { StoryTypesEntity } from '../story/storyTypes';
import type { EcoFolk, EcoFolkTraits } from './ecoFolk';
import type { WorldBodyGameAir } from './worldBodyGame';

/** What the history does to one CB in a year. */
export type GamePastFolkAct =
  | { t: 'air'; air: WorldBodyGameAir }
  /** Something falls or breaks out: nobody is left on that share of the surface. */
  | { t: 'strike'; percent: number }
  /** A share of all life is killed, or the weakest species gets a few more. */
  | { t: 'kill'; percent: number }
  | { t: 'save'; count: number }
  /** One of its species turns out to be a people. */
  | { t: 'wake'; species: number; folk: EcoFolk }
  /** `lived`: years they have been away from where they were born. */
  | { t: 'arrive'; folk: EcoFolk; count: number; lived: number }
  | { t: 'change'; key: number; traits: EcoFolkTraits }
  /** `count` of every `of`; away = they leave alive. */
  | { t: 'cull'; key: number; count: number; of: number; away: boolean };

export interface GamePastFolk {
  folk: EcoFolk;
  body: number;
  count: number;
  /** Its species there, when it is a native people. */
  species: number;
  lived: number;
}

/** Ship health (%) from which a crew can still live inside it. */
const SHIP_HOLDS = 50;
/** Kinds a robot has to have bonded with for the animals to let it be. */
const TAME = 3;

/** Every society alive somewhere, as the history has it now. */
export function gamePastFolk_list(run: ChronicleTypesRun): GamePastFolk[] {
  const out: GamePastFolk[] = [];
  const year = Number(run.game.facts.year);
  for (const e of run.entities) {
    const f = e.facts;
    const at = f.body ?? null;
    if ((e.type !== 'people' && e.type !== 'mission') || f.gone || !storyExpr_isEntity(at) || (e.type === 'mission' && !f.landed)) continue;
    const body = Number(at.facts.bodyIndex);
    if (e.type === 'people') {
      const native = f.origin === 'native';
      const folk: EcoFolk = { key: e.id * 2, kind: native ? 'native' : 'alien', air: String(f.air) as WorldBodyGameAir, tech: Math.min(2, Number(f.tech) || 0), shelter: f.sheltered ? 1 : 0, tame: 0 };
      if (Number(f.souls) > 0) out.push({ folk, body, count: Number(f.souls), species: native ? Number(f.species) : -1, lived: 0 });
      continue;
    }
    const lived = year - Number(f.first ?? year);
    const shelter = gamePastFolk_safe(e, at) ? 1 : 0;
    const gamePastFolk_add = (robot: number, count: number, tame: boolean): void => {
      if (count > 0) out.push({ folk: { key: e.id * 2 + robot, kind: robot ? 'robot' : 'human', air: 'oxygen', tech: 2, shelter, tame: tame ? 1 : 0 }, body, count, species: -1, lived });
    };
    gamePastFolk_add(0, Number(f.astronauts), !!f.adopted);
    gamePastFolk_add(1, Number(f.robot), Number(f.bonds) >= TAME);
  }
  return out;
}

/** Whether astronauts have somewhere to breathe: the CB itself or its caves, their dome, a ship that still holds. */
function gamePastFolk_safe(mission: StoryTypesEntity, body: StoryTypesEntity): boolean {
  return !!body.facts.habitable || !!mission.facts.camp || Number(mission.facts.ship) >= SHIP_HOLDS;
}

/** What takes the societies from `was` (by key) to what they are now, by body. */
export function gamePastFolk_acts(was: ReadonlyMap<number, GamePastFolk>, now: readonly GamePastFolk[], run: ChronicleTypesRun, add: (body: number, act: GamePastFolkAct) => void): void {
  const left = new Map(now.map((n) => [n.folk.key, n]));
  for (const [key, old] of was) {
    const next = left.get(key);
    if (next?.body === old.body) continue;
    // Dead by the hand of the history (a war), or alive and gone.
    const { facts } = run.entities[key >> 1];
    const dead = !facts.gone && (key & 1 ? !facts.robot : facts.souls === 0 || facts.astronauts === 0);
    if (old.count > 0) add(old.body, { t: 'cull', key, count: 1, of: 1, away: !dead });
  }
  for (const n of now) {
    const old = was.get(n.folk.key);
    if (old?.body !== n.body) add(n.body, n.species >= 0 ? { t: 'wake', species: n.species, folk: n.folk } : { t: 'arrive', folk: n.folk, count: n.count, lived: n.lived });
    else {
      if (n.count < old.count) add(n.body, { t: 'cull', key: n.folk.key, count: old.count - n.count, of: old.count, away: false });
      if (n.count > old.count) add(n.body, { t: 'arrive', folk: n.folk, count: n.count - old.count, lived: n.lived });
      const { tech, shelter, tame } = n.folk;
      if (tech !== old.folk.tech || shelter !== old.folk.shelter || tame !== old.folk.tame) add(n.body, { t: 'change', key: n.folk.key, traits: { tech, shelter, tame } });
    }
  }
}
