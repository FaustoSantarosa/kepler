// @file One second of play as a line of numbers, for the ?log test flag (appLog): how smooth it was, what it cost and where the player was.
import type { GameState } from '../game/gameState';
import { gameShip_isAboard } from '../game/gameShip';
import { gameState_SLOT } from '../game/gameState';
import { renderLog_memory } from '../render/renderLog';
import { renderQuality_scale } from '../render/renderQuality';
import { renderWeatherFall_LAST } from '../render/renderWeatherFall';

/** The columns of appLogRow_of, in order. ms = milliseconds of one frame (average, then the worst). */
export const appLogRow_SECOND = [
  't', 'tick', 'frames', 'missed', 'longestMs', 'tickMs', 'tickMax', 'viewMs', 'viewMax', 'hudMs', 'hudMax', 'inkMs', 'inkMax', 'gpuMs',
  'uploadKB', 'made', 'calls', 'scale', 'width', 'height', 'geometries', 'textures', 'programs', 'heapMB', 'things', 'body', 'cell', 'layer', 'drops', 'flakes', 'curtains', 'keys',
] as const;
/** The columns of each frame kept with a miss or a mark (appLog_frame). `gap` = the wait before the frame. */
export const appLogRow_FRAME = ['gap', 'tickMs', 'viewMs', 'hudMs', 'inkMs', 'hudPainted', 'uploadKB', 'uploads', 'made', 'calls', 'moved', 'turned'] as const;

export function appLogRow_of(state: GameState, me: string, t: number, second: { frames: number[]; list: number[][]; missed: number; gpu: number[] }): number[] {
  const column = (name: (typeof appLogRow_FRAME)[number]) => second.list.map((row) => row[appLogRow_FRAME.indexOf(name)]);
  const appLogRow_average = (list: number[]) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 100) / 100 : -1);
  const appLogRow_most = (list: number[]) => Math.max(0, ...list);
  const both = (name: (typeof appLogRow_FRAME)[number]) => [appLogRow_average(column(name)), appLogRow_most(column(name))];
  const memory = renderLog_memory();
  const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
  const player = state.players.get(me);
  const mine = state.things.get(player?.thingId ?? 0);
  const fall = renderWeatherFall_LAST;
  return [
    t, state.header.tick, second.frames.length, second.missed, Math.round(appLogRow_most(second.frames) * 10) / 10,
    ...both('tickMs'), ...both('viewMs'), ...both('hudMs'), ...both('inkMs'), appLogRow_average(second.gpu),
    appLogRow_average(column('uploadKB')), column('made').reduce((a, b) => a + b, 0), appLogRow_average(column('calls')), renderQuality_scale(), memory.width, memory.height,
    memory.geometries, memory.textures, memory.programs, Math.round(heap / 1048576), state.things.size, state.planet.bodyIndex, mine?.cell ?? -1, mine?.layer ?? -1,
    fall.drops, fall.flakes, fall.curtains, player?.keys ?? 0,
  ];
}

/** Where the player is, in words: "body 2 ground", "body 2 cave", "body 2 aboard", "space", "warp". */
export function appLogRow_place(state: GameState, me: string): string {
  const h = state.header;
  const mine = state.things.get(state.players.get(me)?.thingId ?? 0);
  const aboard = !!mine && mine.holder !== 0 && mine.slot === gameState_SLOT.aboard;
  if (h.shipMode === 1 && mine && gameShip_isAboard(state, mine)) return h.shipWarp > 0 ? 'warp' : 'space';
  return `body ${state.planet.bodyIndex} ${aboard ? 'aboard' : state.cave && mine?.layer === 0 ? 'cave' : 'ground'}`;
}
