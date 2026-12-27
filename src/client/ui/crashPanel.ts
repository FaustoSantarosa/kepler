// @file The crash panel: shown on top of everything when the game breaks, with a report to copy (seed, place, error) and a
// link that starts the same world again. Decides nothing: appCrash hands it the text.
import { uiText_t } from './uiText';

let box: HTMLDivElement | null = null;

/** Shows the report (plain text) and the link that replays its seed (null: no world yet). */
export function crashPanel_show(report: string, replayLink: string | null): void {
  box?.remove();
  const panel = document.createElement('div');
  panel.className = 'crash-panel'; // placed in app/style.css
  const title = document.createElement('strong');
  title.textContent = uiText_t('crashTitle');
  const text = document.createElement('pre');
  text.textContent = report; // textContent: never HTML
  const copy = crashPanel_button(uiText_t('crashCopy'), () => {
    navigator.clipboard?.writeText(report).then(
      () => (copy.textContent = uiText_t('crashCopied')),
      () => {}, // clipboard blocked: the text can still be selected by hand
    );
  });
  const buttons = document.createElement('div');
  buttons.append(copy);
  if (replayLink) buttons.append(crashPanel_button(uiText_t('crashReplay'), () => location.assign(replayLink)));
  buttons.append(crashPanel_button(uiText_t('close'), () => panel.remove()));
  panel.append(title, text, buttons);
  document.body.append(panel);
  box = panel;
}

function crashPanel_button(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}
