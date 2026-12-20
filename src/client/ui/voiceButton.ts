// @file The small microphone button (bottom-left corner): shows mic on / muted / no mic; reports clicks.

export interface VoiceButtonView {
  visible: boolean;
  /** false when this browser has no microphone (or it was refused): the button is shown disabled. */
  hasMic: boolean;
  muted: boolean;
}

let button: HTMLButtonElement | null = null;

export function voiceButton_mount(container: HTMLElement, onToggle: () => void): void {
  button = document.createElement('button');
  button.type = 'button';
  button.className = 'voice-button secondary';
  button.hidden = true;
  button.addEventListener('click', () => {
    onToggle();
    button?.blur(); // so Space/keys keep going to the game
  });
  container.appendChild(button);
}

export function voiceButton_show(view: VoiceButtonView): void {
  if (!button) return;
  button.hidden = !view.visible;
  button.disabled = !view.hasMic;
  button.classList.toggle('muted', view.hasMic && view.muted);
  button.textContent = !view.hasMic ? '🎙 no mic' : view.muted ? '🎙 muted (M)' : '🎙 on (M)';
  button.title = view.hasMic ? 'Mute or unmute your microphone (M)' : 'No microphone: you can still hear the crew';
}
