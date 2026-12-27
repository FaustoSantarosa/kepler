// @file Who explains how the life of a CB works (user 2026-12-27, decision 0107), after everyone who tells the history: books left by peoples of myths and early science, and the robots of peoples with science and of other missions. The facts are the ecosystem's own species (lifeNature); the words are chronicleCycle's.
import type { ChronicleTypesConfig, ChronicleTypesCycle, ChronicleTypesRun } from '../story/chronicleTypes';
import { storyExpr_isEntity } from '../story/storyExpr';
import type { StoryTypesEntity } from '../story/storyTypes';
import { ecoMatter_LIST, ecoMatter_state } from './ecoMatter';
import type { EcoSpecies } from './ecoSpecies';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { lifeNature_of, lifeNature_species } from './lifeNature';
import type { WorldSystem } from './worldSystem';

/** Adds them to the end of the history's tellers, so that the others keep their places (saves count on them). */
export function gameCycle_add(config: ChronicleTypesConfig, system: WorldSystem, run: ChronicleTypesRun): void {
  for (const who of run.entities) {
    const { facts } = who;
    const body = facts.body;
    if (!storyExpr_isEntity(body ?? null)) continue;
    const at = body as StoryTypesEntity;
    const tech = who.type === 'mission' ? 2 : Number(facts.tech) || 0;
    if (tech === 2 ? !gameCycle_robot(who) : who.type !== 'people' || gameRandom_below(100, run.seed, who.id, 7778, gameRandom_PURPOSE.chronicleTell) >= config.books.cycle[tech]) continue;
    const cycle = gameCycle_of(system, run, at);
    if (cycle) run.tellers.push({ kind: tech === 2 ? 'lesson' : 'treatise', temper: 'recording', who, body: at, tech, knows: [], cycle });
  }
}

/** Whether a robot of theirs stands there and would explain anything. Alien robots stand only on their people's first CB (gameAliens). */
function gameCycle_robot({ type, facts }: StoryTypesEntity): boolean {
  if (type === 'people') return !facts.gone && facts.origin === 'native' && Number(facts.robots) > 0;
  return type === 'mission' && !!facts.landed && Number(facts.robot) > 0 && !facts.destroyer && facts.rmind !== 'bad';
}

/** The food chain of a CB's biggest web, on dry land if there is one: a rooted species, one that eats it, one that eats that one (null: no life). */
function gameCycle_of(system: WorldSystem, run: ChronicleTypesRun, body: StoryTypesEntity): ChronicleTypesCycle | null {
  const index = Number(body.facts.bodyIndex);
  const all = lifeNature_of(system, index);
  const land = all.filter((s) => s.zone === 0 && !s.wet);
  const [first] = land.length ? land : all;
  if (!first) return null;
  const web = all.filter((s) => s.web === first.web);
  const gameCycle_prey = (s: EcoSpecies | undefined): EcoSpecies | undefined => web.find((o) => s && o.step === s.step - 1 && s.eats[o.id]);
  const hunter = web.find((s) => s.step === 2);
  const grazer = gameCycle_prey(hunter);
  const plant = gameCycle_prey(grazer);
  if (!hunter || !grazer || !plant) return null;
  const chain = [plant, grazer, hunter];
  const names = lifeNature_species(system).filter((s) => s.home === index);
  const lost = new Set(run.events.filter((e) => e.card === 'speciesLost' && e.body === body).map((e) => String(e.then.lost)));
  const steps = chain.map((s) => {
    const name = names.find((n) => n.nature === s.id)?.name ?? '';
    // A species that became a people goes by the people's name.
    const people = run.entities.find((e) => e.type === 'people' && e.facts.origin === 'native' && e.facts.body === body && e.facts.species === s.id) ?? null;
    const units = s.body.map((n, i): [string, number] => [ecoMatter_LIST[i], n]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    // What its eater keeps of it; nobody of the chain eats the last one.
    const eater = chain[s.step + 1];
    const main = eater ? s.body.findIndex((n, i) => n > 0 && eater.diet[i]) : s.body.indexOf(Math.max(...s.body));
    return { name: people ? String(people.facts.name) : name, people, main: ecoMatter_LIST[main], body: units, lost: people ? !!people.facts.gone : lost.has(name) };
  });
  for (const by of [1, 2] as const) {
    const left = chain[by - 1].body.findIndex((n, i) => n > 0 && !chain[by].diet[i]);
    if (left >= 0) return { steps, waste: { by, matter: ecoMatter_LIST[left], gas: ecoMatter_state(left) === 'gas' } };
  }
  return { steps, waste: null };
}
