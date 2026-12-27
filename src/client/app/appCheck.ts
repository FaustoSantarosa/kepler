// @file World check of a crew flight: is every browser running the same version and the same world as the host? Who is not, and what the host decided.
//
// A guest answers every keyframe with its version and world fingerprint (gameCheck), so joining, new planets, a
// refresh and a new host are all covered. The host compares, and tells everyone the result (`verdict`).
// Someone who differs pauses the game until the host decides: go on without them (no keys, like an offline member)
// or let them play anyway. A browser that never answers has a version from before this check.
import type { PeerProtocolCheckMessage, PeerProtocolKeyframe, PeerProtocolVerdictMessage } from '../../shared/peerProtocol';
import { peerProtocol_CHECK, peerProtocol_encode } from '../../shared/peerProtocol';
import { gameCheck_of } from '../game/gameCheck';
import { gamePause_excuse, gamePause_pause } from '../game/gamePause';
import type { GameState } from '../game/gameState';
import { gameSync_keyframe } from '../game/gameSync';
import { peerLink_broadcast, peerLink_isOpen, peerLink_send } from '../net/peerLink';

type AppCheckFound = PeerProtocolVerdictMessage['found'][number];

/** No answer for this long (ms) = an old version. Only time spent ticking counts, at most STEP per tick: a browser busy building a world does not make others look silent. */
const SILENCE = 15_000;
const STEP = 200;
const { reason: REASON, decision: DECISION } = peerProtocol_CHECK;

/** Members that differ from the host, by id. The host fills it; guests get it whole. */
let found = new Map<string, AppCheckFound>();
/** Host: ms each linked member has been expected to answer; -1 once it did. Guest: the same for the host, from its first report. */
let waited = new Map<string, number>();
let lastTick = 0;

const version = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '?';

/** A flight or a role starts: everything is checked again. */
export function appCheck_reset(): void {
  found = new Map();
  waited = new Map();
}

/** Guest: tells the host what this browser built. */
export function appCheck_report(state: GameState, hostId: string): void {
  const sum = gameCheck_of(state, state.here);
  if (sum === null) return;
  peerLink_send(hostId, peerProtocol_encode({ t: 'check', version, seed: state.header.seed, body: state.here, sum }), true);
  if (!waited.has(hostId)) waited.set(hostId, 0);
}

/** Guest: asks the host for the whole state (a check of no planet). Needed when its flight began after the host sent that. */
export function appCheck_askWhole(hostId: string): void {
  peerLink_send(hostId, peerProtocol_encode({ t: 'check', version, seed: 0, body: 0, sum: 0 }), true);
}

/** Guest: a keyframe without the past is no use to a browser with no copy of this flight: it would build another world. Asks for the whole. */
export function appCheck_lacksPast(state: GameState | null, keyframe: PeerProtocolKeyframe, hostId: string): boolean {
  if (keyframe.nature.length || state?.header.seed === keyframe.header.seed) return false;
  appCheck_askWhole(hostId);
  return true;
}

/** Host: compares a guest's answer with this browser's own world. */
export function appCheck_onCheck(state: GameState, id: string, check: PeerProtocolCheckMessage): void {
  if (check.body === 0) return void peerLink_send(id, peerProtocol_encode(gameSync_keyframe(state)), true); // it has no copy yet
  if (check.seed !== state.header.seed) return; // still on an older flight: the next keyframe brings it here
  waited.set(id, -1);
  const mine = gameCheck_of(state, check.body);
  if (mine !== null) appCheck_set(id, mine !== check.sum ? REASON.world : version !== check.version ? REASON.version : 0);
  peerLink_send(id, peerProtocol_encode(appCheck_verdict()), true); // always: the guest sees that its host checks
}

/** Guest: the host's result. */
export function appCheck_onVerdict(hostId: string, message: PeerProtocolVerdictMessage): void {
  waited.set(hostId, -1);
  found = new Map(message.found.map((f) => [f.id, f]));
}

/** Host, before each game tick: nobody undecided can resume the game, and those left out are like offline members. */
export function appCheck_hostTick(state: GameState, myId: string, idleIds: ReadonlySet<string>): void {
  const step = appCheck_step();
  for (const player of state.players.values()) {
    if (player.id === myId) continue;
    if (idleIds.has(player.id)) {
      appCheck_forget(player.id);
      continue;
    }
    if (appCheck_isSilent(player.id, step)) appCheck_set(player.id, REASON.silent);
    const decision = found.get(player.id)?.decision;
    if (decision === undefined || decision === DECISION.play) continue;
    player.keys = 0;
    if (decision === DECISION.none) gamePause_pause(state);
    if (decision === DECISION.out) gamePause_excuse(state, player);
    else if (state.header.paused) player.ready = 0;
  }
}

/** Guest, each tick: true once when its host turns out to be an old version (it cannot find out by itself). */
export function appCheck_guestTick(hostId: string): boolean {
  const step = appCheck_step();
  if (found.has(hostId) || !waited.has(hostId) || !appCheck_isSilent(hostId, step)) return false;
  found.set(hostId, { id: hostId, reason: REASON.silent, decision: DECISION.none });
  return true;
}

/** A member dropped: checked again when it is back. */
export function appCheck_forget(id: string): void {
  waited.delete(id);
  appCheck_set(id, 0);
}

/** Host's button: everyone undecided plays anyway, or stays out until they match. */
export function appCheck_decide(play: boolean): void {
  for (const f of found.values()) if (f.decision === DECISION.none) f.decision = play ? DECISION.play : DECISION.out;
  appCheck_tell();
}

/** Who differs and still matters: undecided or left out. */
export function appCheck_open(): AppCheckFound[] {
  return [...found.values()].filter((f) => f.decision !== DECISION.play);
}

/** Ms since the last tick, capped. */
function appCheck_step(): number {
  const now = performance.now();
  const step = Math.min(STEP, now - lastTick);
  lastTick = now;
  return step;
}

function appCheck_isSilent(id: string, step: number): boolean {
  const before = waited.get(id) ?? 0;
  if (before < 0 || !peerLink_isOpen(id)) return false;
  waited.set(id, before + step);
  return before + step > SILENCE;
}

/** Host: notes what is wrong with a member (0 = nothing). A decision holds while the reason stays the same. */
function appCheck_set(id: string, reason: number): void {
  if ((found.get(id)?.reason ?? 0) === reason) return;
  if (reason) {
    found.set(id, { id, reason, decision: DECISION.none });
    console.warn(`[check] ${id} differs from the host (v${version}): ${reason === REASON.world ? 'world' : reason === REASON.version ? 'version' : 'no answer'}`);
  } else found.delete(id);
  appCheck_tell();
}

function appCheck_tell(): void {
  peerLink_broadcast(peerProtocol_encode(appCheck_verdict()), true);
}

function appCheck_verdict(): PeerProtocolVerdictMessage {
  return { t: 'verdict', found: [...found.values()] };
}
