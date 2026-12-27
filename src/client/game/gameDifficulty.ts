// @file The difficulty levels and what the easy ones promise: 0 = test (nobody of the crew dies, everything refills), 1 to 3 = low, up to 9.
//
// Test and low (user 2026-12-26, decision 0093): the comm devices and the suit's instruments cannot break, the crew's ship is only lightly damaged
// (gameShipDevices, gameRules_damage), and the crew's robot has at least `gameDifficulty_robotLeast` (renderRobotFirst
// builds it so, gameCrashRobot never takes it away).
import { config_ROBOT_KINDS } from '../../shared/config';
import type { GameRobotKitKind, GameRobotKitSum } from './gameRobotKit';
import type { GameState } from './gameState';

export const gameDifficulty_TEST = 0;
/** The highest level that counts as low. */
const LOW = 3;
const MAX = 9;

/** What the crew's robot has at least: levels of computation and energy systems, all its parts together. */
export interface GameDifficultyRobot {
  computing: number;
  /** The most computing it is built with (0: no limit). */
  computingMost: number;
  battery: number;
  /** How many storages, and the least level of each. */
  storages: number;
  storageLevel: number;
  /** Kinds it has at least one part of. */
  kinds: readonly GameRobotKitKind[];
  /** Built with room to grow in more than one direction. */
  spreads: boolean;
}

const NONE: GameDifficultyRobot = { computing: 0, computingMost: 0, battery: 0, storages: 0, storageLevel: 0, kinds: [], spreads: false };
const EASY: GameDifficultyRobot = { ...NONE, computing: 3, battery: 5 };
/** User 2026-12-27 (decision 0120): intelligence 5, two big storages, one of each part, room to grow more than one way. Level 3 is big: about one storage in eight. */
const TEST: GameDifficultyRobot = { computing: 5, computingMost: 5, battery: 5, storages: 2, storageLevel: 3, kinds: config_ROBOT_KINDS, spreads: true };

/** A whole level within the range; what is no number is 1. */
export function gameDifficulty_clamp(difficulty: number): number {
  return Number.isFinite(difficulty) ? Math.max(gameDifficulty_TEST, Math.min(MAX, Math.floor(difficulty))) : 1;
}

export function gameDifficulty_isLow(state: GameState): boolean {
  return state.header.difficulty <= LOW;
}

/** How much worse than their usual the others think of the crew. */
export function gameDifficulty_dislike(state: GameState): number {
  return Math.max(0, Math.floor((state.header.difficulty - 1) / 2));
}

/** What the crew's robot has at least; zeros: whatever the dice say. */
export function gameDifficulty_robotLeast(difficulty: number): GameDifficultyRobot {
  if (difficulty <= gameDifficulty_TEST) return TEST;
  return difficulty <= LOW ? EASY : NONE;
}

/** Whether a robot with these parts still has what the difficulty promises. */
export function gameDifficulty_robotKeeps(difficulty: number, has: GameRobotKitSum): boolean {
  const least = gameDifficulty_robotLeast(difficulty);
  return has.computing >= least.computing && has.battery >= least.battery && least.kinds.every((kind) => has.kinds.has(kind))
    && has.stores.filter((level) => level >= least.storageLevel).length >= least.storages;
}
