// @file The look of what anyone says in 3D (speechBubble.css): writes the `speech` numbers and the HUD's black and white of hudScreen.config.json as CSS values on the page. The bubbles are the opposite of the north arrow: black with white words by day, white with black words at night; never the emergency red.
import { hudDraw_CONFIG, hudDraw_size } from './hudDraw';

/** Called at the start, and by the interface lab after an edit. */
export function speechBubble_apply(): void {
  const { speech, colors } = hudDraw_CONFIG;
  const size = hudDraw_size();
  const values: Record<string, string> = {
    font: `${speech.font * size}px`, line: String(speech.lineHeight), width: `${speech.maxWidth * size}px`, pad: `${speech.padY * size}px ${speech.padX * size}px`,
    radius: `${speech.radius * size}px`, tip: `${speech.tip * size}px`, ink: colors.ink, paper: colors.paper,
  };
  for (const [name, value] of Object.entries(values)) document.documentElement.style.setProperty(`--speech-${name}`, value);
}

/** Whether it is night by the HUD's rule (colors.nightAt), when its black and white swap. */
export function speechBubble_isNight(night: number): boolean {
  return night > hudDraw_CONFIG.colors.nightAt;
}
