// @file A small frames-per-second readout under the score and version, top right (shown with the ?fps test flag): fps, slowest frame, render scale, graphics quality.

let box: HTMLDivElement | null = null;
let frames = 0;
let slowest = 0;
let since = 0;

/** Each frame: count it; about twice a second, show the rate. `scale` = the renderer's resolution scale (1 = full), `quality` its mode. */
export function fpsMeter_frame(time: number, dt: number, scale: number, quality: string): void {
  if (!box) {
    box = document.createElement('div');
    box.className = 'fps-meter'; // placed in app/style.css, just under .version
    document.body.appendChild(box);
    since = time;
  }
  frames++;
  slowest = Math.max(slowest, dt);
  if (time - since < 500) return;
  const fps = (frames * 1000) / (time - since);
  box.textContent = `${fps.toFixed(0)} fps · worst ${(slowest * 1000).toFixed(0)} ms · res ${Math.round(scale * 100)}% · ${quality}`;
  frames = 0;
  slowest = 0;
  since = time;
}
