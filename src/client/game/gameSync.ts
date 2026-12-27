// @file State <-> network: the host builds keyframes and motion (only what changed); a guest applies them to its copy.
//
// A guest keeps a full copy of the state (built from keyframes + motion + events), so it can draw everything and,
// if the host drops, carry on as host from exactly that copy.
// Interest (split crew): motion carries only the things on the guest's own planet; the keyframe carries every planet,
// so a guest's copy of the other planets is as fresh as the last keyframe (enough for a handover).
import { config_MOTION_REPEAT_TICKS } from '../../shared/config';
import type { PeerProtocolEvents, PeerProtocolKeyframe, PeerProtocolMotion } from '../../shared/peerProtocol';
import { peerProtocol_SUIT_FIELDS, peerProtocol_THING_FIELDS } from '../../shared/peerProtocol';
import type { GameState } from './gameState';
import { gameState_reindex } from './gameState';
import { gameArrival_SKY } from './gameArrival';
import { gameEvents_KIND } from './gameEvents';
import { gameSetup_base } from './gameSetup';
import { lifeOpinion_read, lifeOpinion_write } from './lifeOpinion';
import { gameNatureWrite_bytes, gameNatureWrite_past, gameNatureWrite_read, gameNatureWrite_readPast } from './gameNatureWrite';
import { gamePlanets_home } from './gamePlanets';
import { gameMusic_follow, gameMusic_join, gameMusic_place, gameMusic_read, gameMusic_write } from './gameMusic';

/** Host side: when each thing/suit last changed, to send only recent changes. */
export interface GameSyncTracker {
  /** Every field as last seen (peerProtocol_THING_FIELDS, peerProtocol_SUIT_FIELDS). */
  thingSig: Map<number, number[]>;
  thingChanged: Map<number, number>;
  suitSig: Map<number, number[]>;
  suitChanged: Map<number, number>;
}

/** Guest side: ids removed for good (ids are never reused), and the newest motion applied. */
export interface GameSyncReplica {
  removed: Set<number>;
  lastMotionTick: number;
}

export function gameSync_tracker(): GameSyncTracker {
  return { thingSig: new Map(), thingChanged: new Map(), suitSig: new Map(), suitChanged: new Map() };
}

export function gameSync_replica(): GameSyncReplica {
  return { removed: new Set(), lastMotionTick: -1 };
}

/** The whole state. `whole` false: without what came before the flight and the ecosystems, which are big and change slowly (whoever gets it has them). */
export function gameSync_keyframe(state: GameState, whole = true): PeerProtocolKeyframe {
  return {
    t: 'keyframe',
    header: { ...state.header },
    crewName: state.crewName,
    robotName: state.robotName,
    music: gameMusic_write(state.music),
    players: [...state.players.values()].map((p) => ({ ...p })),
    things: [...state.things.values()].map((t) => ({ ...t })),
    suits: [...state.suits.values()].map((s) => ({ ...s })),
    opinions: lifeOpinion_write(state),
    past: whole ? gameNatureWrite_past(state.past) : '',
    nature: whole && state.nature ? gameNatureWrite_bytes(state.nature) : new Uint8Array(0),
  };
}

/** Keeps a thing's or suit's fields as they are now; true when one differs from what was kept, or nothing was. */
function gameSync_note<Field extends string>(kept: Map<number, number[]>, id: number, now: Readonly<Record<Field, number>>, fields: readonly Field[]): boolean {
  const was = kept.get(id);
  if (!was) {
    kept.set(id, fields.map((field) => now[field]));
    return true;
  }
  let changed = false;
  for (let i = 0; i < fields.length; i++) {
    const value = now[fields[i]];
    if (was[i] === value) continue;
    was[i] = value;
    changed = true;
  }
  return changed;
}

/** Host: notes what changed this tick and returns the motion packet (things/suits changed in the last few ticks). */
export function gameSync_motion(state: GameState, tracker: GameSyncTracker): PeerProtocolMotion {
  const tick = state.header.tick;
  const since = tick - config_MOTION_REPEAT_TICKS + 1;
  const things = [];
  for (const thing of state.things.values()) {
    if (gameSync_note(tracker.thingSig, thing.id, thing, peerProtocol_THING_FIELDS)) tracker.thingChanged.set(thing.id, tick);
    if ((tracker.thingChanged.get(thing.id) ?? -1) >= since) things.push({ ...thing });
  }
  for (const id of tracker.thingSig.keys()) {
    if (!state.things.has(id)) {
      tracker.thingSig.delete(id);
      tracker.thingChanged.delete(id);
    }
  }
  const suits = [];
  for (const suit of state.suits.values()) {
    if (gameSync_note(tracker.suitSig, suit.thingId, suit, peerProtocol_SUIT_FIELDS)) tracker.suitChanged.set(suit.thingId, tick);
    if ((tracker.suitChanged.get(suit.thingId) ?? -1) >= since) suits.push({ ...suit });
  }
  return { t: 'motion', header: { ...state.header }, things, suits };
}

/** Host: the part of a motion packet a guest on planet `body` needs (things there and their suits). */
export function gameSync_motionFor(state: GameState, motion: PeerProtocolMotion, body: number): PeerProtocolMotion {
  const things = motion.things.filter((t) => t.body === body || t.body === gameArrival_SKY); // and a ship coming down
  const suits = motion.suits.filter((s) => state.things.get(s.thingId)?.body === body);
  return { t: 'motion', header: motion.header, things, suits };
}

/** Guest: a whole new copy from a keyframe (the world base is rebuilt from the seed). `own`: the copy it had, for what this keyframe leaves out. */
export function gameSync_fromKeyframe(keyframe: PeerProtocolKeyframe, own: GameState | null = null): GameState {
  const before = keyframe.nature.length ? { past: gameNatureWrite_readPast(keyframe.past), nature: gameNatureWrite_read(keyframe.nature) } : { past: own?.past ?? null, nature: own?.nature ?? null };
  const state = gameSetup_base(keyframe.header, before);
  state.header = { ...keyframe.header };
  state.crewName = keyframe.crewName;
  state.robotName = keyframe.robotName;
  state.music = gameMusic_read(keyframe.music, keyframe.header.seed, keyframe.header.tick);
  for (const p of keyframe.players) state.players.set(p.id, { ...p });
  const home = gamePlanets_home(state);
  for (const t of keyframe.things) state.things.set(t.id, { ...t, body: t.body || home }); // old saves: 0 = the ship's planet
  for (const s of keyframe.suits) state.suits.set(s.thingId, { ...s });
  lifeOpinion_read(state, keyframe.opinions);
  gameState_reindex(state);
  return state;
}

/** Guest: a keyframe replaces its copy, unless the copy is already newer; the host's music counts either way. */
export function gameSync_takeKeyframe(own: GameState | null, keyframe: PeerProtocolKeyframe): GameState {
  if (!own || keyframe.header.seed !== own.header.seed) return gameSync_fromKeyframe(keyframe);
  if (keyframe.header.tick < own.header.tick) {
    if (own.music) own.music = gameMusic_join(own.music, gameMusic_read(keyframe.music, keyframe.header.seed, keyframe.header.tick), own.header);
    return own;
  }
  const next = gameSync_fromKeyframe(keyframe, own);
  if (own.music && next.music) next.music = gameMusic_join(own.music, next.music, next.header);
  return next;
}

/** Guest: applies a motion packet (late or out-of-order packets are ignored). */
export function gameSync_applyMotion(state: GameState, replica: GameSyncReplica, motion: PeerProtocolMotion): void {
  if (motion.header.tick <= replica.lastMotionTick || motion.header.tick < state.header.tick) return;
  if (motion.header.planetBody !== state.header.planetBody) return; // the crew changed planet: wait for the keyframe
  replica.lastMotionTick = motion.header.tick;
  state.header = { ...motion.header };
  for (const t of motion.things) if (!replica.removed.has(t.id)) state.things.set(t.id, { ...t });
  for (const s of motion.suits) if (state.things.has(s.thingId)) state.suits.set(s.thingId, { ...s });
  gameState_reindex(state);
  if (!state.music) return;
  gameMusic_place(state.music, state.header);
  gameMusic_follow(state.music, state.header.tick);
}

/** Guest: applies one-time events (removals); returns them for effects and the log. */
export function gameSync_applyEvents(state: GameState, replica: GameSyncReplica, message: PeerProtocolEvents): void {
  let removedAny = false;
  for (const event of message.events) {
    if (event.kind !== gameEvents_KIND.removed) continue;
    replica.removed.add(event.a);
    state.things.delete(event.a);
    state.suits.delete(event.a);
    removedAny = true;
  }
  if (removedAny) gameState_reindex(state);
}
