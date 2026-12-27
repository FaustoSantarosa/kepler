// @file The robot's introduction as text over the black: who speaks and what, in the robot's color; along the bottom edge one J key per player, drawn as the HUD draws its keys (hudBand) but in the player's color, darker so that its white letter and words are read, their name over it, dim once pressed. With ?info, small and red at the right, the list it is given. Behind it, only black. Decides nothing.
import { dialogBox_CONFIG } from './dialogBox';
import { hudBand_picture } from './hudBand';
import { hudGlyph_version } from './hudGlyph';

export interface IntroScreenView {
  speaker: { name: string; color: string };
  text: string;
  /** What the keys do: "next", or "start" on the last page. */
  label: string;
  /** The key's code (KeyboardEvent.code). */
  code: string;
  players: { name: string; color: string; done: boolean; isYou: boolean }[];
  /** null = no list. */
  creatures: string[] | null;
}

let root: HTMLDivElement | null = null;
let shown = '';

/** `onPress`: this player clicked their own key. `fadeSeconds`: how slowly it comes in, if it is not on screen yet. */
export function introScreen_show(view: IntroScreenView, onPress: () => void, fadeSeconds = 0): void {
  const now = `${JSON.stringify(view)}${hudGlyph_version()}${window.devicePixelRatio}`;
  if (root && now === shown) return;
  shown = now;
  if (!root) {
    root = introScreen_part('div', 'intro');
    document.body.append(root);
    if (fadeSeconds > 0) root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fadeSeconds * 1000, easing: 'ease-in-out' });
  }
  const dialog = introScreen_part('div', 'dialog');
  dialog.dataset.dialog = 'intro';
  const speaker = introScreen_part('h2', '', view.speaker.name);
  speaker.style.color = view.speaker.color;
  const keys = introScreen_part('div', 'intro-keys');
  keys.append(...view.players.map((player) => introScreen_key(view, player, onPress)));
  const text = introScreen_part('p', 'intro-text', view.text);
  text.style.color = view.speaker.color;
  dialog.append(speaker, text);
  root.replaceChildren(dialog, keys);
  if (view.creatures) root.append(introScreen_part('div', 'intro-creatures', view.creatures.join('\n')));
}

export function introScreen_hide(): void {
  root?.remove();
  root = null;
  shown = '';
}

function introScreen_key(view: IntroScreenView, player: IntroScreenView['players'][number], onPress: () => void): HTMLElement {
  const box = introScreen_part('div', player.done ? 'intro-key done' : 'intro-key');
  const name = introScreen_part('span', 'intro-name', player.name);
  name.style.color = player.color;
  const key = document.createElement('canvas');
  hudBand_picture(key, view.code, view.label, introScreen_shade(player.color, dialogBox_CONFIG.introKeys.shade));
  if (player.isYou && !player.done) {
    key.style.cursor = 'pointer';
    key.addEventListener('click', onPress);
  }
  box.append(name, key);
  return box;
}

/** A '#rrggbb' color darkened to this share of its light. */
function introScreen_shade(color: string, share: number): string {
  return `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * share))})`;
}

/** An element with a class and a text (never HTML: names are typed by players). */
function introScreen_part<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const part = document.createElement(tag);
  part.className = className;
  part.textContent = text;
  return part;
}
