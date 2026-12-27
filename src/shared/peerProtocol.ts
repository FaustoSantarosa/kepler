// @file Binary messages between the crew host and guests over WebRTC. The host is the source of truth.
//
// Guests send only their keys (input). The host simulates and sends:
//   keyframe (reliable) - the WHOLE game state: on join, on handover, and every config_KEYFRAME_TICKS. A guest that
//                         becomes host rebuilds the game from its copy, so everything in the state must be in here.
//   motion   (fast)     - things and suits that changed in the last few ticks (repeated, so a lost packet costs nothing).
//   events   (reliable) - things removed, hits, eats… everything that happens once.
//   save     (reliable) - a loaded game's save file (text), between any two linked members, so every browser of the
//                         crew has it and any of them can take off with it (handled by app/appSave).
//   check    (reliable) - guest: its version and world fingerprint, after every keyframe (body 0: "send me the whole state"); the host answers with
//   verdict  (reliable) - who differs from the host (app/appCheck).
// Records are lists of integers (decision 0007: integer-only state); each is written as a variable-length integer.
// To add a field: append it to the matching *_FIELDS list (old saves fill it with 0). To add a message: extend the unions.
import type { ByteBufferReader, ByteBufferWriter } from './byteBuffer';
import {
  byteBuffer_atEnd, byteBuffer_readBytes, byteBuffer_writeBytes, byteBuffer_done, byteBuffer_readInt, byteBuffer_reader,
  byteBuffer_readString, byteBuffer_readUint, byteBuffer_writeInt, byteBuffer_writer, byteBuffer_writeString, byteBuffer_writeUint,
} from './byteBuffer';

/** Bits of the `keys` integer a player sends. Bindings decide which physical key sets which bit. */
export const peerProtocol_KEY = {
  forward: 1, back: 2, left: 4, right: 8, turnLeft: 16, turnRight: 32, jump: 64, leftHand: 128, rightHand: 256, pause: 512,
} as const;
export type PeerProtocolKeyName = keyof typeof peerProtocol_KEY;

export const peerProtocol_THING_FIELDS = [
  'id', 'type', 'body', 'layer', 'cell', 'z', 'vz', 'facing', 'health', 'holder', 'slot', 'prevOwner', 'value', 'cooldown', 'turnCooldown', 'parity', 'flight', 'thrower', 'species',
  'hunger', 'relation', 'action', 'target', 'turnSide', 'following', 'push',
  'tired', 'asleep', 'pack',
  'charge', 'craft', 'craftTick', 'bay', 'material', 'scanned', 'search', 'goal', 'door', 'exchange', 'partner', 'setDown', 'lostLow', 'lostHigh', 'hurt', 'called', 'flareTick', 'flareCell', 'known',
] as const;
/**
 * A thing: anything in the world. `holder` = id of the thing holding it (0 = lying in the world).
 * Life: hunger 0..100, relation = its temperament toward the crew 0..14 (7 neutral; what it learned is in the opinions),
 * action = lifeMind_ACTION, target = thing id, pack = its pack's number (0 = alone).
 * tired 0 (rested) … 3600 (falls asleep), asleep = 1 while it sleeps (lifeSleep). A robot: tired = acts it has waited for whoever stands beside it (lifeRobots).
 * An egg: species = its species' group, value = the tick it hatches. A robot part: species = its robot's group, value = which part, goal = its place on the robot, charge = levels upgrades added (gameRobotKit). An NPC crew mate: value = its name (gameCrew).
 * Robots: charge = battery levels left (gameRobotCharge; 0 = the emergency battery state, -1 = not set yet: full), craft = 1 while crafting, 2 while cutting its target (gameRobotCut), lostLow / lostHigh = its built parts lost, as bits, hurt = damage toward losing the next (gameRobotKit), craftTick = when it started (gameRobotCraft). In a robot's storage: bay = 1 + which one (gameRobotLoad).
 * The crew's robot (lifeRobotsSearch): scanned = body it told about (index + 1), search = tick its uranium search ends, goal = cell it searches toward + 1; called = 1 on its way to the ship, below 0 the ticks left in its door (gameRobotShip). Rocks: material (gameMaterials; 0 = iron).
 * Oxygen exchange (gameOxygen): exchange = ticks into one it started, -1 = the other side of one; partner = the other side's thing id; setDown = what it put down for it. In a dome: goal = the cell it came in from + 1 (gameDome).
 * Emergency flare (gameFlare): flareTick = the tick it was fired (0 = ready), flareCell = where: cell × 2 + layer.
 * Speakers: known = what the crew knows of it (gameMeet): 1 = somebody talked with it, 2 = it told its name, 4 and up = the seats it has met.
 * Ships: door = ticks its door is open (gameShipDoor). species = 1 for a visitor wearing a suit.
 * Walkers: turnSide = side of the last turn (1 left, -1 right, 0 never turned = left), the side a bump turns to;
 * following = hops left walking straight along an obstacle (life) before heading for the target again.
 * push = 1 + the direction (24 steps, its cell's frame) it is pushed one cell next tick (gamePush); 0 = not pushed.
 */
export type PeerProtocolThing = Record<(typeof peerProtocol_THING_FIELDS)[number], number>;

export const peerProtocol_SUIT_FIELDS = [
  'thingId', 'oxygen', 'feeding', 'battery', 'fuel', 'temperature', 'radiation', 'suitBroken', 'helmetOn', 'instruments',
  'immobile', 'jetting', 'leftHold', 'rightHold', 'bothHold', 'ducking', 'airTicks',
  'walkKeys', 'walkOffset', 'driftX', 'driftY', 'view', 'hops', 'caveGround', 'passage', 'start', 'doorShip', 'leftSwing', 'rightSwing', 'peak', 'boarded', 'talkWith', 'talkTeller', 'talkLine',
  'leftTaps', 'rightTaps', 'leftRest', 'rightRest', 'foe', 'foeTick', 'lavaHeat', 'tasted',
] as const;
/**
 * The suit and body meters of an astronaut (player or NPC). suitBroken: unused, always 0 (suits do not break); kept because old saves are read by position. caveGround = 1 when it last stood on a cave layer (the
 * jetpack lasts longer there, config_JETPACK). passage, start, doorShip: on the way in or out of a ship, the flight's start, which ship's door (gameShipDoor); boarded = the tick it last got into a ship (gameShipPilot). talkWith, talkTeller, talkLine: a conversation (gameTalk).
 * leftTaps, rightTaps: quick presses in a row (gameControls_TAPS), leftRest, rightRest: ticks until they are forgotten. foe, foeTick: the creature that hurt a player last, and when (gameDefend). lavaHeat: ticks in lava with the helmet on since it last hurt; it cools as fast out of it (gameLiquid_burn).
 * leftHold, rightHold, bothHold, leftSwing, rightSwing, airTicks, ducking: gestures (gameControls); peak = highest over the ground in this jump or fall (z units).
 * tasted = 1 once it has eaten a suspicious substance: it knows which color hurts (gameSuit_eat).
 * Heading follow (gameMove; angles in 1/64 of a 15° step, + = left, from the facing): walkKeys = W/A/S/D bits held,
 * walkOffset = the walk latched when they changed, view = the camera's heading (the body faces it), driftX/driftY =
 * recent walk directions averaged (x forward, y left, 16384 = 1), hops = hops walked (picks the next hop's ticks).
 */
export type PeerProtocolSuit = Record<(typeof peerProtocol_SUIT_FIELDS)[number], number>;

/** What a thing or a pack (`who`: thing id or pack number) learned to think of a group (`toward`): `value` −7…+7 (lifeOpinion). Keyframe only. */
export const peerProtocol_OPINION_FIELDS = ['who', 'toward', 'value'] as const;
export type PeerProtocolOpinion = Record<(typeof peerProtocol_OPINION_FIELDS)[number], number>;

export const peerProtocol_HEADER_FIELDS = [
  'tick', 'seed', 'nextId', 'difficulty', 'paused', 'gameOver', 'deadThingId', 'activeTicks', 'crashSeverity',
  'planetBody', 'visited', 'shipMode', 'shipX', 'shipY', 'shipZ', 'shipVX', 'shipVY', 'shipVZ', 'shipYaw', 'shipFuel',
  'storm', 'destroyed', 'newCrew', 'doomBody', 'doomTick', 'immortal',
  'shipQW', 'shipQX', 'shipQY', 'shipQZ', 'shipFX', 'shipFY', 'shipFZ', 'shipBattery', 'shipWarp', 'shipWarpX', 'shipWarpY', 'shipWarpZ', 'skyFrozen',
  'infinite', 'shipWarpLoad', 'shipWarpEnd', 'shipWarpSky', 'intro', 'introReady', 'musicScene', 'musicSceneTick', 'shipLanded', 'musicStart', 'shipOxygen',
  'landShip', 'landGroup', 'landBody', 'landCell', 'landTick', 'visitors',
] as const;
/**
 * Flight-wide numbers. activeTicks = ticks not paused (the score).
 * planetBody = index + 1 of the body the ship is on (or took off from; 0 = the landing planet); visited = bit per body index populated.
 * Ship: shipMode 0 landed / 1 flying; position in z units (1/64 world unit) in the system frame, plus shipFX… = the
 * part of a z unit (0..63, 1/64 z unit); speed shipVX… in 1/64 z unit per tick. Turn shipQW… = integer quaternion
 * (gameQuat, × 16384; all 0 = no turn); shipYaw is no longer used (kept so the field order stays). shipBattery = the battery, shipOxygen = what its oxygen tanks hold (both counted in lights: gameShipLights); shipWarp = ticks into a warp (0 = none), shipWarpX… = its target point (z units); shipWarpLoad / End = ticks into it when its jump begins / ends, shipWarpSky = the sky tick it ends at.
 * shipLanded = the tick of the ship's last landing (0 = none yet, -1 = robots called since; gameShipFollow).
 * skyFrozen = ticks the sky clock stood still (warps): orbits and spins run on tick − skyFrozen (gameShip_skyTick).
 * storm = ticks of interference storm left; destroyed = bit per body index that exploded. immortal = 1: crew astronauts cannot die (test flag ?inmortal); they stay at 1 health instead.
 * infinite = 1: every half second the crew's meters and the crew ship refill (test flag ?infinite, gameInfinite).
 * intro = the page of the robot's introduction (1…; negative: ticks until the game begins; 0 = none or over), introReady = bit per player (seat) done with it (gameIntro).
 * musicScene = the composition the crew's state asks for (index of musicState_SCENES: 0 usual, 1 low health, 2 over), musicSceneTick = the tick since when (gameMusic); musicStart = the tick it starts to be heard: a player got out of the ship (0 = nobody yet).
 * landShip = thing id of another mission's ship on its way down (0 = none), landGroup whose, landBody (index + 1) and landCell where, landTick when it touches; visitors = bit per group that left its CB to visit the crew (gameArrival).
 * newCrew = minute a new human crew landed (0 = not yet); doomBody = index + 1 of the body whose core explodes at activeTicks doomTick (0 = none).
 * Every thing has body = index + 1 of the body it is on (old saves: 0 = the ship's planet). A planet is simulated
 * only while a crew member is on it (the crew may be split); elsewhere its things wait unchanged. */
export type PeerProtocolHeader = Record<(typeof peerProtocol_HEADER_FIELDS)[number], number>;

export interface PeerProtocolPlayer {
  id: string;
  name: string;
  thingId: number;
  keys: number;
  prevKeys: number;
  /** 1 = ready to continue from pause. */
  ready: number;
}

/** Something that happened once. `a`, `b`, `c` meaning depends on kind (see gameEvents.ts). */
export interface PeerProtocolEvent {
  kind: number;
  a: number;
  b: number;
  c: number;
}

export interface PeerProtocolKeyframe {
  t: 'keyframe'; header: PeerProtocolHeader;
  crewName: string; robotName: string; music: string; // music = the score and what steers it (game/gameMusic), JSON
  players: PeerProtocolPlayer[];
  things: PeerProtocolThing[];
  suits: PeerProtocolSuit[];
  opinions: PeerProtocolOpinion[];
  /** What came before the flight: the history's log (game/gamePast) and the ecosystems (game/gameNature); empty in most keyframes = as in the last one that had them. */
  past: string; nature: Uint8Array;
}

export interface PeerProtocolMotion {
  t: 'motion'; header: PeerProtocolHeader;
  things: PeerProtocolThing[];
  suits: PeerProtocolSuit[];
}

export interface PeerProtocolEvents {
  t: 'events'; tick: number;
  events: PeerProtocolEvent[];
}

/** Why a member differs from the host (0 = it does not), and what the host decided about it. */
export const peerProtocol_CHECK = { reason: { version: 1, world: 2, silent: 3 }, decision: { none: 0, out: 1, play: 2 } } as const;
export type PeerProtocolCheckMessage = { t: 'check'; version: string; seed: number; body: number; sum: number };
export type PeerProtocolVerdictMessage = { t: 'verdict'; found: { id: string; reason: number; decision: number }[] };

export type PeerProtocolHostMessage = PeerProtocolKeyframe | PeerProtocolMotion | PeerProtocolEvents | PeerProtocolVerdictMessage;
export type PeerProtocolGuestMessage = { t: 'input'; keys: number } | PeerProtocolCheckMessage;

/** A piece of the loaded game's save file (text), in order; `left` = pieces still to come. In pieces: WebRTC limits a message's size. */
export type PeerProtocolSaveMessage = { t: 'save'; left: number; text: string };

const KIND = { input: 1, keyframe: 2, motion: 3, events: 4, save: 5, check: 6, verdict: 7 } as const;

export function peerProtocol_encode(message: PeerProtocolHostMessage | PeerProtocolGuestMessage | PeerProtocolSaveMessage): Uint8Array {
  const w = byteBuffer_writer();
  byteBuffer_writeUint(w, KIND[message.t]);
  switch (message.t) {
    case 'input':
      byteBuffer_writeUint(w, message.keys);
      break;
    case 'check':
      byteBuffer_writeString(w, message.version);
      for (const n of [message.seed, message.body, message.sum]) byteBuffer_writeUint(w, n);
      break;
    case 'verdict':
      byteBuffer_writeUint(w, message.found.length);
      for (const f of message.found) {
        byteBuffer_writeString(w, f.id);
        for (const n of [f.reason, f.decision]) byteBuffer_writeUint(w, n);
      }
      break;
    case 'save':
      byteBuffer_writeUint(w, message.left);
      byteBuffer_writeString(w, message.text);
      break;
    case 'keyframe':
      peerProtocol_writeList(w, [message.header], peerProtocol_HEADER_FIELDS);
      byteBuffer_writeString(w, message.crewName);
      byteBuffer_writeUint(w, message.players.length);
      for (const p of message.players) {
        byteBuffer_writeString(w, p.id);
        byteBuffer_writeString(w, p.name);
        for (const n of [p.thingId, p.keys, p.prevKeys, p.ready]) byteBuffer_writeUint(w, n);
      }
      peerProtocol_writeList(w, message.things, peerProtocol_THING_FIELDS);
      peerProtocol_writeList(w, message.suits, peerProtocol_SUIT_FIELDS);
      peerProtocol_writeList(w, message.opinions, peerProtocol_OPINION_FIELDS);
      for (const text of [message.robotName, message.music, message.past]) byteBuffer_writeString(w, text);
      byteBuffer_writeBytes(w, message.nature);
      break;
    case 'motion':
      peerProtocol_writeList(w, [message.header], peerProtocol_HEADER_FIELDS);
      peerProtocol_writeList(w, message.things, peerProtocol_THING_FIELDS);
      peerProtocol_writeList(w, message.suits, peerProtocol_SUIT_FIELDS);
      break;
    case 'events':
      byteBuffer_writeUint(w, message.tick);
      byteBuffer_writeUint(w, message.events.length);
      for (const e of message.events) for (const n of [e.kind, e.a, e.b, e.c]) byteBuffer_writeInt(w, n);
      break;
  }
  return byteBuffer_done(w);
}

/** Returns null for anything malformed (never throws). */
export function peerProtocol_decode(bytes: Uint8Array): PeerProtocolHostMessage | PeerProtocolGuestMessage | null {
  try {
    const r = byteBuffer_reader(bytes);
    const kind = byteBuffer_readUint(r);
    if (kind === KIND.input) return { t: 'input', keys: byteBuffer_readUint(r) };
    if (kind === KIND.keyframe) {
      const header = peerProtocol_readList(r, peerProtocol_HEADER_FIELDS)[0] ?? peerProtocol_blank(peerProtocol_HEADER_FIELDS);
      const crewName = byteBuffer_readString(r);
      const players: PeerProtocolPlayer[] = [];
      const count = byteBuffer_readUint(r);
      for (let i = 0; i < count; i++) {
        const id = byteBuffer_readString(r);
        const name = byteBuffer_readString(r);
        const [thingId, keys, prevKeys, ready] = [0, 0, 0, 0].map(() => byteBuffer_readUint(r));
        players.push({ id, name, thingId, keys, prevKeys, ready });
      }
      const things = peerProtocol_readList(r, peerProtocol_THING_FIELDS);
      const suits = peerProtocol_readList(r, peerProtocol_SUIT_FIELDS);
      const opinions = byteBuffer_atEnd(r) ? [] : peerProtocol_readList(r, peerProtocol_OPINION_FIELDS); // older saves end here
      const [robotName, music, past] = [0, 0, 0].map(() => (byteBuffer_atEnd(r) ? '' : byteBuffer_readString(r))); // or here
      const nature = byteBuffer_atEnd(r) ? new Uint8Array(0) : byteBuffer_readBytes(r);
      return { t: 'keyframe', header, crewName, robotName, music, players, things, suits, opinions, past, nature };
    }
    if (kind === KIND.motion) {
      const header = peerProtocol_readList(r, peerProtocol_HEADER_FIELDS)[0] ?? peerProtocol_blank(peerProtocol_HEADER_FIELDS);
      return { t: 'motion', header, things: peerProtocol_readList(r, peerProtocol_THING_FIELDS), suits: peerProtocol_readList(r, peerProtocol_SUIT_FIELDS) };
    }
    if (kind === KIND.check) return { t: 'check', version: byteBuffer_readString(r), seed: byteBuffer_readUint(r), body: byteBuffer_readUint(r), sum: byteBuffer_readUint(r) };
    if (kind === KIND.verdict) {
      const found = Array.from({ length: byteBuffer_readUint(r) }, () => ({ id: byteBuffer_readString(r), reason: byteBuffer_readUint(r), decision: byteBuffer_readUint(r) }));
      return { t: 'verdict', found };
    }
    if (kind === KIND.events) {
      const tick = byteBuffer_readUint(r);
      const count = byteBuffer_readUint(r);
      const events: PeerProtocolEvent[] = [];
      for (let i = 0; i < count; i++) {
        const [k, a, b, c] = [0, 0, 0, 0].map(() => byteBuffer_readInt(r));
        events.push({ kind: k, a, b, c });
      }
      return { t: 'events', tick, events };
    }
  } catch {
    // fall through
  }
  return null;
}

/** The piece of save file if these bytes are a `save` message, else null (apart from peerProtocol_decode: it is not the flight's). */
export function peerProtocol_savePiece(bytes: Uint8Array): PeerProtocolSaveMessage | null {
  if (bytes[0] !== KIND.save) return null;
  try {
    const r = byteBuffer_reader(bytes);
    byteBuffer_readUint(r);
    return { t: 'save', left: byteBuffer_readUint(r), text: byteBuffer_readString(r) };
  } catch {
    return { t: 'save', left: 0, text: '' };
  }
}

/** An all-zero record of the given fields. */
export function peerProtocol_blank<F extends readonly string[]>(fields: F): Record<F[number], number> {
  const record = {} as Record<F[number], number>;
  for (const field of fields) record[field as F[number]] = 0;
  return record;
}

export function peerProtocol_writeRecord<F extends readonly string[]>(w: ByteBufferWriter, record: Record<F[number], number>, fields: F): void {
  for (const field of fields) byteBuffer_writeInt(w, record[field as F[number]] ?? 0);
}

export function peerProtocol_readRecord<F extends readonly string[]>(r: ByteBufferReader, fields: F): Record<F[number], number> {
  return Object.fromEntries(fields.map((field) => [field, byteBuffer_readInt(r)])) as Record<F[number], number>;
}

/** Lists carry their field count, so a newer sender's extra fields are skipped and an older sender's missing ones are 0. */
export function peerProtocol_writeList<F extends readonly string[]>(w: ByteBufferWriter, list: Record<F[number], number>[], fields: F): void {
  byteBuffer_writeUint(w, fields.length);
  byteBuffer_writeUint(w, list.length);
  for (const record of list) peerProtocol_writeRecord(w, record, fields);
}

export function peerProtocol_readList<F extends readonly string[]>(r: ByteBufferReader, fields: F): Record<F[number], number>[] {
  const fieldCount = byteBuffer_readUint(r);
  const count = byteBuffer_readUint(r);
  const list: Record<F[number], number>[] = [];
  for (let i = 0; i < count; i++) {
    const record = peerProtocol_blank(fields);
    for (let f = 0; f < fieldCount; f++) {
      const value = byteBuffer_readInt(r);
      if (f < fields.length) record[fields[f] as F[number]] = value;
    }
    list.push(record);
  }
  return list;
}
