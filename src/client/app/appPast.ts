// @file Makes the past of a new flight in the browser (decision 0086): the ecosystems in Web Workers, the history here, year by year together. One at a time, kept until another is asked for; it can be begun before take-off (the waiting room).
import { gameNature_new } from '../game/gameNature';
import { gamePast_airs, gamePast_begin, gamePast_close, gamePast_length, gamePast_year } from '../game/gamePast';
import type { GameSetupPast } from '../game/gameSetup';
import { worldSystemRoll_generate } from '../game/worldSystemRoll';
import type { AppPastWorkerAsk, AppPastWorkerReply } from './appPastWorker';

interface AppPastJob {
  seed: number;
  minutes: number;
  /** 0..1 */
  progress: number;
  workers: Worker[];
  made: Promise<GameSetupPast>;
}

let job: AppPastJob | null = null;

/** The past of a world, `minutes` long. Every call gives its own copy of the ecosystems. */
export async function appPast_make(seed: number, minutes: number): Promise<GameSetupPast> {
  const { past, nature } = await appPast_prepare(seed, minutes);
  return { past, nature: nature && gameNature_new(nature.digests, nature.airs) };
}

/** Begins it now, to have it sooner. */
export function appPast_prepare(seed: number, minutes: number): Promise<GameSetupPast> {
  if (job?.seed !== seed || job.minutes !== minutes) {
    appPast_drop();
    const next: AppPastJob = { seed, minutes, progress: 0, workers: [], made: Promise.resolve({ past: null, nature: null }) };
    job = next;
    next.made = appPast_run(next).finally(() => appPast_stop(next));
    next.made.catch(() => job === next && (job = null)); // the next one who asks tries again
  }
  return job!.made;
}

/** How much of the one asked for is done, 0..1. */
export function appPast_progress(): number {
  return job?.progress ?? 0;
}

function appPast_drop(): void {
  if (job) appPast_stop(job);
  job = null;
}

function appPast_stop(which: AppPastJob): void {
  for (const worker of which.workers) worker.terminate();
  which.workers = [];
}

async function appPast_run(mine: AppPastJob): Promise<GameSetupPast> {
  const system = worldSystemRoll_generate(mine.seed);
  const { years, steps } = gamePast_length(mine.minutes);
  // The biggest CBs first, each to the worker with the least to do.
  const bodies = system.bodies.filter((b) => b.kind !== 'star').sort((a, b) => b.size - a.size || a.index - b.index);
  const share = Array.from({ length: Math.max(1, Math.min(bodies.length, (navigator.hardwareConcurrency || 4) - 1)) }, () => ({ cells: 0, bodies: [] as number[] }));
  for (const body of bodies) {
    const least = share.reduce((a, b) => (b.cells < a.cells ? b : a));
    least.cells += body.size ** 2;
    least.bodies.push(body.index);
  }
  mine.workers = share.map(() => new Worker(new URL('./appPastWorker.ts', import.meta.url), { type: 'module' }));
  const appPast_all = async (ask: (i: number) => AppPastWorkerAsk): Promise<AppPastWorkerReply> => {
    const replies = await Promise.all(mine.workers.map((worker, i) => appPast_ask(worker, ask(i))));
    return { reports: replies.flatMap((r) => r.reports).sort((a, b) => a.body - b.body), digests: replies.flatMap((r) => r.digests).sort((a, b) => a[0] - b[0]) };
  };
  const first = await appPast_all((i) => ({ t: 'begin', seed: mine.seed, bodies: share[i].bodies, steps: years * steps }));
  const session = gamePast_begin(system, first.reports, mine.minutes);
  for (let year = 1; year <= years; year++) {
    gamePast_year(session, (await appPast_all(() => ({ t: 'year', acts: session.acts, steps }))).reports);
    mine.progress = year / years;
  }
  gamePast_close(session);
  const { digests } = await appPast_all(() => ({ t: 'end', acts: session.acts, steps: 0 }));
  return { past: session.past, nature: gameNature_new(new Map(digests), gamePast_airs(system, session.past)) };
}

function appPast_ask(worker: Worker, ask: AppPastWorkerAsk): Promise<AppPastWorkerReply> {
  return new Promise((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<AppPastWorkerReply>) => resolve(event.data);
    worker.onerror = (event) => reject(new Error(event.message || 'worker failed'));
    worker.postMessage(ask);
  });
}
