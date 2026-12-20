// @file What NPCs say in their text bubbles (robots, intelligent beings), in English and Spanish. Ids match gameRobot_PHRASE.
//
// Templates driven by state, not free text (LIFE.md §9). {thing} is replaced by a thing's name when the phrase names one.
import { uiText_language } from './uiText';

const EN: Record<number, string> = {
  1: 'Ship damaged. Bring me materials: {thing}, beams, wood or rock.',
  2: 'I need a battery to keep repairing.',
  3: 'Thank you for the {thing}.',
  4: 'Repairing the ship…',
  5: 'The ship is repaired!',
  6: 'Give me two things and I can craft something.',
  7: 'Made a {thing}. It is next to me.',
  8: 'Hungry…',
  9: 'Go away!',
  10: 'Friend. I will come with you.',
  11: 'Hello, travelers.',
  12: 'I cannot use a {thing}.',
  13: 'Waiting for the whole crew to board.',
  14: 'Ship too damaged to take off.',
  15: 'No fuel.',
  16: 'Take-off!',
  17: 'Touchdown.',
  18: 'Battery in: fuel added.',
  19: 'The fuel tank is full.',
};

const ES: Record<number, string> = {
  1: 'Nave dañada. Tráeme materiales: {thing}, vigas, madera o roca.',
  2: 'Necesito una batería para seguir reparando.',
  3: 'Gracias por {thing}.',
  4: 'Reparando la nave…',
  5: '¡La nave está reparada!',
  6: 'Dame dos cosas y puedo fabricar algo.',
  7: 'Hice {thing}. Está a mi lado.',
  8: 'Hambre…',
  9: '¡Fuera de aquí!',
  10: 'Amigo. Iré contigo.',
  11: 'Hola, viajeros.',
  12: 'No puedo usar {thing}.',
  13: 'Esperando a que suba toda la tripulación.',
  14: 'La nave está demasiado dañada para despegar.',
  15: 'Sin combustible.',
  16: '¡Despegue!',
  17: 'Aterrizaje.',
  18: 'Batería cargada: combustible añadido.',
  19: 'El tanque de combustible está lleno.',
};

/** The bubble text for a phrase id, with the named thing (already translated) filled in. */
export function uiPhrases_text(phrase: number, thingName: string): string {
  const text = (uiText_language() === 'es' ? ES : EN)[phrase] ?? '…';
  return text.replace('{thing}', thingName || '?');
}
