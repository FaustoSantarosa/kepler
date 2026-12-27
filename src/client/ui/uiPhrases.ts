// @file What NPCs say in their text bubbles (robots, intelligent beings), in English and Spanish. Ids match gameRobot_PHRASE.
//
// Ids 20+ are other humans' (lifeHumans_PHRASE). Templates driven by state, not free text (LIFE.md §9). {thing} is replaced by a thing's name when the phrase names one.
import { uiText_language } from './uiText';

const EN: Record<number, string> = {
  1: 'Ship damaged. I need 1u of iron and 1u of copper for each repair.',
  2: 'My battery is empty. I must charge.',
  3: 'Thank you for the {thing}.',
  4: 'Repairing the ship…',
  5: 'The ship is repaired!',
  6: 'Drop materials into my storage unit and I will make better parts.',
  7: 'Made a {thing}.',
  8: 'Hungry…',
  9: 'Go away!',
  10: 'Friend. I will come with you.',
  11: 'Hello, travelers.',
  12: 'I have no use for this: {thing}.',
  13: 'Waiting for the whole crew to board.',
  14: 'Ship too damaged to take off.',
  15: 'No fuel. I gather it from the air of any planet that has some.',
  16: 'Take-off!',
  17: 'Touchdown.',
  18: 'Battery charged.',
  19: 'The fuel tank is full.',
  20: 'Welcome to the colony.',
  21: 'I need oxygen…',
  22: 'Take some of my oxygen.',
  23: 'Give me your oxygen!',
  24: 'We have been here too long. Help us.',
  25: 'We just landed. Who are you?',
  26: 'Thrusters broken: I cannot fly.',
  27: 'Maneuvering offline: cannot steer.',
  28: 'Negative energy systems broken: no warp.',
  29: 'Hull too damaged for that system.',
  30: 'Radiation sensor: there is uranium here.',
  31: 'Radiation sensor: no uranium here.',
  32: 'Hold still: I am repairing your suit…',
  33: 'Your suit works again.',
};

const ES: Record<number, string> = {
  1: 'Nave dañada. Necesito 1u de hierro y 1u de cobre para cada reparación.',
  2: 'Mi batería está vacía. Tengo que cargarla.',
  3: 'Gracias por {thing}.',
  4: 'Reparando la nave…',
  5: '¡La nave está reparada!',
  6: 'Echad materiales en mi unidad de almacenaje y haré mejores piezas.',
  7: 'Hice {thing}.',
  8: 'Hambre…',
  9: '¡Fuera de aquí!',
  10: 'Amigo. Iré contigo.',
  11: 'Hola, viajeros.',
  12: 'Esto no me sirve: {thing}.',
  13: 'Esperando a que suba toda la tripulación.',
  14: 'La nave está demasiado dañada para despegar.',
  15: 'Sin combustible. Lo recojo del aire de cualquier planeta que tenga.',
  16: '¡Despegue!',
  17: 'Aterrizaje.',
  18: 'Batería cargada.',
  19: 'El tanque de combustible está lleno.',
  20: 'Bienvenidos a la colonia.',
  21: 'Necesito oxígeno…',
  22: 'Toma algo de mi oxígeno.',
  23: '¡Dame tu oxígeno!',
  24: 'Llevamos demasiado tiempo aquí. Ayúdennos.',
  25: 'Acabamos de aterrizar. ¿Quiénes son?',
  26: 'Propulsores averiados: no puedo volar.',
  27: 'Maniobra fuera de servicio: no puedo girar.',
  28: 'Sistemas de energía negativa averiados: no hay salto.',
  29: 'El casco está demasiado dañado para ese sistema.',
  30: 'Sensor de radiación: aquí hay uranio.',
  31: 'Sensor de radiación: aquí no hay uranio.',
  32: 'No te muevas: estoy reparando tu traje…',
  33: 'Tu traje vuelve a funcionar.',
};

/** The bubble text for a phrase id, with the named thing (already translated) filled in. */
export function uiPhrases_text(phrase: number, thingName: string): string {
  const text = (uiText_language() === 'es' ? ES : EN)[phrase] ?? '…';
  return text.replace('{thing}', thingName || '?');
}

/** What a line sounds like without a working translator: the same length in symbols ("$%&/#@"), stable per text. `keep`: words that come through as they are (names are the same in every language). */
export function uiPhrases_garble(text: string, keep: readonly string[] = []): string {
  const symbols = '$%&/#@';
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const word = keep.find((name) => name && text.startsWith(name, i) && !/\p{L}/u.test(text[i - 1] ?? ' ') && !/\p{L}/u.test(text[i + name.length] ?? ' '));
    if (word) {
      out += word;
      i += word.length - 1;
      continue;
    }
    const code = text.charCodeAt(i);
    out += text[i] === ' ' ? ' ' : symbols[(code * 7 + i * 3) % symbols.length];
  }
  return out;
}
