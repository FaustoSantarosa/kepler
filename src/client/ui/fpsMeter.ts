// @file A small frames-per-second readout in a corner (shown with the ?fps test flag): fps, slowest frame, render scale.

let box: HTMLDivElement | null = null;
let frames = 0;
let slowest = 0;
let since = 0;

/** Each frame: count it; about twice a second, show the rate. `scale` = the renderer's resolution scale (1 = full). */
export function fpsMeter_frame(time: number, dt: number, scale: number): void {
  if (!box) {
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:50;padding:2px 8px;border-radius:6px;background:#0008;color:#fff;font:12px monospace;pointer-events:none';
    document.body.appendChild(box);
    since = time;
  }
  frames++;
  slowest = Math.max(slowest, dt);
  if (time - since < 500) return;
  const fps = (frames * 1000) / (time - since);
  box.textContent = `${fps.toFixed(0)} fps · worst ${(slowest * 1000).toFixed(0)} ms · res ${Math.round(scale * 100)}%`;
  frames = 0;
  slowest = 0;
  since = time;
}
