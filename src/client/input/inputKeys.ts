// @file Keyboard input: tracks pressed keys and turns them into a move/turn intent.

export interface InputKeysIntent {
  /** 1 = forward, -1 = back. */
  move: number;
  /** 1 = left, -1 = right. */
  turn: number;
}

const pressed = new Set<string>();

export function inputKeys_start(): void {
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement) return; // typing a nickname is not walking
    pressed.add(event.code);
  });
  window.addEventListener('keyup', (event) => pressed.delete(event.code));
  window.addEventListener('blur', () => pressed.clear());
}

export function inputKeys_read(): InputKeysIntent {
  const forward = pressed.has('KeyW') || pressed.has('ArrowUp');
  const back = pressed.has('KeyS') || pressed.has('ArrowDown');
  const left = pressed.has('KeyA') || pressed.has('ArrowLeft');
  const right = pressed.has('KeyD') || pressed.has('ArrowRight');
  return { move: Number(forward) - Number(back), turn: Number(left) - Number(right) };
}
