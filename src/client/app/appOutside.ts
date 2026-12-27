// @file The sounds outside: what happens near this browser's player, played on the next hit of the score's grid, softer with distance; and the drones of the wind and the warp. Each player hears their own.
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import type { GameBoomCause } from '../game/gameBoom';
import { gameBoom_CONFIG, gameBoom_exists, gameBoom_of, gameBoom_volume } from '../game/gameBoom';
import { gameCave_LAYER } from '../game/gameCave';
import type { GameDroneName, GameDroneSound } from '../game/gameDrone';
import { gameDrone_warp, gameDrone_wind } from '../game/gameDrone';
import { gameEvents_KIND } from '../game/gameEvents';
import { gameMusic_barTime } from '../game/gameMusic';
import { gameRules_worldCell } from '../game/gameRules';
import { gameShip_PHRASE, gameShip_isAboard } from '../game/gameShip';
import { gameShipWarp_CONFIG } from '../game/gameShipWarp';
import type { GameState, GameStateThing } from '../game/gameState';
import { gameState_playerThing, gameState_skyTick } from '../game/gameState';
import type { LifeSoundMaker } from '../game/lifeSound';
import { lifeSound_CONFIG, lifeSound_broke, lifeSound_heard, lifeSound_hit, lifeSound_of, lifeSound_struck } from '../game/lifeSound';
import type { MusicGridSound } from '../game/musicGrid';
import type { MusicState } from '../game/musicState';
import { musicGrid_next, musicGrid_notes, musicGrid_time } from '../game/musicGrid';
import { renderThingsDoorway_takeLandings } from '../render/renderThingsDoorway';
import { appAlarmSound_flares, appAlarmSound_heart } from './appAlarmSound';
import { appFlight_myId } from './appFlight';
import { appMusic_clock } from './appMusic';
import { appSound_drone, appSound_now, appSound_play } from './appSound';
import { appVoiceMix_cellsApart } from './appVoiceMix';
import { appWeather_struck, appWeather_wind } from './appWeather';

/** `boom`: one of the world's big sounds, which no crowd of creatures silences. */
type Heard = { maker: LifeSoundMaker; boom: GameBoomCause | null; volume: number; sound: (score: MusicState) => MusicGridSound; /** The hit it belongs to (audio time), when known. */ at?: number | null };

/** Sounds already on a coming hit: each maker sounds once per hit. */
let taken: { when: number; maker: LifeSoundMaker; boom: GameBoomCause | null }[] = [];
/** A hit chosen a moment ago may have moved this much with the tempo (ms). */
const MOVED = 40;
/** The last of each big sound. */
const rests = new Map<GameBoomCause, { until: number; volume: number }>();
/** The last frame's sky tick and warp: what changed since then sounds (nothing on a flight's first frame). */
let seen: { sky: number; warp: number } | null = null;
/** The warp under way, or just over: when it is heard to end (audio time), and whether its arrival has sounded. */
let arrival: { at: number; rung: boolean } | null = null;
/** Arrivals are handed to the player this long (seconds) before they sound: the bar they fall on is composed by then, so its key is known. */
const SOON = 0.15;
/** Later than this, it is left out. */
const TOO_LATE = 0.3;

/** Each frame, with the events since the last one. */
export function appOutside_frame(state: GameState, events: PeerProtocolEvent[]): void {
  const me = gameState_playerThing(state, appFlight_myId());
  if (!me) return;
  const flying = state.header.shipMode !== 0 && gameShip_isAboard(state, me);
  const cell = gameRules_worldCell(state, me);
  // Until the music starts (the first player out of the ship), nothing that plays its notes all the time is heard: it would seem to be the music.
  const started = state.header.musicStart !== 0;
  const heard: Heard[] = [];
  const appOutside_boom = (cause: GameBoomCause, volume: number): void => void (gameBoom_exists(state.header.seed, cause) && heard.push({ maker: cause, boom: cause, volume, sound: () => gameBoom_of(state.header.seed, cause) }));
  const appOutside_boomAt = (cause: GameBoomCause, at: number): void => appOutside_boom(cause, gameBoom_volume(cause, appVoiceMix_cellsApart(state, cell, at)));
  const appOutside_ship = (cause: GameBoomCause, ship: GameStateThing | undefined): void => {
    if (flying) appOutside_boom(cause, ship && me.holder === ship.id ? 100 : 0);
    else if (ship && ship.body === me.body) appOutside_boomAt(cause, ship.cell);
  };

  for (const event of events) {
    const K = gameEvents_KIND;
    if (event.kind === K.say && event.b === gameShip_PHRASE.landed) appOutside_ship('touchdown', state.things.get(event.a));
    else if (event.kind === K.say && event.b === gameShip_PHRASE.takeOff) appOutside_ship('takeOff', state.things.get(event.a));
    else if (event.kind === K.arrival) appOutside_ship('touchdown', state.things.get(event.a));
    else if (event.kind === K.eruption && event.b === me.body && !flying) appOutside_boomAt('eruption', event.a);
    else if (event.kind === K.explosion && (flying || event.a === me.body - 1)) appOutside_boom('explosion', 100);
    else if (!flying && started) {
      const hit = lifeSound_struck(state, event);
      const broke = !!hit && lifeSound_broke(event, events);
      if (hit) heard.push({ maker: `hit ${hit.by}`, boom: null, volume: appOutside_near(state, me, cell, hit.thing), sound: (score) => lifeSound_hit(score, hit.random, broke) });
      const creature = lifeSound_heard(state, event);
      if (creature) heard.push({ maker: creature.maker, boom: null, volume: appOutside_near(state, me, cell, creature.thing), sound: () => lifeSound_of(state.header.seed, creature.maker, creature.cause) });
    }
  }
  appAlarmSound_heart(state, me);
  if (!flying) for (const flare of appAlarmSound_flares(state, me, cell, events)) heard.push({ ...flare, boom: null });
  for (const { id, at } of renderThingsDoorway_takeLandings()) {
    const who = state.things.get(id);
    const where = who && gameRules_worldCell(state, who);
    if (who && where !== undefined && !flying && who.body === me.body && gameBoom_exists(state.header.seed, 'landing')) heard.push({ maker: 'landing', boom: 'landing', volume: gameBoom_volume('landing', appVoiceMix_cellsApart(state, cell, where)), sound: () => gameBoom_of(state.header.seed, 'landing'), at });
  }
  // Lightning and the warp are worked out here, like their drawing, so guests hear them without waiting for the host.
  const sky = gameState_skyTick(state);
  const warp = state.header.shipWarp;
  if (seen && !flying && sky > seen.sky && sky - seen.sky <= 20) for (const at of appWeather_struck(state, seen.sky + 1, sky)) appOutside_boomAt('thunder', at);
  if (seen && flying && warp > 0 && seen.warp === 0) appOutside_boom('warp', 100);
  seen = { sky, warp };

  heard.sort((a, b) => b.volume - a.volume); // the nearest of each
  for (const one of heard) if (one.volume > 0) appOutside_play(one);

  const still = state.header.paused !== 0 || state.header.gameOver !== 0;
  appOutside_arrival(state, flying, still);
  const windy = started && !still && !flying && state.planet.air !== 'none' && me.layer !== gameCave_LAYER;
  appOutside_drone(state, 'wind', windy, (score) => gameDrone_wind(score, 100 * Math.hypot(...appWeather_wind(state, sky, cell))));
  appOutside_drone(state, 'warp', !still && flying && warp > 0, (score) => gameDrone_warp(score, warp, state.header.shipWarpLoad, state.header.shipWarpEnd));
}

/** On the next hit of the grid, or the one it belongs to. */
function appOutside_play({ maker, boom, volume, sound, at }: Heard): void {
  const now = appSound_now();
  const clock = appMusic_clock(lifeSound_CONFIG.grid.eighthAboveBpm);
  if (now === null || !clock) return;
  const { grid, score, origin } = clock;
  const { lateMs, mostPerHit } = lifeSound_CONFIG.grid;
  const from = at ? musicGrid_next(grid, (at - origin) * 1000, MOVED) : musicGrid_next(grid, (now - origin) * 1000, lateMs);
  const when = origin + musicGrid_time(grid, from) / 1000;
  taken = taken.filter((t) => t.when > now - 0.1);
  const same = taken.filter((t) => Math.abs(t.when - when) < 0.05);
  if (same.some((t) => t.maker === maker) || (!boom && same.filter((t) => !t.boom).length >= mostPerHit)) return;
  if (boom) {
    const rest = rests.get(boom);
    if (rest && now < rest.until && volume <= rest.volume) return;
    rests.set(boom, { until: now + gameBoom_CONFIG[boom].restMs / 1000, volume });
  }
  taken.push({ when, maker, boom });
  for (const note of musicGrid_notes(score, grid, sound(score), from, volume)) appSound_play(note, origin + note.at / 1000);
}

/** The warp's second sound: `offsetMs` from its end, exactly, not on the grid's next hit. */
function appOutside_arrival({ header: h }: GameState, flying: boolean, still: boolean): void {
  const now = appSound_now();
  const clock = appMusic_clock(0);
  if (!flying || now === null || !clock) return void (arrival = null);
  const { grid, score, origin } = clock;
  if (h.shipWarp > 0) {
    if (still) return; // it waits; the music does not
    arrival = { at: origin + gameMusic_barTime(score, grid, h.shipWarpEnd - h.shipWarp, gameShipWarp_CONFIG.endOffsetMs) / 1000, rung: arrival?.rung ?? false };
  } else if (arrival?.rung) arrival = null;
  if (!arrival || arrival.rung) return;
  const when = arrival.at + gameBoom_CONFIG.warpEnd.offsetMs / 1000;
  if (when - now > SOON) return;
  arrival.rung = true;
  if (when < now - TOO_LATE || !gameBoom_exists(h.seed, 'warpEnd')) return;
  for (const note of musicGrid_notes(score, grid, gameBoom_of(h.seed, 'warpEnd'), 0, 100)) appSound_play(note, when);
}

function appOutside_drone(state: GameState, name: GameDroneName, on: boolean, of: (score: MusicState) => GameDroneSound): void {
  const sound = on && state.music && appSound_now() !== null ? of(state.music.score) : null;
  appSound_drone(name, sound && sound.volume >= 1 ? sound : null);
}

/** A creature's volume, 0–100: full near this player, silent far away or on another planet or layer. */
function appOutside_near(state: GameState, me: GameStateThing, cell: number, thing: GameStateThing): number {
  if (thing.body !== me.body || thing.holder !== 0 || (me.holder === 0 && me.layer !== thing.layer)) return 0;
  const { nearCells, farCells } = lifeSound_CONFIG.hearing;
  return Math.round(100 * Math.max(0, Math.min(1, (farCells - appVoiceMix_cellsApart(state, cell, thing.cell)) / Math.max(1, farCells - nearCells))));
}
