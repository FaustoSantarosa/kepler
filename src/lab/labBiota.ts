// @file The biota lab (dev only): seed -> the run's species with their genome numbers, and their shapes on a turntable.
//
// Click a planet row to show only its species. Uses the real generator (lifeSpecies) and renderer (renderLineup).
import { lifeSpecies_generate } from '../client/game/lifeSpecies';
import type { LifeSpeciesDef } from '../client/game/lifeSpecies';
import { lifeSpecies_type } from '../client/game/lifeSpecies';
import { worldSystem_generate } from '../client/game/worldSystem';
import { renderLineup_show } from '../client/render/renderLineup';

const panel = document.getElementById('panel') as HTMLElement;
const view = document.getElementById('world') as HTMLElement;

function labBiota_show(seed: number, body: number): void {
  const system = worldSystem_generate(seed);
  const all = lifeSpecies_generate(seed, system);
  const shown = body < 0 ? all : all.filter((s) => s.home === body || s.visits.includes(body));
  renderLineup_show(view, shown.map((s) => ({ typeKey: s.typeKey, look: { ...s.look, size: s.look.size / 100 } })));

  const planets = system.bodies
    .filter((b) => b.kind !== 'star')
    .map((b) => {
      const n = all.filter((s) => s.home === b.index).length;
      const mark = b.index === system.landing ? ' class="landing"' : '';
      return `<tr data-body="${b.index}"${mark}><td>${b.name}</td><td>${b.kind}</td><td>${b.air}</td><td>${b.temperature}°</td><td>${n} species</td></tr>`;
    })
    .join('');
  const rows = shown.map(labBiota_row).join('');
  panel.innerHTML = `
    <h1>Biota lab — seed <input id="seed" value="${seed}" size="8" /> <button id="go">Go</button> <button id="all">All</button></h1>
    <p>Click a planet (green = landing). ${shown.length} species shown of ${all.length}. Turntable: left to right, row by row.</p>
    <table>${planets}</table>
    <table><tr><td>name</td><td>int</td><td>habitat</td><td>diet</td><td>anger</td><td>empathy</td><td>crew</td><td>move</td><td>pop</td><td>health</td><td>dies →</td></tr>${rows}</table>`;
  (document.getElementById('go') as HTMLElement).onclick = () => labBiota_open(Number((document.getElementById('seed') as HTMLInputElement).value), -1);
  (document.getElementById('all') as HTMLElement).onclick = () => labBiota_open(seed, -1);
  for (const tr of panel.querySelectorAll<HTMLElement>('tr[data-body]')) tr.onclick = () => labBiota_open(seed, Number(tr.dataset.body));
}

function labBiota_row(s: LifeSpeciesDef): string {
  const type = lifeSpecies_type(s);
  const visits = s.visits.length ? ` (visits ${s.visits.join(',')})` : '';
  return `<tr><td>${s.name}${visits}</td><td>${s.intelligence}</td><td>${s.habitat}</td><td>${s.diet}</td><td>${s.anger}</td><td>${s.empathy}</td><td>${s.crewRelation}</td><td>${s.moveEvery || '-'}</td><td>${s.population}</td><td>${type.maxHealth}</td><td>${type.deathResult}</td></tr>`;
}

function labBiota_open(seed: number, body: number): void {
  history.replaceState(null, '', `?seed=${seed}${body >= 0 ? `&body=${body}` : ''}`);
  labBiota_show(seed, body);
}

const params = new URLSearchParams(location.search);
labBiota_show(Number(params.get('seed') ?? 1), Number(params.get('body') ?? -1));
