// @file Reads and sets facts for the history's cards: the expression scope of an entity (and its target), values, and assignments that may reach another entity ("body.life", "target.souls").
import { chronicleNames_people, chronicleNames_ship } from './chronicleNames';
import type { StoryExprScope } from './storyExpr';
import { storyExpr_eval, storyExpr_isEntity, storyExpr_parse, storyExpr_truthy } from './storyExpr';
import type { StoryTypesEntity, StoryTypesFact, StoryTypesValue } from './storyTypes';

export type ChronicleScopeRoll = (min: number, max: number) => number;

export function chronicleScope_member(entity: StoryTypesEntity, name: string): StoryTypesFact {
  if (name === 'parent') return entity.parent;
  if (name === 'type') return entity.type;
  if (name === 'id') return entity.id;
  return entity.facts[name] ?? null;
}

export function chronicleScope_make(game: StoryTypesEntity, entity: StoryTypesEntity, target: StoryTypesEntity | null, roll: ChronicleScopeRoll): StoryExprScope {
  return {
    name: (name) => {
      if (name === 'self') return entity;
      if (name === 'game') return game;
      if (name === 'target') return target;
      if (name === 'year') return game.facts.year;
      return chronicleScope_member(entity, name);
    },
    member: chronicleScope_member,
    roll,
    makeName: () => (entity.type === 'mission' ? chronicleNames_ship(Number(game.facts.seed), entity.id) : chronicleNames_people(roll)),
  };
}

export function chronicleScope_eval(text: string, scope: StoryExprScope): StoryTypesFact {
  return storyExpr_eval(storyExpr_parse(text), scope);
}

export function chronicleScope_test(text: string | undefined, scope: StoryExprScope): boolean {
  return !text || storyExpr_truthy(chronicleScope_eval(text, scope));
}

/** A weight or a chance: a number, or an expression with or without "=". */
export function chronicleScope_number(value: number | string, scope: StoryExprScope): number {
  if (typeof value === 'number') return value;
  const made = chronicleScope_eval(value.startsWith('=') ? value.slice(1) : value, scope);
  return typeof made === 'number' ? made : 0;
}

function chronicleScope_value(value: StoryTypesValue, scope: StoryExprScope): StoryTypesFact {
  if (typeof value === 'number') return value;
  if (Array.isArray(value)) return scope.roll(value[0], value[1]);
  return value.startsWith('=') ? chronicleScope_eval(value.slice(1), scope) : value;
}

/** Sets facts in order, each seeing the ones before. */
export function chronicleScope_apply(sets: Record<string, StoryTypesValue> | undefined, entity: StoryTypesEntity, scope: StoryExprScope): void {
  for (const [key, value] of Object.entries(sets ?? {})) {
    const made = chronicleScope_value(value, scope);
    const dot = key.indexOf('.');
    if (dot < 0) {
      entity.facts[key] = made;
      continue;
    }
    const owner = scope.name(key.slice(0, dot));
    if (storyExpr_isEntity(owner)) owner.facts[key.slice(dot + 1)] = made;
  }
}
