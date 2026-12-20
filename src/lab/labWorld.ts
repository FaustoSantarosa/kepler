// @file The world lab (dev only): seed + difficulty -> solar system table, landing planet from orbit with its things. Drag to turn.
import { config_Z_UNIT_SIZE } from '../shared/config';
import type { GameState } from '../client/game/gameState';
import { gameSetup_new } from '../client/game/gameSetup';
import { gameView_sky, gameView_things, gameView_world } from '../client/game/gameView';
import { thingTypes_get } from '../client/game/thingTypes';
import { renderSky_cloudCount, renderSky_color, renderSky_fromIntegers, renderSky_grassColor, renderSky_palette } from '../client/render/renderSky';
import { renderWorld_create, renderWorld_draw, renderWorld_setScene } from '../client/render/renderWorld';

const panel = document.getElementById('panel') as HTMLElement;
let state: GameState | null = null;
let yaw = 0;
let pitch = 0.4;
let distance = 32;
let tickOffset = 0;
let last = 0;

function labWorld_start(): void {
  renderWorld_create(document.getElementById('world') as HTMLElement);
  const params = new URLSearchParams(location.search);
  labWorld_generate(Number(params.get('seed') ?? 1), Number(params.get('difficulty') ?? 5));
  let dragging = false;
  window.addEventListener('pointerdown', (e) => (dragging = !(e.target as HTMLElement).closest('#panel')));
  window.addEventListener('pointerup', () => (dragging = false));
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    yaw -= e.movementX * 0.01;
    pitch = Math.max(-1.4, Math.min(1.4, pitch + e.movementY * 0.01));
  });
  window.addEventListener('wheel', (e) => (distance = Math.max(12, Math.min(200, distance * (e.deltaY > 0 ? 1.1 : 0.9)))));
  requestAnimationFrame(labWorld_frame);
}

function labWorld_generate(seed: number, difficulty: number): void {
  state = gameSetup_new(seed, difficulty, [{ id: 'lab', name: 'Lab' }], 'Lab');
  const planet = state.planet;
  renderWorld_setScene({
    ...gameView_world(state),
    radius: state.grid.subdivision / 2,
    zUnitSize: config_Z_UNIT_SIZE,
    palette: renderSky_palette(planet.hue, planet.air),
    seaLevel: planet.hasSea ? planet.seaLevel : null,
    cloudLevel: planet.layers >= 3 && planet.air !== 'none' ? 520 : null,
    skyColor: renderSky_color(planet.air),
    looks: new Map(),
    grassColor: renderSky_grassColor(planet.hue),
    wind: planet.air === 'none' ? 0 : 1,
    clouds: { count: renderSky_cloudCount(planet.air), seed: seed + planet.bodyIndex * 7919, altitude: 4.5, color: 0xffffff },
  });
  labWorld_panel(seed, difficulty);
}

function labWorld_panel(seed: number, difficulty: number): void {
  if (!state) return;
  const s = state;
  const counts = new Map<string, number>();
  for (const t of s.things.values()) if (t.holder === 0) counts.set(thingTypes_get(t.type).key, (counts.get(thingTypes_get(t.type).key) ?? 0) + 1);
  const ground = [...s.ground];
  const rows = s.system.bodies
    .map((b) => `<tr class="${b.index === s.system.landing ? 'landing' : ''}"><td>${b.index}</td><td>${b.kind}</td><td>${b.name}</td><td>n${b.size}</td><td>${b.air}${b.breathable ? ' ✓' : ''}</td><td>${b.temperature}°</td><td>g${b.gravity}/${b.gravityEvery}</td></tr>`)
    .join('');
  panel.innerHTML = `
    <h1>World lab <small>(dev only)</small></h1>
    <div>Seed <input id="seed" type="number" value="${seed}" style="width:110px" />
    Difficulty <select id="difficulty">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<option ${d === difficulty ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
    <div style="margin-top:6px"><button id="go">Generate</button> <button id="next">Next seed</button> <button id="time">+1 hour</button></div>
    <table>${rows}</table>
    <table>
      <tr><td>Landing planet</td><td>${s.planet.name} (${s.grid.cellCount} cells)</td></tr>
      <tr><td>Air / oxygen</td><td>${s.planet.air} / ${s.planet.oxygen}/3 ${s.planet.breathable ? '(breathable)' : ''}</td></tr>
      <tr><td>Temperature / radiation</td><td>${s.planet.temperature}°C / ${s.planet.radiation}/9</td></tr>
      <tr><td>Sea</td><td>${s.planet.hasSea ? `level ${s.planet.seaLevel}` : 'none'}</td></tr>
      <tr><td>Ground</td><td>${Math.min(...ground)} … ${Math.max(...ground)} z units</td></tr>
      <tr><td>Day</td><td>${Math.round(s.planet.dayTicks / 1200)} min</td></tr>
      <tr><td>Layers / interference</td><td>${s.planet.layers} / ${s.planet.interference}</td></tr>
      <tr><td>Crash severity</td><td>${s.header.crashSeverity || 'landed'}</td></tr>
      <tr><td>Things</td><td>${[...counts].map(([k, n]) => `${k} ${n}`).join(', ')}</td></tr>
    </table>`;
  const labWorld_read = () => [Number((document.getElementById('seed') as HTMLInputElement).value), Number((document.getElementById('difficulty') as HTMLSelectElement).value)];
  (document.getElementById('go') as HTMLElement).onclick = () => labWorld_generate(labWorld_read()[0], labWorld_read()[1]);
  (document.getElementById('next') as HTMLElement).onclick = () => labWorld_generate(labWorld_read()[0] + 1, labWorld_read()[1]);
  (document.getElementById('time') as HTMLElement).onclick = () => (tickOffset += 20 * 3600);
}

function labWorld_frame(time: number): void {
  const dt = Math.min((time - last) / 1000, 0.1);
  last = time;
  if (state) {
    state.header.tick = tickOffset + Math.floor(time / 50);
    renderWorld_draw({ things: gameView_things(state), followId: 0, sky: renderSky_fromIntegers(gameView_sky(state)), overview: { yaw, pitch, distance } }, dt);
  }
  requestAnimationFrame(labWorld_frame);
}

labWorld_start();
