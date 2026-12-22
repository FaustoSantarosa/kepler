// @file The story graph's data: the config (stages, dice nodes, options) and what a run of it produces (entities, trace).
//
// A game is created by rolling the nodes one by one, in list order (dev/story/README.md). The world comes first and is
// the game's own (worldSystem, worldBody): it enters the run as entities with facts (StoryTypesWorld), and `world`
// nodes only describe what it gives. Every other node is a die: it runs once for the game or once per entity of its
// scope (each planet, each species…), and what it decides (facts, new entities) opens or closes later rolls through
// their `when` conditions and expressions.

/** A value in the config: a number, a [min, max] range rolled, a string literal, or an expression when it starts with "=". */
export type StoryTypesValue = number | [number, number] | string;

export interface StoryTypesStage {
  key: string;
  label: string;
  color: string;
}

export interface StoryTypesOption {
  key: string;
  label?: string;
  /** Integer weight, or an expression ("= 10 * game.difficulty"). 0 or a false `when` = never picked. */
  weight: number | string;
  when?: string;
  /** Facts set when this option is picked (on the node's entity; "game.x" / "parent.x" set elsewhere). */
  sets?: Record<string, StoryTypesValue>;
  note?: string;
}

/** world: no die, the facts the game's world gives (listed in `provides`). */
export type StoryTypesKind = 'choice' | 'value' | 'spawn' | 'pick' | 'world';

/** built: in the game today; agreed: decided by the user, not built; proposed: Claude's idea, waiting for the user. */
export type StoryTypesStatus = 'built' | 'agreed' | 'proposed';

export interface StoryTypesNode {
  key: string;
  label: string;
  stage: string;
  /** "game", an entity type (star, planet, moon, species, visit, crew…) or "body" (planet or moon). */
  scope: string;
  kind: StoryTypesKind;
  /** Off = skipped (its facts stay unset): try a branch with and without it. */
  enabled: boolean;
  status: StoryTypesStatus;
  /** The node runs for an entity only when this holds. */
  when?: string;
  note?: string;
  /** Where it comes from: a file, an assumption number, a note section. */
  source?: string;
  /** choice: the fact holding the picked option's key (default: the node key). pick: the fact holding the picked entity. */
  fact?: string;
  options?: StoryTypesOption[];
  /** value: facts to compute, in order. */
  sets?: Record<string, StoryTypesValue>;
  /** spawn: the type of the new entities, how many (or one per `forEach` entity passing `where`), percent chance each. */
  creates?: string;
  count?: StoryTypesValue;
  forEach?: string;
  where?: string;
  chance?: StoryTypesValue;
  /** pick: the entity type to pick from, the filter (`target.` is the candidate), and an optional weight expression. */
  from?: string;
  weight?: string;
  /** world: fact → where the game takes it from (shown in the lab). */
  provides?: Record<string, string>;
  /** Lab only: where the card sits in the graph (absent = automatic layout). */
  pos?: [number, number];
}

/** One body (or sun) of the game's world, in the game's system order. */
export interface StoryTypesWorldEntity {
  type: string;
  /** Index in the world list of what it orbits (-1: none). */
  parent: number;
  facts: Record<string, number | string>;
}

/** The world the game generated, the run's first entities (before any die). */
export interface StoryTypesWorld {
  entities: StoryTypesWorldEntity[];
  /** Game facts: numbers and texts, or `{ entity }` = an index in `entities` (the landing planet). */
  game: Record<string, number | string | { entity: number }>;
}

export interface StoryTypesConfig {
  version: number;
  note?: string;
  stages: StoryTypesStage[];
  nodes: StoryTypesNode[];
}

/** A fact's value: a number (booleans are 0/1), a string, another entity, or unset. */
export type StoryTypesFact = number | string | StoryTypesEntity | null;

export interface StoryTypesEntity {
  id: number;
  type: string;
  parent: StoryTypesEntity | null;
  target: StoryTypesEntity | null;
  facts: Record<string, StoryTypesFact>;
}

/** What one node did for one entity. */
export interface StoryTypesStep {
  node: string;
  entity: number;
  /** choice: option key; value: "set"; spawn: "+N"; pick: picked entity id; world: "world"; or "skip" (when false), "off" (disabled), "none" (nothing to pick). */
  outcome: string;
  /** Options that were possible, with their effective weights (choice only). */
  weights?: Record<string, number>;
  error?: string;
}

export interface StoryTypesRun {
  seed: number;
  difficulty: number;
  entities: StoryTypesEntity[];
  game: StoryTypesEntity;
  steps: StoryTypesStep[];
  errors: string[];
}
