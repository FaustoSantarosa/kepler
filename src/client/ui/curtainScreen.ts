// @file A black curtain over the whole page: closes and opens slowly (from the waiting room into the flight; the robot's introduction is shown over it, ui/introScreen).
let curtain: HTMLDivElement | null = null;
let timer = 0;

/** Fades to black, then calls `done`. */
export function curtainScreen_close(seconds: number, done: () => void): void {
  curtainScreen_fade('0', '1', seconds, done);
}

/** Black at once, and stays. */
export function curtainScreen_shut(): void {
  curtainScreen_fade('1', '1', 0, () => undefined);
}

/** The menus over the black instead of under it. */
export function curtainScreen_under(on: boolean): void {
  document.body.classList.toggle('over-curtain', on);
}

/** Fades from black to what is behind, then calls `done`. */
export function curtainScreen_open(seconds: number, done: () => void): void {
  curtainScreen_fade('1', '0', seconds, () => {
    curtainScreen_remove();
    done();
  });
}

/** Gone at once; whatever it was about to do is not done. */
export function curtainScreen_remove(): void {
  window.clearTimeout(timer);
  curtain?.remove();
  curtain = null;
}

function curtainScreen_fade(from: string, to: string, seconds: number, done: () => void): void {
  window.clearTimeout(timer);
  if (!curtain) {
    curtain = document.createElement('div');
    curtain.className = 'curtain'; // placed in app/style.css
    document.body.append(curtain);
  }
  curtain.style.transition = 'none';
  curtain.style.opacity = from;
  void curtain.offsetWidth; // the browser takes the start in before the change
  curtain.style.transition = `opacity ${seconds}s ease-in-out`;
  curtain.style.opacity = to;
  timer = window.setTimeout(done, seconds * 1000); // a timer, not the transition's end: a tab in the background has none
}
