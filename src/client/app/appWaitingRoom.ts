// @file The waiting room behind its dialog: feeds the crew and the coming flight's stars, ship and robot to the renderer (renderWaitingRoom), and has them board and take off. No game runs.
import { crewColors_of } from '../../shared/crewColors';
import type { ProtocolRoomState } from '../../shared/protocol';
import { gameBoomAlone_notes } from '../game/gameBoomAlone';
import { type GameFloraKind, gameFlora_oak } from '../game/gameFlora';
import { gameDifficulty_robotLeast } from '../game/gameDifficulty';
import { gameStoryPlan_num, gameStoryPlan_roll } from '../game/gameStoryPlan';
import { worldSystemRoll_generate } from '../game/worldSystemRoll';
import type { RenderWaitingRoomView } from '../render/renderWaitingRoom';
import { renderWaitingRoom_boardLimit, renderWaitingRoom_close, renderWaitingRoom_draw } from '../render/renderWaitingRoom';
import { renderWaitingRoomLift_takeOff } from '../render/renderWaitingRoomLift';
import { dialogBox_covers } from '../ui/dialogBox';
import { uiText_thing } from '../ui/uiText';
import { appSound_now, appSound_play, appSound_prepare } from './appSound';
import { appStart_crewSeed } from './appStart';

/** The crew waiting; null = not in a waiting room. While `aboard` is set it boards, and no longer changes. */
let shown: Pick<RenderWaitingRoomView, 'starSeed' | 'shipSeed' | 'robotSeed' | 'robotLeast' | 'trees' | 'robotName' | 'shipName' | 'people'> | null = null;
let aboard: (() => void) | null = null;
const NO_DESIGNS = { of: '', shipSeed: 1, robotSeed: 1, trees: [] as GameFloraKind[] };
let designs = NO_DESIGNS;

/** On every crew change while it waits; null when it takes off or this player leaves. */
export function appWaitingRoom_set(crew: ProtocolRoomState | null, myId = ''): void {
  if (aboard) return;
  if (!crew) return appWaitingRoom_close();
  const starSeed = appStart_crewSeed(crew);
  const { shipSeed, robotSeed, trees } = appWaitingRoom_designs(starSeed, crew.difficulty);
  shown = {
    starSeed, shipSeed, robotSeed, robotLeast: gameDifficulty_robotLeast(crew.difficulty), trees, robotName: crew.robotName || uiText_thing('robot'), shipName: uiText_thing('ship'),
    // A saved game's free seats and whoever lost the connection are not in line; the colors follow the crew's order, as in flight.
    people: crew.members.map((m, i) => ({ id: m.id, name: m.name ?? '', color: crewColors_of(i, -1), isYou: m.id === myId, here: m.online && !m.free })).filter((p) => p.here),
  };
}

export function appWaitingRoom_isShown(): boolean {
  return shown !== null;
}

/** Whoever is in line gets into the ship; `done` once the ship has taken off with all in it: time for the fade to black (the ship goes on rising). Returns the most seconds it can take. */
export function appWaitingRoom_board(done: () => void): number {
  aboard = done;
  if (shown) appSound_prepare(gameBoomAlone_notes(shown.starSeed, 'takeOff'));
  return renderWaitingRoom_boardLimit(shown?.people.length ?? 0);
}

/** Gone, boarding or not: its models too (the oaks are only here). */
export function appWaitingRoom_close(): void {
  if (shown) renderWaitingRoom_close();
  shown = aboard = null;
  designs = NO_DESIGNS;
}

/** Draws the waiting room if this browser is in one. */
export function appWaitingRoom_frame(dt: number): boolean {
  if (!shown) return false;
  const gone = renderWaitingRoom_draw({ ...shown, covers: aboard ? { left: 0, right: 0 } : dialogBox_covers('waiting'), boards: aboard !== null }, dt);
  const now = appSound_now();
  if (renderWaitingRoomLift_takeOff() && now !== null) for (const note of gameBoomAlone_notes(shown.starSeed, 'takeOff')) appSound_play(note, now); // the flight's own
  if (gone) aboard?.();
  return true;
}

/** The ship and the robot the coming flight's story gives (same seed, same designs); the trees are Earth's. */
function appWaitingRoom_designs(seed: number, difficulty: number): Omit<typeof designs, 'of'> {
  const of = `${seed}/${difficulty}`;
  if (designs.of !== of) {
    const system = worldSystemRoll_generate(seed);
    const { game } = gameStoryPlan_roll(system, difficulty);
    designs = { of, shipSeed: gameStoryPlan_num(game, 'crewShipSeed') || 1, robotSeed: gameStoryPlan_num(game, 'crewRobotSeed') || 1, trees: [gameFlora_oak()] };
  }
  return designs;
}
