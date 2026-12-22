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
import { gameEvents_KIND } from './gameEvents';
import { gameSetup_base } from './gameSetup';
import { lifeOpinion_read, lifeOpinion_write } from './lifeOpinion';
import { gamePlanets_home } from './gamePlanets';

/** Host side: when each thing/suit last changed, to send only recent changes. */
export interface GameSyncTracker {
  thingSig: Map<number, string>;
  thingChanged: Map<number, number>;
  suitSig: Map<number, string>;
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

export function gameSync_keyframe(state: GameState): PeerProtocolKeyframe {
  return {
    t: 'keyframe',
    header: { ...state.header },
    crewName: state.crewName,
    players: [...state.players.values()].map((p) => ({ ...p })),
    things: [...state.things.values()].map((t) => ({ ...t })),
    suits: [...state.suits.values()].map((s) => ({ ...s })),
    opinions: lifeOpinion_write(state),
  };
}

/** Host: notes what changed this tick and returns the motion packet (things/suits changed in the last few ticks). */
export function gameSync_motion(state: GameState, tracker: GameSyncTracker): PeerProtocolMotion {
  const tick = state.header.tick;
  const since = tick - config_MOTION_REPEAT_TICKS + 1;
  const things = [];
  for (const thing of state.things.values()) {
    const sig = peerProtocol_THING_FIELDS.map((f) => thing[f]).join(',');
    if (tracker.thingSig.get(thing.id) !== sig) {
      tracker.thingSig.set(thing.id, sig);
      tracker.thingChanged.set(thing.id, tick);
    }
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
    const sig = peerProtocol_SUIT_FIELDS.map((f) => suit[f]).join(',');
    if (tracker.suitSig.get(suit.thingId) !== sig) {
      tracker.suitSig.set(suit.thingId, sig);
      tracker.suitChanged.set(suit.thingId, tick);
    }
    if ((tracker.suitChanged.get(suit.thingId) ?? -1) >= since) suits.push({ ...suit });
  }
  return { t: 'motion', header: { ...state.header }, things, suits };
}

/** Host: the part of a motion packet a guest on planet `body` needs (things there and their suits). */
export function gameSync_motionFor(state: GameState, motion: PeerProtocolMotion, body: number): PeerProtocolMotion {
  const things = motion.things.filter((t) => t.body === body);
  const suits = motion.suits.filter((s) => state.things.get(s.thingId)?.body === body);
  return { t: 'motion', header: motion.header, things, suits };
}

/** Guest: a whole new copy from a keyframe (the world base is rebuilt from the seed). */
export function gameSync_fromKeyframe(keyframe: PeerProtocolKeyframe): GameState {
  const state = gameSetup_base(keyframe.header);
  state.header = { ...keyframe.header };
  state.crewName = keyframe.crewName;
  for (const p of keyframe.players) state.players.set(p.id, { ...p });
  const home = gamePlanets_home(state);
  for (const t of keyframe.things) state.things.set(t.id, { ...t, body: t.body || home }); // old saves: 0 = the ship's planet
  for (const s of keyframe.suits) state.suits.set(s.thingId, { ...s });
  lifeOpinion_read(state, keyframe.opinions);
  gameState_reindex(state);
  return state;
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
