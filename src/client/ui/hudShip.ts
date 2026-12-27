// @file The crew ship's levels while the player is in it: round lights for fuel, oxygen, battery and reactor, from the top down, as many as the ship itself has of each color (fuel: two per thruster); lit from the left. The reactor's are all on or all off.
//
// In the top left corner, where the local map is on foot; more than `perLine` go on in the next line. They come and go
// with the map seen from above (hudShift `spread`).
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG } from './hudDraw';
import type { HudViewShip } from './hudView';

interface HudShipRow {
  color: string;
  count: number;
  lit: number;
}

function hudShip_rows({ fuel, oxygen, battery, reactor, lights }: HudViewShip): HudShipRow[] {
  const { colors } = hudDraw_CONFIG;
  const hudShip_row = (color: string, level: number, count: number, round = Math.ceil): HudShipRow => ({ color, count, lit: round(Math.max(0, level) * count + (round === Math.ceil ? -1e-6 : 1e-6)) });
  const power = hudShip_row(colors.battery, battery, lights.battery, Math.floor); // whole ones only, as on the ship's tip
  return [
    hudShip_row(colors.jet, fuel, lights.thrusters * 2),
    hudShip_row(colors.oxygen, oxygen, lights.oxygen),
    { ...power, count: Math.max(power.count, power.lit) }, // loose batteries charge it over its own
    hudShip_row(colors.healthGood, reactor ? 1 : 0, lights.reactor),
  ];
}

/** Everything the lights' picture depends on, as text. */
export function hudShip_key(ship: HudViewShip, shown: number): string {
  return `${shown.toFixed(2)}|${hudShip_rows(ship).map((r) => `${r.lit}/${r.count}`)}`;
}

/** Where they are: as far from the screen's edges as the rest of the HUD. */
export function hudShip_box(ship: HudViewShip): { x: number; y: number; w: number; h: number } {
  const { layout, shipLevels: s } = hudDraw_CONFIG;
  const rows = hudShip_rows(ship);
  const step = s.radius * 2 + s.gap;
  const lines = rows.reduce((sum, r) => sum + Math.ceil(r.count / s.perLine), 0);
  return { x: layout.margin, y: layout.margin, w: step * s.perLine, h: lines * step + rows.length * s.rowGap };
}

/** The lights that are off are dim. `shown`: 0..1. */
export function hudShip_draw(f: HudDrawFrame, ship: HudViewShip, shown: number): void {
  const { g } = f;
  const { layout, shipLevels: s } = hudDraw_CONFIG;
  const step = s.radius * 2 + s.gap;
  let y = layout.margin + s.radius;
  for (const { color, count, lit } of hudShip_rows(ship)) {
    g.fillStyle = color;
    for (let i = 0; i < count; i++) {
      g.globalAlpha = shown * (i < lit ? 1 : s.offOpacity);
      g.beginPath();
      g.arc(layout.margin + s.radius + (i % s.perLine) * step, y + Math.floor(i / s.perLine) * step, s.radius, 0, Math.PI * 2);
      g.fill();
    }
    y += Math.ceil(count / s.perLine) * step - s.gap + s.rowGap;
  }
  g.globalAlpha = 1;
}
