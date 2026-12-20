// @file The microphone mute key (M): reports each press. Kept out of the game keys: it never reaches the game state.

export const inputVoiceKey_CODE = 'KeyM';

export function inputVoiceKey_start(onToggle: () => void): void {
  window.addEventListener('keydown', (event) => {
    if (event.code !== inputVoiceKey_CODE || event.repeat) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    onToggle();
  });
}
