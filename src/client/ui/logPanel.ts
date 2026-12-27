// @file The ?log test flag's small readout, bottom middle: a button to mark a moment (F9) and one to download the log (F8). Decides nothing: appLog hands it what they do.

let message: HTMLSpanElement | null = null;
let timer = 0;

export function logPanel_show(actions: { onMark: () => void; onDownload: () => void }): void {
  const box = document.createElement('div');
  box.className = 'log-panel'; // placed in app/style.css
  message = document.createElement('span');
  message.textContent = 'recording';
  box.append(message, logPanel_button('F9 mark a jitter', actions.onMark), logPanel_button('F8 download log', actions.onDownload));
  document.body.append(box);
}

/** Says something for a moment. */
export function logPanel_flash(text: string): void {
  if (!message) return;
  message.textContent = text;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (message) message.textContent = 'recording';
  }, 2000);
}

function logPanel_button(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', () => {
    button.blur(); // or the game's keys would press it again
    onClick();
  });
  return button;
}
