// @file A small readout of the current planet or moon (shown with the ?info test flag): lines of plain text, top right
// under the version (and the fps meter). Decides nothing: appInfo hands it the lines.

let box: HTMLDivElement | null = null;
let shown = '';

/** Shows these lines (null hides the box). */
export function infoPanel_show(lines: string[] | null): void {
  if (!box) {
    box = document.createElement('div');
    box.className = 'info-panel'; // placed in app/style.css, under .fps-meter
    document.body.appendChild(box);
  }
  const text = lines ? lines.join('\n') : '';
  box.style.display = lines ? '' : 'none';
  if (text !== shown) box.textContent = text; // textContent: never HTML
  shown = text;
}
