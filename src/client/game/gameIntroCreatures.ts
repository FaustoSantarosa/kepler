// @file Every creature on the CB of arrival, one line each, for the test readout beside the robot's introduction (?info): species and peoples, other missions' astronauts, robots; how clever each is, what it eats, its science. English only, as all of ?info.
import { ecoMatter_LIST } from './ecoMatter';
import { gameCast_ALIEN } from './gameCast';
import { gameColony_GROUP } from './gameColony';
import { gamePast_chronicle } from './gamePast';
import { gameRobotKit_group, gameRobotKit_isRobot, gameRobotKit_of } from './gameRobotKit';
import type { GameState, GameStateThing } from './gameState';
import { lifeNature_of } from './lifeNature';
import { lifeRelations_species } from './lifeRelations';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeSpecies_moves } from './lifeSpecies';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';

export function gameIntroCreatures_lines(state: GameState): string[] {
  const species = new Map<LifeSpeciesDef, number>();
  const people = new Map<number, number>();
  const robots: GameStateThing[] = [];
  for (const thing of state.things.values()) {
    if (thing.body !== state.here || thing.health <= 0) continue;
    const known = thingTypes_isGenerated(thing.type) ? lifeRelations_species(state, thing) : undefined;
    if (known) species.set(known, (species.get(known) ?? 0) + 1);
    else if (gameRobotKit_isRobot(thing)) robots.push(thing);
    else if (thingTypes_get(thing.type).key === 'astronaut') people.set(thing.species, (people.get(thing.species) ?? 0) + 1);
  }
  // The cleverest first, rooted life last.
  const sorted = [...species].sort(([a], [b]) => Number(a.tied) - Number(b.tied) || b.intelligence - a.intelligence || a.index - b.index);
  const lines = [
    ...[...people].map(([group, n]) => `astronauts, ${gameIntroCreatures_who(state, group)} ×${n} · intelligence 3 · eats all · science: spaceflight`),
    ...robots.map((robot) => gameIntroCreatures_robot(state, robot)),
    ...sorted.map(([s, n]) => gameIntroCreatures_species(state, s, n)),
  ];
  return [`${species.size} species, ${people.size} crews, ${robots.length} robots here`, ...lines];
}

function gameIntroCreatures_species(state: GameState, s: LifeSpeciesDef, n: number): string {
  const eco = s.nature === undefined ? undefined : lifeNature_of(state.system, s.home)[s.nature];
  const matter = eco ? ` (${ecoMatter_LIST.filter((_, i) => eco.diet[i]).join(', ')})` : '';
  const from = s.home === state.planet.bodyIndex ? '' : `, from body ${s.home}`;
  return `${s.name} ×${n}, ${lifeSpecies_moves(s)}${from} · intelligence ${s.intelligence} · eats ${s.diet}${matter} · science: ${gameIntroCreatures_science(state, s)}`;
}

/** What the most advanced society of a species knows, as the history left it. */
function gameIntroCreatures_science(state: GameState, s: LifeSpeciesDef): string {
  const { entities } = gamePast_chronicle(state.system, state.past);
  const facts = (s.societies ?? []).map((id) => entities[id]?.facts ?? {});
  if (facts.some((f) => f.flies)) return 'spaceflight';
  const tech = Math.max(0, ...facts.map((f) => Number(f.tech) || 0));
  return tech >= 2 ? 'computation' : facts.some((f) => f.helio) ? 'astronomy' : tech === 1 ? 'reason' : 'none';
}

function gameIntroCreatures_robot(state: GameState, robot: GameStateThing): string {
  const kit = gameRobotKit_of(state, robot);
  return `robot, ${gameIntroCreatures_who(state, gameRobotKit_group(robot))} · computing ${kit.computing} · battery ${Math.max(0, robot.charge)} of ${kit.battery} · parts: ${[...kit.kinds].join(', ') || 'none'}`;
}

/** Whose a group is (thing.species of astronauts and robots). */
function gameIntroCreatures_who(state: GameState, group: number): string {
  if (group === 0) return 'your crew';
  if (group === gameColony_GROUP.colony) return 'the colony';
  if (group === gameColony_GROUP.newCrew) return 'a new crew';
  if (group >= gameCast_ALIEN) return `the ${state.species[group - gameCast_ALIEN]?.name ?? 'aliens'}`;
  return `stranded crew ${group - gameColony_GROUP.otherCrew + 1}`;
}
