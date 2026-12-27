// @file The words a teller has for things: what it calls each CB (a god, a name, a planet or a moon, a number), whose name is whose, and its own body (the eyes, antennae or ears of its species, the parts of that robot). Every name used is noted, so it can be explained.
//
// Myths have no planets: a CB is a god, by name or by what it rules, and the one they live on is their mother. Early
// science gives CBs names; science also knows which are planets and which are moons; missions only number them.
import { random_below } from '../../shared/random';
import { chronicleNames_alien } from './chronicleNames';
import tales from './chronicleTales.json';
import type { ChronicleTypesEvent, ChronicleTypesRun, ChronicleTypesTeller } from './chronicleTypes';
import type { StoryTypesEntity } from './storyTypes';

/** A name somebody said, and what it names: an entity, or somebody of a tale who is in no record. */
export interface ChronicleWordsRef {
  word: string;
  who: StoryTypesEntity | null;
}

/** Who speaks, to whom its words belong. `l`: 0 English, 1 Spanish. */
export interface ChronicleWordsSpeaker {
  run: ChronicleTypesRun;
  teller: ChronicleTypesTeller;
  l: number;
}

const PURPOSE = 50;
const GODS: Record<string, string[]> = {
  fire: ['the god of fire', 'el dios del fuego'], water: ['the god of water', 'el dios del agua'], cold: ['the god of cold', 'el dios del frío'], ice: ['the god of ice', 'el dios del hielo'],
  night: ['the god of the night', 'el dios de la noche'], silence: ['the god of silence', 'el dios del silencio'], wind: ['the god of wind', 'el dios del viento'],
};
const SENSES = tales.senses as unknown as Record<string, string[]>;
const PARTS = tales.parts as unknown as Record<string, string[][]>;

function chronicleWords_domain(body: StoryTypesEntity): string {
  const f = body.facts;
  const heat = Number(f.temperature) || 0;
  if (f.liquid === 'lava' || heat > 50) return 'fire';
  if (Number(f.seaPercent) > 8) return 'water';
  if (Number(f.icePercent) > 20) return 'ice';
  if (heat < -50) return 'cold';
  return body.type === 'moon' ? 'night' : f.air === 'none' ? 'silence' : 'wind';
}

/** The people whose words this teller uses, or null for a mission's. */
export function chronicleWords_people(teller: ChronicleTypesTeller): StoryTypesEntity | null {
  const was = teller.who.facts.was as StoryTypesEntity | undefined;
  return teller.who.type === 'people' ? teller.who : was && typeof was === 'object' && was.type === 'people' ? was : null;
}

/** The meeting that taught this teller's people a mission's name (any mission's, if none is given): its own, or its parents' before they parted. Null for who never met them, and for robots built by aliens. */
export function chronicleWords_met(s: ChronicleWordsSpeaker, mission?: StoryTypesEntity): ChronicleTypesEvent | null {
  let who = chronicleWords_people(s.teller);
  let end = Infinity;
  while (who) {
    const people = who;
    const met = s.run.events.filter((e) => e.id < end && (e.card === 'metPeople' || e.card === 'missionWar' || e.card === 'shipHelped') && e.target === people && (!mission || e.who.facts.name === mission.facts.name)).pop();
    if (met) return met;
    const birth = s.run.events.find((e) => e.made === people && e.who.type === 'people');
    who = birth?.who ?? null;
    end = birth?.id ?? 0;
  }
  return null;
}

/** Whether this teller knows a mission by its name. To the others it is an alien ship. */
export function chronicleWords_knows(s: ChronicleWordsSpeaker, mission: StoryTypesEntity): boolean {
  if (!chronicleWords_people(s.teller)) return true;
  return s.teller.kind !== 'robot' && s.teller.kind !== 'archive' && !!chronicleWords_met(s, mission);
}

/** "Mission Amundsen", or "an alien ship" and "the crew of an alien ship". */
export function chronicleWords_ship(s: ChronicleWordsSpeaker, mission: StoryTypesEntity, crew: boolean): string {
  if (chronicleWords_knows(s, mission)) return `${['Mission', 'la misión'][s.l]} ${String(mission.facts.name)}`;
  const ship = ['an alien ship', 'una nave alienígena'][s.l];
  return crew ? `${['the crew of', 'la tripulación de'][s.l]} ${ship}` : ship;
}

function chronicleWords_god(s: ChronicleWordsSpeaker, body: StoryTypesEntity, name: string, owner: string): string {
  if (body === s.teller.body) return `${['our mother', 'nuestra madre'][s.l]} ${name}`;
  const chronicleWords_style = (b: StoryTypesEntity): number => random_below(3, s.run.seed, owner.length * 97 + owner.charCodeAt(1), b.id, PURPOSE);
  const style = chronicleWords_style(body);
  const domain = chronicleWords_domain(s.run.entities[body.id]);
  // Two CBs are never the same god.
  const taken = s.run.entities.some((b) => b.id < body.id && (b.type === 'planet' || b.type === 'moon') && b !== s.teller.body && chronicleWords_style(b) === 1 && chronicleWords_domain(b) === domain);
  if (style === 1 && !taken) return GODS[domain][s.l];
  return style === 2 ? name : `${['the god', 'el dios'][s.l]} ${name}`;
}

/** "planet 7", "the 2nd moon of planet 3": planets counted from their sun, moons from their planet. */
export function chronicleWords_number(run: ChronicleTypesRun, body: StoryTypesEntity, l: number): string {
  const planet = body.type === 'moon' && body.parent ? body.parent : body;
  const name = `${['planet', 'planeta'][l]} ${Number(planet.facts.order ?? 0) + 1}`;
  if (planet === body) return l ? `el ${name}` : name;
  const moons = run.entities.filter((b) => b.type === 'moon' && b.parent === planet).sort((a, b) => Number(a.facts.orbitRadius) - Number(b.facts.orbitRadius) || a.id - b.id);
  const n = moons.indexOf(body) + 1;
  if (moons.length === 1) return l ? `la luna del ${name}` : `the moon of ${name}`;
  return l ? `la ${n}.ª luna del ${name}` : `the ${n}${['st', 'nd', 'rd'][n - 1] ?? 'th'} moon of ${name}`;
}

export function chronicleWords_place(s: ChronicleWordsSpeaker, body: StoryTypesEntity | null, refs: ChronicleWordsRef[]): string {
  if (!body) return ['nowhere', 'ninguna parte'][s.l];
  const people = chronicleWords_people(s.teller);
  let word = chronicleWords_number(s.run, body, s.l);
  // A robot, even one built by aliens, numbers things.
  if (people && !['robot', 'archive', 'lesson'].includes(s.teller.kind)) {
    const owner = String(people.facts.name);
    const name = chronicleNames_alien(s.run.seed, owner, body.id);
    const kind = body.type === 'moon' ? ['the moon', 'la luna'] : ['planet', 'el planeta'];
    word = s.teller.kind !== 'immortal' && s.teller.tech === 0 ? chronicleWords_god(s, body, name, owner) : s.teller.kind !== 'immortal' && s.teller.tech === 1 ? name : `${kind[s.l]} ${name}`;
  }
  refs.push({ word, who: body });
  return word;
}

/** Somebody of a people nobody recorded: a neighbor blamed in a myth, an elder. */
export function chronicleWords_somebody(s: ChronicleWordsSpeaker, thing: number, refs: ChronicleWordsRef[]): string {
  const word = chronicleNames_alien(s.run.seed, String(s.teller.who.facts.name), 1000 + thing);
  refs.push({ word, who: null });
  return word;
}

/** With which of its senses this species knows the world: {see} and {seen}. */
export function chronicleWords_senses(s: ChronicleWordsSpeaker, roll: number): { see: string; seen: string } {
  const f = chronicleWords_people(s.teller)?.facts ?? { eyes: 2 };
  const has = ['eyes', 'antennae', 'ears'].filter((k) => Number(f[k]) > 0);
  const key = has[roll % Math.max(1, has.length)] ?? '';
  const [see, ver, saw, vi, organs, organos, gender] = SENSES[key];
  const n = Number(f[key]) || 0;
  if (!key) return { see: [`${see} on our own skin`, `${ver} en nuestra propia piel`][s.l], seen: [`I ${saw} it on my own skin`, `Lo ${vi} en mi propia piel`][s.l] };
  const o = gender === 'f' ? 'a' : 'o';
  // Two eyes are not worth counting, for who has two.
  const count = n === 2 ? '' : `${n} `;
  return { see: [`${see} with our own ${count}${organs}`, `${ver} con nuestr${o}s propi${o}s ${count}${organos}`][s.l], seen: [`I ${saw} it with my own ${count}${organs}`, `Lo ${vi} con mis propi${o}s ${count}${organos}`][s.l] };
}

/** A part that this robot really has: "my wheels" and "wheels". */
export function chronicleWords_part(robot: StoryTypesEntity, l: number, roll: number): { my: string; parts: string } {
  const has = ['wheels', 'helix', 'arms'].filter((k) => Number(robot.facts[k]) > (k === 'arms' ? 1 : 0));
  const [my, parts] = PARTS[has[roll % Math.max(1, has.length)] ?? ''];
  return { my: my[l], parts: parts[l] };
}

/** "the karito plants", "the hunters called karito" (always many in English, one in Spanish: the texts count on it): the species the game shows under that name. */
export function chronicleWords_species(name: unknown, step: number, l: number): string {
  if (!name) return ['some creatures', 'una clase de criatura'][l];
  const word = String(name);
  if (step === 0) return [`the ${word} plants`, `la planta ${word}`][l];
  return step === 1 ? [`the ${word}`, `la especie ${word}`][l] : [`the hunters called ${word}`, `la especie cazadora ${word}`][l];
}

/** The title of a book. */
export function chronicleWords_quote(title: string, l: number): string {
  return l ? `«${title}»` : `“${title}”`;
}

/** Capital letters, one full stop at most, and Spanish contractions ("de el dios" → "del dios"). */
export function chronicleWords_sentences(text: string, l: number): string {
  const joined = l ? text.replace(/\b(de|a) el (?=dios|planeta)/gi, (_, w: string) => `${w}l `) : text;
  return joined
    .replace(/([.?!])\./g, '$1')
    .replace(/(^|[.?!] )([¿¡]?)(\p{Ll})/gu, (_, before: string, open: string, letter: string) => before + open + letter.toUpperCase())
    .trim();
}
