// @file What a light's color means, the same everywhere in the game (user 2026-12-23): cyan = oxygen, yellow = battery / power, orange = fuel and thrust, purple = computation and books, red = a laser firing, green = uranium / a reactor.
//
// Every new light takes its color here. The oxygen tank's discs still have theirs in renderModels.config.json
// (`oxygenLight`, the same cyan), and so do a book's pages and letters (`book`, the same purple).

/** `color`: the lit surface; `glow`: its halo. */
export interface RenderLightColorsLight {
  name: string;
  color: number;
  glow: number;
}

export const renderLightColors_MEANING = {
  oxygen: { name: 'cyan', color: 0x7ff6ff, glow: 0x3fe6ff },
  power: { name: 'yellow', color: 0xffe860, glow: 0xffd000 },
  fuel: { name: 'orange', color: 0xffb35a, glow: 0xff7a1a },
  computation: { name: 'purple', color: 0xc98aff, glow: 0x9a3cff },
  reactor: { name: 'green', color: 0x6dff5a, glow: 0x22ff2e },
  laser: { name: 'red', color: 0xff3a2a, glow: 0xff1a00 },
} satisfies Record<string, RenderLightColorsLight>;
