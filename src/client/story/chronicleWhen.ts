// @file How a teller says when something happened, and where its time comes from: nobody says "minutes" (HISTORY.md §2). Myths exaggerate, early science counts rounded cycles of its sun or moon, science counts them exactly, missions count years, recordings and books date their entries.
import type { ChronicleTypesEvent } from './chronicleTypes';
import tales from './chronicleTales.json';
import type { ChronicleWordsRef, ChronicleWordsSpeaker } from './chronicleWords';
import { chronicleWords_somebody } from './chronicleWords';

/** Minutes of one generation: an elder's days in a book of myths. */
const GENERATION = 250;
const T = tales.time;

/** The cycles a CB's people count by: its planet's year, and its moon's round (0: no moon). */
function chronicleWhen_cycles(s: ChronicleWordsSpeaker): { sun: number; moon: number } {
  const home = s.teller.body;
  const planet = home?.type === 'moon' ? home.parent : home;
  const moon = home?.type === 'moon' ? home : s.run.entities.find((b) => b.type === 'moon' && b.parent === planet);
  return { sun: Math.max(1, Number(planet?.facts.yearMinutes) || 10), moon: moon ? Math.max(1, Number(moon.facts.yearMinutes) || 1) : 0 };
}

/** The date of an entry in a recording or a book ('' for who has none), always first. */
export function chronicleWhen_entry(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, refs: ChronicleWordsRef[]): string {
  const { kind, who, tech } = s.teller;
  if (kind === 'blackBox' || kind === 'deadRobot') {
    // Before its landing a recorder has nothing to count from.
    const since = Math.max(0, Math.trunc(e.minute / 10) - Number(who.facts.first ?? 0));
    return T.log[s.l].replace('{n}', String(since));
  }
  if (kind === 'archive') return T.archive[s.l].replace('{n}', String(1 + Math.trunc((e.minute - s.run.events[s.teller.knows[0].event].minute) / 10)));
  if (kind !== 'book') return '';
  if (tech === 0) return T.bookMyth[s.l].replace('{n}', chronicleWords_somebody(s, 5000 + Math.trunc(e.minute / GENERATION), refs));
  if (tech >= 2) {
    const cycle = (1 + e.minute / chronicleWhen_cycles(s).sun).toFixed(2);
    return T.bookExact[s.l].replace('{n}', s.l ? cycle.replace('.', ',') : cycle);
  }
  return T.bookSun[s.l].replace('{n}', String(1 + Math.trunc(e.minute / chronicleWhen_cycles(s).sun)));
}

/** "94.50 moon cycles ago", "many centuries ago": without capital or comma, to go before or after the fact. */
export function chronicleWhen_ago(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, dice: (n: number) => number): string {
  const { l, teller } = s;
  const minutes = s.run.minutes - e.minute;
  const years = Math.trunc(minutes / 10);
  const chronicleWhen_n = (text: string[], n: string): string => text[l].replace('{n}', l ? n.replace('.', ',') : n);
  if (teller.kind === 'robot') return chronicleWhen_n(T.exactYears, (minutes / 10).toFixed(1));
  if (teller.kind === 'people' && teller.tech === 0) {
    const m = T.myth;
    return (years < 1 ? m.near : years < 10 ? m.years : years < 100 ? (years < 70 ? m.decades : m.century) : m.centuries)[l];
  }
  if (teller.kind === 'astronaut' || teller.kind === 'paint' || teller.kind === 'ground') {
    if (years < 2) return (years < 1 && teller.kind === 'astronaut' ? T.myth.near : T.oneYear)[l];
    return chronicleWhen_n(T.exactYears, String(years));
  }
  const { sun, moon } = chronicleWhen_cycles(s);
  const byMoon = moon > 0 && (minutes < sun * 2 || dice(3) === 0);
  const count = minutes / (byMoon ? moon : sun);
  if (teller.tech >= 2) return chronicleWhen_n(byMoon ? T.exactMoon : T.exactSun, count.toFixed(2));
  // Rounded to one or two figures: they measure, but not that well.
  const step = count < 10 ? 1 : count < 100 ? 5 : 50;
  return chronicleWhen_n(byMoon ? T.moonCycles : teller.who.facts.helio ? T.sunCycles : T.turnsOfUs, String(Math.max(2, Math.round(count / step) * step)));
}

/** Whose memory it is, by the years gone by. */
export function chronicleWhen_memory(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent): 'self' | 'parent' | 'grandparent' | 'ancestors' {
  const years = (s.run.minutes - e.minute) / 10;
  return years < 40 ? 'self' : years < 70 ? 'parent' : years < 110 ? 'grandparent' : 'ancestors';
}
