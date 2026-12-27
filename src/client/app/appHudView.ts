// @file Builds the HUD's view (ui/hudView) from the game state: bars, keys and their actions, the solar system and
// surface maps, comm bars, ambient sensor. The surface map and system are remade a few times a second, the rest every frame.
import type { PeerProtocolEvent, PeerProtocolKeyName } from '../../shared/peerProtocol';
import { crewColors_SHIP, crewColors_other } from '../../shared/crewColors';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import { gameAlarm_air, gameAlarm_health, gameAlarm_of } from '../game/gameAlarm';
import { gameCrew_color, gameCrew_isPlayer, gameCrew_mates, gameCrew_name } from '../game/gameCrew';
import type { GameState } from '../game/gameState';
import { gameState_SLOT, gameState_inSlot, gameState_skyTick } from '../game/gameState';
import { gameView_GPS, gameView_suit } from '../game/gameView';
import { gameViewFlight_of } from '../game/gameViewFlight';
import { gameSurvival_drains } from '../game/gameSurvival';
import { gameViewHeights_of } from '../game/gameViewHeights';
import { gameViewMap_of } from '../game/gameViewMap';
import { gameViewMapEven_spread } from '../game/gameViewMapEven';
import type { GameViewPlace } from '../game/gameViewPlace';
import { gameViewPlace_list } from '../game/gameViewPlace';
import { hexGrid_get } from '../game/hexGrid';
import { lifeOpinion_group } from '../game/lifeOpinion';
import { thingTypes_get } from '../game/thingTypes';
import { worldBody_CONFIG } from '../game/worldBody';
import { inputKeys_bindings, inputKeys_held } from '../input/inputKeys';
import { voiceEffects_level, voiceEffects_micLevel } from '../net/voiceEffects';
import { voiceMic_track } from '../net/voiceMic';
import { renderActor_night } from '../render/renderActor';
import { speechBubble_isNight } from '../ui/speechBubble';
import { hudDraw_CONFIG } from '../ui/hudDraw';
import { hudScreen_mapReach } from '../ui/hudScreen';
import { appBubbles_words } from './appBubbles';
import { appBeat_now } from './appBeat';
import { appHudKeys_of } from './appHudKeys';
import { appHudMissions_bars } from './appHudMissions';
import { appHudRobots_comm, appHudRobots_heard, appHudRobots_needs } from './appHudRobots';
import { appHudSystem_build, appHudSystem_move } from './appHudSystem';
import type { HudView, HudViewComm, HudViewKey, HudViewMap, HudViewPlace, HudViewSystem } from '../ui/hudView';
import { appTranslate_words } from './appTranslate';
import { uiText_t, uiText_thing } from '../ui/uiText';

const KEYS: HudViewKey[] = ['forward', 'back', 'left', 'right', 'turnLeft', 'turnRight', 'leftHand', 'rightHand', 'jump', 'pause'];
/** How long an NPC's line keeps rolling in its comm bar (ms). */
const SAID_MS = 12000;
const SLOW_MS = 200;
/** The HUD changes this long before the player is through a ship's door (ticks: 3 s, as long as `shift` in hudScreen.config.json), so both end together. */
const LEAD_TICKS = 60;

const said = new Map<number, { text: string; until: number }>();
let slow: { at: number; inside: string; map: HudViewMap | null; system: HudViewSystem | null } = { at: -Infinity, inside: '', map: null, system: null };

/** A crew NPC or any robot said something: it rolls in its comm bar. */
export function appHudView_said(state: GameState, event: PeerProtocolEvent): void {
  const { text, ms } = appBubbles_words(state, event);
  appHudView_told(state, event.a, text, ms);
}

/** The same with its words ready (told history, appTales). Nothing for anyone without a comm bar, or for players. */
export function appHudView_told(state: GameState, id: number, text: string, ms = SAID_MS): void {
  const thing = state.things.get(id);
  if (!thing || !text || gameCrew_isPlayer(state, id) || !(gameCrew_color(state, id) || appHudRobots_heard(state, thing))) return;
  said.set(id, { text, until: performance.now() + Math.max(SAID_MS, ms) });
}

/** Loading: one step of work per body size, so the map of a body never has to be prepared in flight. */
export function appHudView_prepare(state: GameState): (() => void)[] {
  const sizes = new Set(state.system.bodies.filter((b) => b.kind !== 'star').map((b) => b.size));
  return [...sizes].map((size) => () => void gameViewMapEven_spread(hexGrid_get(size)));
}

export function appHudView_build(state: GameState, myId: string, minutes: number, now: number): HudView | null {
  const me = state.players.get(myId);
  const astro = me ? state.things.get(me.thingId) : undefined;
  const suit = astro ? gameView_suit(state, astro.id) : null;
  const raw = astro ? state.suits.get(astro.id) : undefined;
  if (!me || !astro || !suit || !raw) return null;
  const flight = gameViewFlight_of(state, astro.id);
  const landed = !flight?.flying;
  const batteryDead = suit.battery <= 0;
  const gpsOff = (suit.instruments & gameView_GPS) !== 0 || batteryDead;
  const around = gameViewPlace_list(state, LEAD_TICKS);
  const inside = around.find((p) => p.members.includes(astro.id))?.kind ?? '';
  const missions = appHudMissions_bars(state);
  const places = [...around.map((p) => appHudView_place(state, p)), ...missions.places];
  // A ship or dome has instruments of its own.
  const blind = gpsOff && !inside;
  if (now - slow.at > SLOW_MS || inside !== slow.inside) {
    const m = hudDraw_CONFIG.map;
    slow = {
      at: now,
      inside,
      map: landed ? gameViewMap_of(state, astro.id, gameState_skyTick(state), { minGravity: m.minGravity, poleDegrees: m.poleDegrees, broken: gpsOff, reach: hudScreen_mapReach() }) : null,
      system: appHudSystem_build(state, astro, blind),
    };
  } else if (inside && slow.system) appHudSystem_move(state, astro, blind, slow.system);
  const bindings = inputKeys_bindings();
  const held = inputKeys_held();
  const codes = {} as Record<HudViewKey, string>;
  const pressed = new Set<HudViewKey>();
  for (const key of KEYS) {
    codes[key] = bindings[key as PeerProtocolKeyName][0] ?? '?';
    if (held & peerProtocol_KEY[key as PeerProtocolKeyName]) pressed.add(key);
  }
  return {
    night: speechBubble_isNight(renderActor_night()),
    helmetOn: suit.helmetOn,
    inside,
    landed,
    minutes,
    health: suit.health / suit.maxHealth,
    healthLevel: gameAlarm_health(astro),
    beats: appBeat_now(),
    sleep: suit.sleep,
    food: suit.feeding / suit.feedingMax,
    drains: gameSurvival_drains(state, astro),
    pressed,
    codes,
    keys: appHudKeys_of(state, me),
    system: slow.system,
    battery: suit.instruments & 2 ? null : suit.battery / suit.batteryMax,
    oxygen: suit.oxygen / suit.oxygenMax,
    oxygenLow: gameAlarm_air(state, astro),
    oxygenBlink: suit.ambientOutside !== 'oxygen',
    jet: suit.fuel / suit.fuelMax,
    jetBlink: raw.jetting === 1,
    ship: flight && { fuel: flight.fuel / flight.fuelMax, oxygen: flight.lifeSupport ? flight.oxygen / flight.oxygenMax : 0, battery: flight.battery / flight.batteryMax, reactor: flight.reactor, lights: flight.lights },
    map: slow.map,
    comm: [...appHudView_comm(state, myId, places), ...missions.comm],
    places,
    ambient: { broken: (suit.instruments & 9) !== 0 || batteryDead, ambient: suit.ambientOutside, temperature: suit.temperatureOutside, radiation: suit.radiation, habitable: worldBody_CONFIG.habitable.temperature as [number, number], heights: gameViewHeights_of(state) },
  };
}

/** The label of the bar those in a ship or dome share. A dome has no captain. */
function appHudView_place(state: GameState, place: GameViewPlace): HudViewPlace {
  const { id, kind, mission, members } = place;
  const aliens = place.aliens.flatMap((alien) => state.things.get(alien) ?? []).map((alien) => ({ id: alien.id, color: crewColors_other(lifeOpinion_group(alien)) }));
  if (kind === 'dome') {
    const key = mission ? 'domeOf' : 'domeOurs';
    return { id, title: uiText_t(`${key}1`, { name: mission }), second: uiText_t(`${key}2`, { name: mission }), secondColor: crewColors_SHIP, members, aliens };
  }
  const thing = uiText_thing('ship');
  return { id, title: mission || thing[0].toUpperCase() + thing.slice(1), second: uiText_t('captain', { name: gameCrew_name(state, members[0]) }), secondColor: gameCrew_color(state, members[0]), members, aliens, captain: members[0] };
}

/** One entry per crew member (the player too): voice level, helmet emitter and receiver (a ship's or dome's own work without one; with the helmet off nothing is broken, only silent), an NPC's last line, a robot's needs. Then the robots of others on this CB (appHudRobots). */
function appHudView_comm(state: GameState, myId: string, places: readonly HudViewPlace[]): HudViewComm[] {
  const inside = new Set(places.flatMap((p) => p.members));
  const ids = new Map([...state.players.values()].map((p) => [p.thingId, p.id]));
  const now = performance.now();
  const appHudView_line = (id: number) => {
    const line = said.get(id);
    if (line && line.until < now) said.delete(id);
    const words = line && line.until >= now ? appTranslate_words(state, id, line.text) : null;
    return { text: words ? [words.header, words.text].filter(Boolean).join(' ') : '', said: line?.until ?? 0 };
  };
  const crew = gameCrew_mates(state).map((mate): HudViewComm => {
    const playerId = ids.get(mate.id);
    const robot = thingTypes_get(mate.type).key === 'robot';
    const helmet = robot ? null : gameState_inSlot(state, mate.id, gameState_SLOT.helmet);
    const helmetOn = robot || (state.suits.get(mate.id)?.helmetOn ?? 0) === 1;
    const sheltered = robot || inside.has(mate.id);
    const silent = !sheltered && !helmetOn;
    return {
      id: mate.id,
      name: robot ? state.robotName || uiText_thing('robot') : gameCrew_name(state, mate.id),
      color: gameCrew_color(state, mate.id),
      me: playerId === myId,
      npc: playerId === undefined,
      level: silent || playerId === undefined ? 0 : playerId === myId ? voiceEffects_micLevel(voiceMic_track()) : voiceEffects_level(playerId),
      ...(silent ? { text: '', said: 0 } : appHudView_line(mate.id)),
      ...(robot && { needs: appHudRobots_needs(state, mate, now) }),
      emitter: sheltered || silent || !helmet || (helmet.value & 15) > 0,
      receiver: sheltered || silent || !helmet || ((helmet.value >> 4) & 15) > 0,
      alarm: gameAlarm_of(state, mate),
      wave: ((mate.id * 2654435761) >>> 0) / 4294967296,
    };
  });
  return [...crew, ...appHudRobots_comm(state, now, appHudView_line)];
}
