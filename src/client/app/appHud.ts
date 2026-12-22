// @file Glue for the in-flight overlays: HUD from the suit, pause menu, key bindings screen, game-over panel, event log.
import { appActions_note } from './appActions';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { PeerProtocolEvent, PeerProtocolKeyName } from '../../shared/peerProtocol';
import { gameCrew_is, gameCrew_list, gameCrew_name } from '../game/gameCrew';
import { gameEvents_KIND } from '../game/gameEvents';
import type { GameState } from '../game/gameState';
import { worldSystem_tag } from '../game/worldSystem';
import type { GameHandsVerb } from '../game/gameHands';
import { gameHands_ON_TARGET } from '../game/gameHands';
import type { GameViewSuit } from '../game/gameView';
import { gameView_suit, gameView_understands } from '../game/gameView';
import type { GameViewFlight } from '../game/gameViewFlight';
import { gameViewFlight_of } from '../game/gameViewFlight';
import { thingTypes_get } from '../game/thingTypes';
import type { InputKeysBindings } from '../input/inputKeys';
import { inputKeys_DEFAULT_BINDINGS, inputKeys_bindings, inputKeys_captureNext, inputKeys_setBindings } from '../input/inputKeys';
import type { HudScreenAlert, HudScreenMeter } from '../ui/hudScreen';
import { hudScreen_hide, hudScreen_show } from '../ui/hudScreen';
import type { PauseScreenActions } from '../ui/pauseScreen';
import { pauseScreen_codeName, pauseScreen_hide, pauseScreen_isOpen, pauseScreen_showControls, pauseScreen_showGameOver, pauseScreen_showPause } from '../ui/pauseScreen';
import type { UiTextId } from '../ui/uiText';
import { uiText_t, uiText_thing } from '../ui/uiText';
import { appFlight_blockKeys, appFlight_invertPitch, appFlight_isHost, appFlight_setInvertPitch, appFlight_myId, appFlight_pulseKeys, appFlight_state, appFlight_takeEvents } from './appFlight';
import { appBubbles_say, appBubbles_setHint, appBubbles_setNames } from './appBubbles';
import { localMemory_getBindings, localMemory_getInvertPitch, localMemory_setBindings, localMemory_setInvertPitch } from './localMemory';

export interface AppHudContext {
  canAbort: boolean;
  canLeave: boolean;
}

const KEY_LABELS: Record<PeerProtocolKeyName, UiTextId> = {
  forward: 'keyForward', back: 'keyBack', left: 'keyLeft', right: 'keyRight', turnLeft: 'keyTurnLeft', turnRight: 'keyTurnRight',
  jump: 'keyJump', leftHand: 'keyLeftHand', rightHand: 'keyRightHand', pause: 'keyPause',
};

let controlsOpen = false;
let capturing = '';
const log: string[] = [];
let lastHudTime = 0;

export function appHud_loadBindings(): void {
  const saved = localMemory_getBindings();
  if (saved) inputKeys_setBindings(saved as InputKeysBindings);
  appFlight_setInvertPitch(localMemory_getInvertPitch());
}

/** The pause-panel buttons that only need the hud (others come from appSession). */
export function appHud_actions(rest: Pick<PauseScreenActions, 'onAbort' | 'onLeave' | 'onSave' | 'onMail' | 'onSaveFinal' | 'onBackToRoom'>): PauseScreenActions {
  return {
    ...rest,
    onReady: () => appFlight_pulseKeys(peerProtocol_KEY.pause),
    onControls: () => (controlsOpen = true),
    onInvertPitch: () => {
      const next = !appFlight_invertPitch();
      appFlight_setInvertPitch(next);
      localMemory_setInvertPitch(next);
    },
    onCloseControls: () => {
      controlsOpen = false;
      capturing = '';
    },
    onResetKeys: () => {
      inputKeys_setBindings(inputKeys_DEFAULT_BINDINGS);
      localMemory_setBindings(null);
    },
    onRebind: (key) => {
      capturing = key;
      inputKeys_captureNext((code) => {
        const next = { ...inputKeys_bindings(), [key]: [code] } as InputKeysBindings;
        inputKeys_setBindings(next);
        localMemory_setBindings(next);
        capturing = '';
      });
    },
  };
}

/** Each frame: updates the overlays from the state (HUD ~6 times a second). */
export function appHud_frame(time: number, context: AppHudContext): void {
  const state = appFlight_state();
  if (!state) {
    hudScreen_hide();
    if (pauseScreen_isOpen()) pauseScreen_hide();
    appFlight_blockKeys(false);
    return;
  }
  for (const event of appFlight_takeEvents()) {
    appActions_note(event);
    appHud_log(state, event);
  }
  const me = state.players.get(appFlight_myId());

  if (controlsOpen) {
    const bindings = inputKeys_bindings();
    pauseScreen_showControls({
      rows: (Object.keys(KEY_LABELS) as PeerProtocolKeyName[]).map((key) => ({ key, label: KEY_LABELS[key], codes: bindings[key] })),
      capturing,
      invertPitch: appFlight_invertPitch(),
    });
  } else if (state.header.gameOver) {
    pauseScreen_showGameOver({ deadName: gameCrew_name(state, state.header.deadThingId) || '?', minutes: appHud_minutes(state), isHost: appFlight_isHost() && context.canAbort, canLeave: context.canLeave });
  } else if (state.header.paused) {
    pauseScreen_showPause({
      players: [...state.players.values()].map((p) => ({ name: p.name, ready: p.ready === 1, isYou: p.id === me?.id })),
      canAbort: context.canAbort,
      canLeave: context.canLeave,
    });
  } else if (pauseScreen_isOpen()) {
    pauseScreen_hide();
  }
  appFlight_blockKeys(controlsOpen);

  if (time - lastHudTime < 160 || !me) return;
  lastHudTime = time;
  const suit = gameView_suit(state, me.thingId);
  if (!suit) return;
  const broken = suit.instruments;
  const meters: HudScreenMeter[] = [
    { label: 'health', value: suit.health / suit.maxHealth, text: `${suit.health}`, broken: false, danger: suit.health * 3 < suit.maxHealth },
    { label: 'oxygen', value: suit.oxygen / suit.oxygenMax, text: `${Math.round((suit.oxygen * 100) / suit.oxygenMax)}%`, broken: (broken & 4) !== 0, danger: suit.oxygen * 5 < suit.oxygenMax },
    { label: 'battery', value: suit.battery / suit.batteryMax, text: `${Math.round((suit.battery * 100) / suit.batteryMax)}%`, broken: (broken & 2) !== 0, danger: suit.battery * 10 < suit.batteryMax },
    { label: 'feeding', value: suit.feeding / suit.feedingMax, text: `${Math.round((suit.feeding * 100) / suit.feedingMax)}%`, broken: false, danger: suit.feeding * 5 < suit.feedingMax },
    { label: 'sleep', value: suit.sleep, text: `${Math.round(suit.sleep * 100)}%`, broken: false, danger: suit.sleepy },
    { label: 'fuel', value: suit.fuel / suit.fuelMax, text: `${Math.round((suit.fuel * 100) / suit.fuelMax)}%`, broken: false, danger: false },
  ];
  // Outside: one "benign ambient" line on a kind planet, unless an outside instrument is broken (then it cannot tell).
  const outside: HudScreenMeter[] | null = suit.benign && (broken & 9) === 0 ? null : [
    { label: 'air', value: suit.ambientOutside === 'oxygen' ? 1 : 0, text: suit.ambientOutside, broken: (broken & 8) !== 0, danger: false },
    { label: 'temperature', value: (suit.temperatureOutside + 50) / 150, text: `${suit.temperatureOutside}°C`, broken: (broken & 1) !== 0, danger: suit.temperatureOutside < -30 || suit.temperatureOutside > 50 },
    { label: 'radiation', value: suit.radiation / 9, text: `${suit.radiation}/9`, broken: false, danger: suit.radiation >= 5 },
  ];
  // The helmet's computer warns about the core and the suit; feeling no air and missing the helmet need no display.
  const alerts: HudScreenAlert[] = [];
  if (suit.coreWarning) alerts.push({ text: uiText_t('coreWarning', { minutes: suit.coreWarning }), layer: 'helmet' });
  if (!suit.helmetOn) alerts.push({ text: uiText_t('helmetOff'), layer: 'always' });
  if (suit.suitBroken) alerts.push({ text: uiText_t('suitBroken'), layer: 'helmet' });
  if (suit.asleep || suit.sleepy) alerts.push({ text: uiText_t(suit.asleep ? 'asleep' : 'sleepy'), layer: 'always' });
  if (suit.immobile) alerts.push({ text: uiText_t('noOxygen'), layer: 'always' });
  // Through the helmet: the other crew members' names over their heads (on this planet, not aboard the ship).
  appBubbles_setNames(suit.helmetOn ? appHud_crewNames(state, me.id) : []);
  const flight = gameViewFlight_of(state, me.thingId);
  const flightHint = flight ? appHud_flightHint(flight) : null;
  const hands = flightHint === null ? appHud_handHints(suit) : { over: '', self: '' };
  appBubbles_setHint(hands.over ? suit.targetId : 0, hands.over);
  hudScreen_show({
    helmetOn: suit.helmetOn,
    minutes: appHud_minutes(state),
    meters,
    outside,
    gravity: appHud_gravity(state),
    ship: flight ? [
      { label: 'shipFuel', value: flight.fuel / flight.fuelMax, text: `${Math.round((flight.fuel * 100) / flight.fuelMax)}%`, broken: false, danger: flight.fuel * 10 < flight.fuelMax },
      { label: 'battery', value: flight.battery / flight.batteryMax, text: `${Math.round((flight.battery * 100) / flight.batteryMax)}%`, broken: false, danger: !flight.warpCharged },
      ...appHud_shipDevices(flight),
    ] : null,
    alerts,
    leftHand: suit.leftHand ? uiText_thing(suit.leftHand) : '',
    rightHand: suit.rightHand ? uiText_thing(suit.rightHand) : '',
    stored: suit.stored.map(uiText_thing),
    hint: flightHint ?? hands.self,
    log: log.slice(-5),
  });
}

/**
 * Helper text for the hands: what acts on the thing in front goes over it ("J Grab · K Punch"), what acts on the held
 * things goes in the HUD ("J Eat"). Keys as bound now.
 */
function appHud_handHints(suit: GameViewSuit): { over: string; self: string } {
  const bindings = inputKeys_bindings();
  const over: string[] = [];
  const self: string[] = [];
  const appHud_add = (verb: GameHandsVerb, key: 'leftHand' | 'rightHand'): void => {
    if (verb === 'none') return;
    const line = `${pauseScreen_codeName(bindings[key][0] ?? '?')} ${uiText_t(`verb_${verb}`)}`;
    (gameHands_ON_TARGET.has(verb) ? over : self).push(line);
  };
  if (suit.leftVerb === suit.rightVerb && suit.leftVerb !== 'none') {
    // Both hands would do the same: one line, "J/K Grab".
    const keys = `${pauseScreen_codeName(bindings.leftHand[0] ?? '?')}/${pauseScreen_codeName(bindings.rightHand[0] ?? '?')}`;
    (gameHands_ON_TARGET.has(suit.leftVerb) ? over : self).push(`${keys} ${uiText_t(`verb_${suit.leftVerb}`)}`);
  } else {
    appHud_add(suit.leftVerb, 'leftHand');
    appHud_add(suit.rightVerb, 'rightHand');
  }
  return { over: over.join(' · '), self: self.join(' · ') };
}

/** The other crew members standing in the world here, for name tags. */
function appHud_crewNames(state: GameState, myId: string): { thingId: number; name: string; playerId: string }[] {
  const list: { thingId: number; name: string; playerId: string }[] = [];
  const ids = new Map([...state.players.values()].map((p) => [p.thingId, p.id]));
  for (const thing of gameCrew_list(state)) {
    const playerId = ids.get(thing.id) ?? `npc${thing.id}`; // as gameView gives it to the renderer: same color
    if (playerId === myId || thing.holder !== 0) continue; // aboard the ship or carried: no tag
    list.push({ thingId: thing.id, name: gameCrew_name(state, thing.id), playerId });
  }
  return list;
}

/** The body's felt gravity as a meter: g = z units of fall speed gained per tick (bar full at 2 g). */
function appHud_gravity(state: GameState): HudScreenMeter {
  const g = state.planet.gravity / Math.max(1, state.planet.gravityEvery);
  return { label: 'gravity', value: g / 2, text: `${Number(g.toFixed(2))} g`, broken: false, danger: false };
}

/** Whole minutes survived (paused time excluded). */
export function appHud_minutes(state: GameState): number {
  return Math.floor(state.header.activeTicks / 20 / 60);
}

/** Radio lines at the start, by gameColony_RADIO. */
const RADIO: UiTextId[] = ['radioNoColony', 'radioColony', 'radioRuin', 'radioCrew'];

/** Notable events become short lines (names of players where known). */
function appHud_log(state: GameState, event: PeerProtocolEvent): void {
  const K = gameEvents_KIND;
  if (event.kind === K.say) appBubbles_say(event, gameView_understands(state, state.players.get(appFlight_myId())?.thingId ?? 0, event.a));
  const crew = gameCrew_is(state.things.get(event.a));
  if (event.kind === K.eat && !crew) return; // animals eat all the time: only the crew's meals are news
  if (event.kind === K.death && !crew && thingTypes_get(event.b).intelligence < 2) return;
  const lines: Partial<Record<number, string>> = {
    [K.death]: `✖ ${crew ? appHud_nameOf(state, event.a) : uiText_thing(thingTypes_get(event.b).key)}`,
    [K.fusion]: `✦ ${uiText_thing(thingTypes_get(event.a).key)}`,
    [K.craft]: `⚒ ${uiText_thing(thingTypes_get(event.a).key)}`,
    [K.suitBroken]: `⚠ ${appHud_nameOf(state, event.a)}: ${uiText_t('suitBroken').split('—')[0].trim()}`,
    [K.suitRepaired]: `✓ ${appHud_nameOf(state, event.a)}`,
    [K.oxygenGiven]: `O₂ ${appHud_nameOf(state, event.a)} → ${appHud_nameOf(state, event.b)}`,
    [K.eat]: `🍴 ${appHud_nameOf(state, event.a)}: ${uiText_thing(thingTypes_get(event.b).key)}`,
    [K.noOxygen]: `⚠ ${appHud_nameOf(state, event.a)}: O₂ 0`,
    [K.pause]: `❚❚ ${uiText_t('paused')}`,
    [K.storm]: `⚡ ${uiText_t(event.a ? 'stormStart' : 'stormEnd')}`,
    [K.eruption]: `▲ ${uiText_t('eruption')}`,
    [K.explosion]: `✸ ${uiText_t('explosion', { body: appHud_bodyTag(state, event.a) })}`,
    [K.arrival]: `🚀 ${uiText_t(event.b ? 'newCrewCrash' : 'newCrewLanded')}`,
    [K.radio]: `📻 ${uiText_t(RADIO[event.a] ?? 'radioCrew', { body: appHud_bodyTag(state, event.b) })}`,
  };
  const line = lines[event.kind];
  if (!line) return;
  log.push(line);
  if (log.length > 20) log.shift();
}

/** A body as messages show it (bodies have no names): its tag. */
function appHud_bodyTag(state: GameState, index: number): string {
  const body = state.system.bodies[index];
  return body ? worldSystem_tag(body) : '?';
}

function appHud_nameOf(state: GameState, thingId: number): string {
  const name = gameCrew_name(state, thingId);
  if (name) return name;
  const thing = state.things.get(thingId);
  return thing ? uiText_thing(thingTypes_get(thing.type).key) : '?';
}

/** The hull bar, then one line per device: OK (full bar), broken, or idle because the hull is too weak for it. */
function appHud_shipDevices(flight: GameViewFlight): HudScreenMeter[] {
  const hull = flight.chassis / flight.chassisMax;
  const meters: HudScreenMeter[] = [{ label: 'shipChassis', value: hull, text: `${Math.round(hull * 100)}%`, broken: false, danger: hull < 0.5 }];
  for (const device of flight.devices) {
    meters.push({
      label: `device_${device.key}`, value: device.state === '' ? 1 : 0, text: uiText_t(device.state === '' ? 'deviceOk' : 'deviceHull'),
      broken: device.state === 'broken', danger: device.state !== '',
    });
  }
  return meters;
}

/** In the ship: what the keys do; flying: nearest body, speed and whether a warp can go (and where). */
function appHud_flightHint(flight: GameViewFlight): string {
  if (!flight.flying) return uiText_t('aboardHint', { fuel: flight.fuel });
  const warp = flight.warp > 0 ? uiText_t('warpOn')
    : flight.devices.some((d) => d.key === 'warp' && d.state !== '') ? uiText_t('warpOffline')
    : !flight.warpCharged ? uiText_t('warpCharging')
    : flight.warpBody ? uiText_t('warpHint', { body: flight.warpBody, distance: flight.warpDistance }) : uiText_t('warpNoTarget');
  return `${uiText_t('flightHint', { body: flight.nearest, distance: flight.distance, speed: flight.speed })} · ${warp}`;
}
