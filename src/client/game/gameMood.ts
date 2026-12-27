// @file The game parameters that steer the music (averageActions, currentDanger… 0–100 each): measured from the whole crew, in whole numbers, by the host only.
//
// Every tick gameMood_count adds up keys; every window (gameMusic) gameMood_measure turns that and the state into values.
// Averages move a little toward each window's value (config averageSeconds), so one number each is all they need to keep.
// To add a parameter: a name in gameMood_NAMES, its value in gameMood_measure, its ties in gameMood.config.json.
import { config_TICK_RATE_HZ } from '../../shared/config';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStateThing } from './gameState';
import { gameCrew_is } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_worldCell } from './gameRules';
import type { MusicStateScene } from './musicState';
import { gameWorld_FULL } from './gameWorld';
import { hexGrid_SCALE, hexGrid_distance2 } from './hexGrid';
import { lifeSleep_TUNING } from './lifeSleep';
import { thingTypes_get } from './thingTypes';
import file from './gameMood.config.json';

export const gameMood_CONFIG = file;
export const gameMood_NAMES = [
  'averageActions', 'averageMovement', 'averageTurning', 'averageHealth', 'averageTiredness', 'currentDanger', 'crewDistance', 'recentDiscovery', 'timeOnPlanet', 'shipInSpace', 'synthPlace',
] as const satisfies readonly (keyof typeof file.ties)[];
export type GameMoodValues = Record<(typeof gameMood_NAMES)[number], number>;
/** What happened that the music may remember (musicScore.config.json moments). */
export type GameMoodMoment = 'landing' | 'discovery' | 'danger' | 'reunion' | 'death';

/** What the measuring keeps between windows (in the keyframe with the music). */
export interface GameMood {
  /** This window so far: J/K/L presses, ticks walking on foot and ticks turning with Q/E, all players together. */
  presses: number;
  moving: number;
  turning: number;
  /** The averages and the fading ones, × 100. */
  actions: number;
  movement: number;
  turns: number;
  tiredness: number;
  space: number;
  danger: number;
  discovery: number;
  /** The planet the crew is on and since when (activeTicks). */
  body: number;
  since: number;
  flying: number;
  /** The crew is far apart: coming together is a reunion. */
  apart: number;
}

const ACTIONS = [peerProtocol_KEY.leftHand, peerProtocol_KEY.rightHand, peerProtocol_KEY.jump];
const WALK = peerProtocol_KEY.forward | peerProtocol_KEY.back | peerProtocol_KEY.left | peerProtocol_KEY.right;
const TURN = peerProtocol_KEY.turnLeft | peerProtocol_KEY.turnRight;
const MINUTE = 60 * config_TICK_RATE_HZ;

export function gameMood_new(): GameMood {
  return { presses: 0, moving: 0, turning: 0, actions: 0, movement: 0, turns: 0, tiredness: 0, space: 0, danger: 0, discovery: 10000, body: 0, since: 0, flying: 0, apart: 0 };
}

/** The values of a flight that has just begun: quiet, healthy, everything new. */
export function gameMood_calm(): GameMoodValues {
  return { averageActions: 0, averageMovement: 0, averageTurning: 0, averageHealth: 100, averageTiredness: 0, currentDanger: 0, crewDistance: 0, recentDiscovery: 100, timeOnPlanet: 0, shipInSpace: 0, synthPlace: 0 };
}

/** The instrument of where the crew is: 0 = piano, 100 = synth. Each body has one, rolled from the seed; space has the other one than the body just left. */
export function gameMood_synth(h: GameState['header']): number {
  const synth = gameRandom_below(100, h.seed, h.planetBody, 1, gameRandom_PURPOSE.instrument) < gameMood_CONFIG.instrument.synthPercent;
  return synth !== (h.shipMode !== 0) ? 100 : 0;
}

/** The composition the crew's state asks for: over, hurt while any player's health is low (until it is well above that again), else the usual. */
export function gameMood_scene(state: GameState, now: MusicStateScene): MusicStateScene {
  if (state.header.gameOver) return 'over';
  const { fromPercent, untilPercent } = gameMood_CONFIG.lowHealth;
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (!astro) continue;
    const health = gameMood_percent(astro.health, thingTypes_get(astro.type).maxHealth);
    if (now === 'hurt' ? health < untilPercent : health <= fromPercent) return 'hurt';
  }
  return '';
}

/** Every running tick, before the players' keys are remembered. */
export function gameMood_count(state: GameState, mood: GameMood): void {
  for (const player of state.players.values()) {
    for (const key of ACTIONS) if (player.keys & key && !(player.prevKeys & key)) mood.presses++;
    if (player.keys & WALK && state.things.get(player.thingId)?.holder === 0) mood.moving++; // steering a ship is not walking
    if (player.keys & TURN) mood.turning++;
  }
}

/** Every running tick, after the rules: raises danger and discovery, and says what moments happened. `from`: the tick's first event. */
export function gameMood_watch(state: GameState, mood: GameMood, from: number): GameMoodMoment[] {
  const { danger, discovery } = gameMood_CONFIG;
  const h = state.header;
  const moments: GameMoodMoment[] = [];
  for (const event of state.events.slice(from)) {
    if (event.kind === gameEvents_KIND.damage && gameCrew_is(state.things.get(event.a))) moments.push(...gameMood_alarm(mood, danger.hurt));
    else if (event.kind === gameEvents_KIND.eruption) moments.push(...gameMood_alarm(mood, danger.eruption));
    else if (event.kind === gameEvents_KIND.noOxygen) moments.push(...gameMood_alarm(mood, danger.noOxygen));
    else if (event.kind === gameEvents_KIND.craft) mood.discovery = Math.max(mood.discovery, discovery.craft * 100);
    else if (event.kind === gameEvents_KIND.gameOver) moments.push('death');
    else if (event.kind === gameEvents_KIND.arrival || event.kind === gameEvents_KIND.radio) {
      mood.discovery = Math.max(mood.discovery, (event.kind === gameEvents_KIND.radio ? discovery.radio : discovery.arrival) * 100);
      moments.push('discovery');
    }
  }
  if (mood.flying && !h.shipMode) moments.push('landing');
  mood.flying = h.shipMode;
  if (h.planetBody !== mood.body && !h.shipMode) {
    if (mood.body) mood.discovery = Math.max(mood.discovery, discovery.planet * 100); // not the flight's first planet: that one starts as new
    mood.body = h.planetBody;
    mood.since = h.activeTicks;
  }
  return moments;
}

/** Danger rises at once; passing `dangerFrom` is a moment. */
function gameMood_alarm(mood: GameMood, level: number): GameMoodMoment[] {
  const from = gameMood_CONFIG.moments.dangerFrom * 100;
  const passed = mood.danger < from && level * 100 >= from;
  mood.danger = Math.max(mood.danger, level * 100);
  return passed ? ['danger'] : [];
}

/** At the end of a window of `ticks`: the values, and the moments they bring. Nothing moves while the game stands still. */
export function gameMood_measure(state: GameState, mood: GameMood, ticks: number): { values: GameMoodValues; moments: GameMoodMoment[] } {
  const { full, danger, discovery, moments: limits } = gameMood_CONFIG;
  const crew = [...state.players.values()].map((p) => state.things.get(p.thingId)).filter((t) => t !== undefined);
  const count = Math.max(1, crew.length);
  const still = state.header.paused !== 0 || state.header.gameOver !== 0;
  const moments: GameMoodMoment[] = [];
  if (!still) {
    const presses = Math.floor((mood.presses * MINUTE * 100) / (count * ticks * Math.max(1, full.actionsPerMinute)));
    const moving = Math.floor((mood.moving * 10000) / (count * ticks * Math.max(1, full.movingPercent)));
    const turning = Math.floor((mood.turning * 10000) / (count * ticks * Math.max(1, full.turningPercent)));
    const tired = crew.reduce((sum, t) => sum + Math.floor((t.tired * 100) / lifeSleep_TUNING.full), 0);
    mood.actions = gameMood_average(mood.actions, Math.min(300, presses), ticks);
    mood.movement = gameMood_average(mood.movement, Math.min(100, moving), ticks);
    mood.turns = gameMood_average(mood.turns, Math.min(100, turning), ticks);
    mood.tiredness = gameMood_average(mood.tiredness, Math.floor(tired / count), ticks);
    mood.space = gameMood_average(mood.space, state.header.shipMode ? 100 : 0, ticks);
    mood.presses = mood.moving = mood.turning = 0;
    mood.danger = Math.max(0, mood.danger - Math.floor((danger.fadePerSecond * 100 * ticks) / config_TICK_RATE_HZ));
    mood.discovery = Math.max(0, mood.discovery - Math.floor((discovery.fadePerMinute * 100 * ticks) / MINUTE));
    moments.push(...gameMood_alarm(mood, gameMood_threat(state, crew)));
  }
  const distance = gameMood_distance(state, crew);
  if (distance >= limits.apartFrom) mood.apart = 1;
  else if (mood.apart && distance <= limits.togetherFrom) {
    mood.apart = 0;
    moments.push('reunion');
  }
  const health = crew.reduce((sum, t) => sum + gameMood_percent(t.health, thingTypes_get(t.type).maxHealth), 0);
  const values: GameMoodValues = {
    averageActions: gameMood_whole(mood.actions), averageMovement: gameMood_whole(mood.movement), averageTurning: gameMood_whole(mood.turns), averageHealth: Math.floor(health / count),
    averageTiredness: gameMood_whole(mood.tiredness), currentDanger: gameMood_whole(mood.danger), crewDistance: distance,
    recentDiscovery: gameMood_whole(mood.discovery), timeOnPlanet: gameMood_percent(state.header.activeTicks - mood.since, full.minutesOnPlanet * MINUTE),
    shipInSpace: gameMood_whole(mood.space), synthPlace: gameMood_synth(state.header),
  };
  return { values, moments };
}

/** The worst danger that lasts (0–100): a player low on air or health or with a broken suit, a storm, a core about to explode. */
function gameMood_threat(state: GameState, crew: GameStateThing[]): number {
  const { danger } = gameMood_CONFIG;
  const h = state.header;
  let worst = h.storm > 0 ? danger.storm : 0;
  if (h.doomBody > 0) worst = Math.max(worst, 100 - gameMood_percent(h.doomTick - h.activeTicks, danger.doomMinutes * MINUTE));
  for (const astro of crew) {
    const suit = state.suits.get(astro.id);
    worst = Math.max(worst, 100 - gameMood_percent(gameMood_percent(astro.health, thingTypes_get(astro.type).maxHealth), danger.lowHealthPercent));
    if (!suit) continue;
    if (suit.immobile) worst = Math.max(worst, danger.noOxygen);
    if (suit.helmetOn) worst = Math.max(worst, 100 - gameMood_percent(gameMood_percent(suit.oxygen, gameWorld_FULL.oxygen), danger.lowOxygenPercent));
  }
  return worst;
}

/** How far the players are from each other, on average: 0 together … 100 a sixth of the way round the planet or more, or on another one. */
function gameMood_distance(state: GameState, crew: GameStateThing[]): number {
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < crew.length; i++) {
    for (let j = i + 1; j < crew.length; j++) {
      pairs++;
      const [a, b] = [crew[i], crew[j]];
      const grid = state.worlds.get(a.body)?.grid;
      if (a.body !== b.body || !grid) sum += 100;
      else if (a.holder === 0 || a.holder !== b.holder) {
        const chord = Math.floor(Math.sqrt(hexGrid_distance2(grid, gameRules_worldCell(state, a), gameRules_worldCell(state, b))) * 256);
        sum += gameMood_percent(chord, Math.floor((hexGrid_SCALE * gameMood_CONFIG.full.distancePercent) / 100));
      }
    }
  }
  return pairs ? Math.floor(sum / pairs) : 0;
}

/** Moves an average (× 100) toward this window's value. */
function gameMood_average(average: number, value: number, ticks: number): number {
  const all = Math.max(ticks, gameMood_CONFIG.averageSeconds * config_TICK_RATE_HZ);
  return average + Math.trunc(((value * 100 - average) * ticks) / all);
}

function gameMood_whole(hundredths: number): number {
  return Math.max(0, Math.min(100, Math.round(hundredths / 100)));
}

function gameMood_percent(value: number, full: number): number {
  return Math.max(0, Math.min(100, Math.floor((value * 100) / Math.max(1, full))));
}
