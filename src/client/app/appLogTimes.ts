// @file How long each part of the game's own JavaScript took since last asked (ms), for the ?log test flag (appLog).

export type AppLogTimesPart = 'tick' | 'view' | 'hud';

const spent: Record<AppLogTimesPart, number> = { tick: 0, view: 0, hud: 0 };

/** Runs a part of the game and adds up its time. */
export function appLogTimes_run(part: AppLogTimesPart, work: () => void): void {
  const start = performance.now();
  work();
  spent[part] += performance.now() - start;
}

/** The time of each part since the last call. */
export function appLogTimes_take(): Record<AppLogTimesPart, number> {
  const taken = { ...spent };
  spent.tick = spent.view = spent.hud = 0;
  return taken;
}
