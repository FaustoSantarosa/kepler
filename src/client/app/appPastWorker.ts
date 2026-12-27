// @file A Web Worker of the past: the ecosystems of some CBs, lived a year at a time when asked (app/appPast), so the page never stops.
import type { GamePastFolkAct } from '../game/gamePastFolk';
import type { GamePastNature, GamePastNatureReport } from '../game/gamePastNature';
import { gamePastNature_digest, gamePastNature_make, gamePastNature_report, gamePastNature_year } from '../game/gamePastNature';
import { worldSystemRoll_generate } from '../game/worldSystemRoll';

/** begin: makes its CBs; year: `acts` = what the history did to each since (by body index), then `steps` steps; end: the acts of the last year, and the ecosystems written down. */
export type AppPastWorkerAsk =
  | { t: 'begin'; seed: number; bodies: number[]; steps: number }
  | { t: 'year' | 'end'; acts: GamePastFolkAct[][]; steps: number };
export interface AppPastWorkerReply {
  reports: GamePastNatureReport[];
  digests: [number, Uint8Array][];
}

const port = self as unknown as { onmessage: (event: MessageEvent<AppPastWorkerAsk>) => void; postMessage: (reply: AppPastWorkerReply) => void };
let mine: GamePastNature[] = [];

port.onmessage = ({ data }) => {
  let reports: GamePastNatureReport[];
  if (data.t === 'begin') {
    const system = worldSystemRoll_generate(data.seed);
    mine = data.bodies.map((body) => gamePastNature_make(system, body, data.steps));
    reports = mine.map(gamePastNature_report);
  } else {
    reports = mine.map((n) => gamePastNature_year(n, data.acts[n.body], data.t === 'end' ? 0 : data.steps));
  }
  port.postMessage({ reports, digests: data.t === 'end' ? mine.map((n) => [n.body, gamePastNature_digest(n)]) : [] });
};
