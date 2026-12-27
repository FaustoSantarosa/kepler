// @file The color of each raw material and the ink that reads on it: the bubbles over things on the ground (decision 0124). The rule of every label: things are ink on their color; whoever speaks is their color on black.

/** By gameMaterials key: rust, polished copper, sulfur's dull yellow-green, coal, salt, blue steel, uranium glass, a bright yellow, sand. Purple is no material's: it is the records'. */
const BACK: Record<string, string> = {
  iron: '#a3402a', copper: '#f08a2c', sulfur: '#a8b356', carbon: '#1d1f24', sodium: '#f6efdb', nickel: '#6f93b3', uranium: '#3fc24a', lithium: '#ffd91f', silicon: '#d9bb94',
};
/** Books, black boxes, dead robots: their title while one reads or listens to them. */
export const matterColors_RECORD = '#6b2fd6';

const BLACK = '#000000';
const WHITE = '#ffffff';
/** Relative luminance where black and white read equally well on a color (WCAG). */
const EVEN = 0.179;

export function matterColors_back(material: string): string {
  return BACK[material] ?? BLACK;
}

/** Black or white, whichever reads better on a '#rrggbb' color. */
export function matterColors_ink(back: string): string {
  const n = parseInt(back.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > EVEN ? BLACK : WHITE;
}
