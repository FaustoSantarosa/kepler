// @file Turns between a body's own frame (its surface, spinning about its own +Y, leaning by its axial tilt) and the
// solar system's frame. Integers only (landing, take-off).
import { gameTrig_ONE, gameTrig_cos, gameTrig_sin } from './gameTrig';
import type { WorldSystemBody } from './worldSystem';

/**
 * A direction or offset in a body's own frame (its surface; spin about its own +Y) → the system frame, at spin
 * angle `spin` (worldSystem_spin). Integers: vectors scaled however the caller likes.
 */
export function worldSystemFrame_toSystem(body: WorldSystemBody, spin: number, v: [number, number, number]): [number, number, number] {
  const cos = gameTrig_cos(spin);
  const sin = gameTrig_sin(spin);
  const x = Math.trunc((v[0] * cos - v[2] * sin) / gameTrig_ONE);
  const z = Math.trunc((v[2] * cos + v[0] * sin) / gameTrig_ONE);
  const tc = gameTrig_cos(body.axisTilt);
  const ts = gameTrig_sin(body.axisTilt);
  return [x, Math.trunc((v[1] * tc - z * ts) / gameTrig_ONE), Math.trunc((v[1] * ts + z * tc) / gameTrig_ONE)];
}

/** The inverse of worldSystemFrame_toSystem: a system-frame offset → the body's own frame. */
export function worldSystemFrame_toBody(body: WorldSystemBody, spin: number, v: [number, number, number]): [number, number, number] {
  const tc = gameTrig_cos(body.axisTilt);
  const ts = gameTrig_sin(body.axisTilt);
  const y = Math.trunc((v[1] * tc + v[2] * ts) / gameTrig_ONE);
  const z = Math.trunc((v[2] * tc - v[1] * ts) / gameTrig_ONE);
  const cos = gameTrig_cos(spin);
  const sin = gameTrig_sin(spin);
  return [Math.trunc((v[0] * cos + z * sin) / gameTrig_ONE), y, Math.trunc((z * cos - v[0] * sin) / gameTrig_ONE)];
}
