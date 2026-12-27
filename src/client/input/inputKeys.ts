// @file Keyboard input: tracks pressed keys and turns them into the `keys` bitmask through the player's bindings.
import type { PeerProtocolKeyName } from '../../shared/peerProtocol';
import { peerProtocol_KEY } from '../../shared/peerProtocol';

/** Physical key codes (KeyboardEvent.code) for each game key. Several codes may share one game key. */
export type InputKeysBindings = Record<PeerProtocolKeyName, string[]>;

export const inputKeys_DEFAULT_BINDINGS: InputKeysBindings = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA'],
  right: ['KeyD'],
  turnLeft: ['KeyQ', 'ArrowLeft'],
  turnRight: ['KeyE', 'ArrowRight'],
  jump: ['KeyL', 'Space'],
  leftHand: ['KeyJ'],
  rightHand: ['KeyK'],
  pause: ['KeyP', 'Escape'],
};

const pressed = new Set<string>();
/** Keys pressed since the last read: a tap shorter than a tick still counts once. */
const tapped = new Set<string>();
let bindings: InputKeysBindings = inputKeys_DEFAULT_BINDINGS;
/** While set, the next key press is reported here instead of playing (rebinding a key). */
let capture: ((code: string) => void) | null = null;

export function inputKeys_start(): void {
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return; // typing a nickname is not walking
    if (capture) {
      event.preventDefault();
      const report = capture;
      capture = null;
      report(event.code);
      return;
    }
    pressed.add(event.code);
    tapped.add(event.code);
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', () => pressed.clear());
}

export function inputKeys_setBindings(next: InputKeysBindings): void {
  bindings = { ...inputKeys_DEFAULT_BINDINGS, ...next };
}

export function inputKeys_bindings(): InputKeysBindings {
  return bindings;
}

/** The bindings with `code` as the only key of `name`; an action that had it gets the first key `name` had instead (a swap). */
export function inputKeys_rebound(from: InputKeysBindings, name: PeerProtocolKeyName, code: string): InputKeysBindings {
  const old = from[name].find((c) => c !== code);
  const next = { ...from };
  for (const other of Object.keys(from) as PeerProtocolKeyName[]) {
    if (other !== name && old) next[other] = from[other].map((c) => (c === code ? old : c));
  }
  next[name] = [code];
  return next;
}

/** The next physical key pressed goes to `onKey` (for the controls screen); null: stop waiting for one. */
export function inputKeys_captureNext(onKey: ((code: string) => void) | null): void {
  capture = onKey;
}

/** Whether the next key press is for the controls screen. */
export function inputKeys_isCapturing(): boolean {
  return capture !== null;
}

/** The game keys held down right now (bitmask, peerProtocol_KEY), without using up taps: the HUD's key caps. */
export function inputKeys_held(): number {
  let keys = 0;
  for (const name of Object.keys(peerProtocol_KEY) as PeerProtocolKeyName[]) if (bindings[name].some((code) => pressed.has(code))) keys |= peerProtocol_KEY[name];
  return keys;
}

/** The current game keys as a bitmask (peerProtocol_KEY). */
export function inputKeys_read(): number {
  let keys = 0;
  for (const name of Object.keys(peerProtocol_KEY) as PeerProtocolKeyName[]) {
    if (bindings[name].some((code) => pressed.has(code) || tapped.has(code))) keys |= peerProtocol_KEY[name];
  }
  tapped.clear();
  return keys;
}
