// @file Who leads the crew on (user 2026-12-27, decision 0125): at every landing somebody's notes lie near the ship and point to another CB, best one where a people lives, and each living people wants a material that its own CB lacks. A last roll, after the history is told: they are added to the end of its tellers, so the others keep their places (saves count on them).
import type { ChronicleTypesRun } from '../story/chronicleTypes';
import type { StoryTypesEntity, StoryTypesFact } from '../story/storyTypes';
import type { GameMaterialsKey } from './gameMaterials';
import { gameMaterials_LIST } from './gameMaterials';
import { gameMaterialsCb_of } from './gameMaterialsCb';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import type { WorldSystem } from './worldSystem';

/** Whose notes, by weight: the traveler from another star first; children, lovers and pilgrims only from a CB with a people. */
const AUTHORS: readonly [string, number][] = [['visitor', 45], ['probe', 20], ['child', 14], ['lover', 11], ['pilgrim', 10]];
const ALONE: readonly string[] = ['visitor', 'probe'];
/** Most materials the notes name. */
const NAMED = 3;
/** Asked for first: what a dome needs and is hardest to find. */
const WANTED: readonly GameMaterialsKey[] = ['uranium', 'lithium', 'nickel', 'sulfur', 'sodium', 'silicon', 'carbon', 'copper', 'iron'];

/** What weapons a people has, by its magic, its legends and its technology. */
export function gameClue_weapons(facts: Record<string, StoryTypesFact>): ('axe' | 'sword' | 'lance' | 'blaster' | 'saber' | 'staff')[] {
  if (facts.magic) return ['staff'];
  if (facts.sword) return ['sword'];
  const tech = Number(facts.tech) || 0;
  return tech >= 2 || facts.blades ? ['blaster', 'saber'] : tech === 1 ? ['sword', 'lance'] : ['axe', 'lance'];
}

export function gameClue_add(system: WorldSystem, run: ChronicleTypesRun): void {
  const gameClue_dice = (n: number, salt: number): number => gameRandom_below(n, run.seed, salt, 7900, gameRandom_PURPOSE.chronicleTell);
  const bodies = run.entities.filter((e) => (e.type === 'planet' || e.type === 'moon') && system.values[Number(e.facts.bodyIndex)]);
  const here = bodies.find((e) => e.facts.bodyIndex === system.landing);
  const gameClue_ores = (body: StoryTypesEntity): GameMaterialsKey[] => gameMaterialsCb_of(system, Number(body.facts.bodyIndex)).map((e) => e.key);
  const alive = run.entities.filter((e) => e.type === 'people' && !e.facts.gone && Number(e.facts.souls) > 0 && bodies.includes(e.facts.body as StoryTypesEntity));
  if (here) {
    const own = gameClue_ores(here);
    const gameClue_new = (body: StoryTypesEntity): GameMaterialsKey[] => WANTED.filter((key) => !own.includes(key) && gameClue_ores(body).includes(key));
    const gameClue_most = <T>(list: readonly T[], worth: (item: T) => number): T | undefined => list.reduce<T | undefined>((best, item) => (best === undefined || worth(item) > worth(best) ? item : best), undefined);
    const people = gameClue_most(alive.filter((p) => p.facts.body !== here), (p) => gameClue_new(p.facts.body as StoryTypesEntity).length * 2 + Number(p.facts.tech) + (p.facts.giant ? 3 : 0));
    const aim = (people?.facts.body as StoryTypesEntity | undefined) ?? gameClue_most(bodies.filter((b) => b !== here), (b) => gameClue_new(b).length);
    if (aim) {
      const authors = AUTHORS.filter(([key]) => people || ALONE.includes(key));
      let roll = gameClue_dice(authors.reduce((sum, [, weight]) => sum + weight, 0), 1);
      const [author] = authors.find(([, weight]) => (roll -= weight) < 0)!;
      const who = people && !ALONE.includes(author) ? people : run.game;
      run.tellers.push({ kind: 'clue', temper: 'recording', who, body: here, tech: 1, knows: [], clue: { author, aim, people: people ?? null, ores: gameClue_new(aim).slice(0, NAMED) } });
    }
  }
  for (const who of alive) {
    const body = who.facts.body as StoryTypesEntity;
    const lacks = gameMaterials_LIST.filter((key) => !gameClue_ores(body).includes(key));
    if (!lacks.length) continue;
    const tech = Number(who.facts.tech) || 0;
    const gifts = gameClue_weapons(who.facts);
    run.tellers.push({ kind: 'errand', temper: 'errand', who, body, tech, knows: [], errand: { ore: lacks[gameClue_dice(lacks.length, who.id + 10)], gift: gifts[gameClue_dice(gifts.length, who.id + 5000)] } });
  }
}
