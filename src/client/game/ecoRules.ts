// @file The ecology's numbers (ecoRules.config.json, tuned in the ecology lab): time, score sizes, food webs, start, bodies, habitats, how rooted life and animals live, and what animals put first.
import config from './ecoRules.config.json';

export type EcoRulesConfig = typeof config;
/** [least, most], both included. */
export type EcoRulesRange = number[];

/** The live numbers: the lab changes them in place. */
export const ecoRules_CONFIG: EcoRulesConfig = config;
