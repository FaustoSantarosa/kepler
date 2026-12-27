// @file Fusion and crafting recipes: which things turn into what. Data only; gameRules.ts applies them.
//
// Fusion: two things lying in the same or neighbor cells turn into the results when one is dropped/lands near the other.
// Crafting: tool + component -> result, done by an action (hand key near the component). Tool '' = empty hand.
// Both chains must end: a result never re-creates what made it in a loop that multiplies things.

export interface GameRecipesFusion {
  a: string;
  b: string;
  results: string[];
}

export interface GameRecipesCraft {
  /** What is held in the acting hand ('' = empty hand): a type, or the material of a rock (gameRules_craftOf). */
  tool: string;
  /** The thing near the actor (lying in the world) or held in the other hand. */
  component: string;
  results: string[];
  /** The component is used up (false: e.g. picking fruit leaves the tree). */
  consumesComponent: boolean;
  /** The tool is used up. */
  consumesTool: boolean;
}

export const gameRecipes_FUSIONS: readonly GameRecipesFusion[] = [
  { a: 'wood', b: 'spark', results: ['torch'] },
];

export const gameRecipes_CRAFTS: readonly GameRecipesCraft[] = [
  { tool: 'rock', component: 'wood', results: ['spark'], consumesComponent: false, consumesTool: false },
  { tool: '', component: 'tree', results: ['fruit'], consumesComponent: false, consumesTool: false },
  { tool: 'iron', component: 'lithium', results: ['battery'], consumesComponent: true, consumesTool: true },
  { tool: 'wood', component: 'wood', results: ['beam'], consumesComponent: true, consumesTool: true },
];

export function gameRecipes_fusion(a: string, b: string): GameRecipesFusion | undefined {
  return gameRecipes_FUSIONS.find((f) => (f.a === a && f.b === b) || (f.a === b && f.b === a));
}

/** `tool`, `component`: the names each goes by (its type; a rock's material too). */
export function gameRecipes_craft(tool: readonly string[], component: readonly string[]): GameRecipesCraft | undefined {
  return gameRecipes_CRAFTS.find((c) => tool.includes(c.tool) && component.includes(c.component));
}
