// @file The test readouts drawn over the game each frame: the fps meter (?fps) and the current body's info (?info:
// caves, tide lock, habitable, with the numbers behind them; live: orbit and spin %, the astronaut's cell, the stock of a dome nearby). Both read
// only; the flags decide whether they show.
import { config_DOME_CAPACITY } from '../../shared/config';
import { gameDome_is, gameDome_stock } from '../game/gameDome';
import { gameNatureMood_nearest } from '../game/gameNatureMood';
import { hexGrid_distance2 } from '../game/hexGrid';
import type { GameState } from '../game/gameState';
import { gameState_skyTick } from '../game/gameState';
import { gameTrig_FINE, gameTrig_STEPS, gameTrig_angleAt, gameTrig_angleAtFine } from '../game/gameTrig';
import { worldBodyGame_of } from '../game/worldBodyGame';
import { worldBody_CONFIG } from '../game/worldBody';
import { worldSystem_tag } from '../game/worldSystem';
import { renderQuality_label, renderQuality_scale } from '../render/renderQuality';
import { fpsMeter_frame } from '../ui/fpsMeter';
import { infoPanel_show } from '../ui/infoPanel';
import { appFlight_myId, appFlight_state } from './appFlight';
import { urlFlags_read } from './urlFlags';

const flags = urlFlags_read();
let lastKey = '';
let fixed: string[] = [];
let lastLive = -Infinity;
/** How often the live lines (orbit, spin, cell) are rebuilt, in ms. */
const LIVE_MS = 250;

/** Each frame: the readouts the page's flags ask for. */
export function appInfo_frame(time: number, dt: number): void {
  if (flags.fps) fpsMeter_frame(time, dt, renderQuality_scale(), renderQuality_label());
  if (!flags.info) return;
  const state = appFlight_state();
  const key = state ? `${state.header.seed}/${state.planet.bodyIndex}` : '';
  if (key !== lastKey) {
    lastKey = key;
    fixed = state ? appInfo_lines(state) : [];
    lastLive = -Infinity;
  }
  if (!state) return infoPanel_show(null);
  if (time - lastLive < LIVE_MS) return;
  lastLive = time;
  infoPanel_show([...fixed, ...appInfo_live(state)]);
}

/** What changes while you look: the body's orbit and spin (% of a turn, on the sky clock) and the astronaut's cell. */
export function appInfo_live(state: GameState): string[] {
  const body = state.system.bodies[state.planet.bodyIndex];
  if (!body) return [];
  const tick = gameState_skyTick(state);
  const full = gameTrig_STEPS * gameTrig_FINE;
  const orbit = body.orbitTicks > 0 ? `${appInfo_percent(gameTrig_angleAtFine(tick, body.orbitTicks, body.orbitPhase), full)} of ${appInfo_minutes(body.orbitTicks)}` : 'none';
  const spin = `${appInfo_percent(gameTrig_angleAt(tick, body.dayTicks, body.spinPhase), gameTrig_STEPS)} of ${appInfo_minutes(body.dayTicks)}`;
  const me = state.players.get(appFlight_myId());
  const thing = me ? state.things.get(me.thingId) : undefined;
  const cell = !thing ? 'none' : `${thing.cell} · layer ${thing.layer}${thing.holder !== 0 ? ` (held by ${thing.holder})` : ''}`;
  const dome = thing && [...state.things.values()].find((t) => gameDome_is(t) && t.body === thing.body && (t.id === thing.holder || hexGrid_distance2(state.grid, t.cell, thing.cell) < 16 * 256));
  const stock = dome ? gameDome_stock(state, dome) : [];
  const domeLine = dome ? [`dome: ${stock.map(([material, level]) => `${material} ${level}`).join(', ') || 'empty'} · ${stock.reduce((sum, [, level]) => sum + level, 0)} of ${config_DOME_CAPACITY}`] : [];
  const animal = thing ? gameNatureMood_nearest(state, thing) : '';
  return [`orbit: ${orbit} · spin: ${spin}`, `cell: ${cell}`, ...domeLine, ...(animal ? [animal] : [])];
}

/** An angle as % of a full turn, one decimal ("37.5 %"). */
function appInfo_percent(angle: number, full: number): string {
  const turn = ((angle % full) + full) % full;
  return `${(Math.floor((turn * 1000) / full) / 10).toFixed(1)} %`;
}

/** A period in ticks as minutes ("12.5 min"); 20 ticks a second. */
function appInfo_minutes(ticks: number): string {
  return `${Number((ticks / 20 / 60).toFixed(1))} min`;
}

/** The current body's facts, one per line. */
export function appInfo_lines(state: GameState): string[] {
  const body = state.system.bodies[state.planet.bodyIndex];
  if (!body) return [];
  const game = worldBodyGame_of(state.system, body.index);
  const head = `${worldSystem_tag(body)} ${body.kind} · seed ${state.header.seed}`;
  if (!game) return [head];
  const v = game.values;
  const h = game.habitable;
  const H = worldBody_CONFIG.habitable;
  const lockedTo = body.kind === 'moon' ? 'its planet' : 'the sun';
  const caveSystems = game.map.caves.length;
  return [
    head,
    `caves: ${v.caves ? `yes, ${v.holes} holes → ${caveSystems} system${caveSystems === 1 ? '' : 's'}` : 'no'}${v.lavaWorld ? ' · lava world' : ''}${v.need ? ` · rolled to have ${v.need === 'habitable' ? 'a habitable zone' : 'an atmosphere'}` : ''}`,
    `locked: ${body.tideLocked ? `yes, to ${lockedTo}${v.hotSide !== 0 ? ', hot and cold faces' : ''}` : 'no'}`,
    `habitable: ${h.habitable ? 'yes' : 'no'} · gravity ${v.gravityMagnetism} ${h.gravityOk ? 'ok' : `out of ${H.gravity[0]}–${H.gravity[1]}`} · oxygen zones ${h.cells} cells + ${h.caves} caves (${H.temperature[0]}…${H.temperature[1]}°)`,
    `air: ${v.air ? `${v.air}, height ${v.airHeight} (r10), morph ${v.airMorph}, pressure ${v.pressure}` : 'none'} · ${game.temperature}° mean · swing ±${v.swingDay} day/night, ±${game.climate.swingSeason} seasons at the poles`,
    ...game.caves.map((zone, i) => {
      const pocket = game.map.pockets[i];
      const system = game.map.caves[pocket.system];
      const kind = system.underwater ? 'flooded' : pocket.hot ? 'lava' : pocket.sea ? `${pocket.sea} sea` : 'dry';
      return `cave ${i} (system ${pocket.system}): ${kind}, floor r ${pocket.floor} · ${zone.ambient}${zone.breathable ? ' (breathable)' : ''} · ${zone.temperature}° ±${pocket.swing}`;
    }),
  ];
}
