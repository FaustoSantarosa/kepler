// @file UI words in English and Spanish, chosen from the browser's language. Every visible text goes through uiText_t.

export type UiTextLanguage = 'en' | 'es';

const EN = {
  tagline: 'Survive on a tiny planet. Alone or with your crew.',
  nickname: 'Nickname',
  flySolo: 'Flight solo',
  waitForCrew: 'Wait for crew',
  timeMachine: 'Time machine',
  hallOfFame: 'Hall of fame',
  crew: 'Crew',
  yourNickname: 'Your nickname',
  confirm: 'Confirm',
  copyLink: 'Copy crew link',
  leaveCrew: 'Leave crew',
  takeOff: 'Take off',
  difficulty: 'Difficulty',
  crewName: 'Crew name (optional)',
  controls: 'Controls',
  abort: 'Abort mission',
  leave: 'Leave',
  paused: 'Paused',
  ready: 'Ready',
  notReady: 'Not ready',
  pressReady: 'Press P (or the button) when you are ready. Everyone ready = continue.',
  save: 'Save game',
  close: 'Close',
  resetKeys: 'Default keys',
  pressAKey: 'Press a key…',
  gameOver: 'The end',
  diedText: '{name} died. Your crew survived {minutes} minutes.',
  mail: 'Send score by email',
  saveFinal: 'Save final state',
  backToRoom: 'Back to the waiting room',
  minutes: 'min',
  health: 'Health',
  oxygen: 'Oxygen',
  air: 'Air outside',
  battery: 'Battery',
  feeding: 'Food',
  temperature: 'Temp',
  radiation: 'Radiation',
  fuel: 'Jetpack',
  broken: 'broken',
  helmetOff: 'HELMET OFF',
  suitBroken: 'SUIT BROKEN — a teammate can repair it with duct tape',
  noOxygen: 'NO OXYGEN — a teammate can give you some (empty hand)',
  leftHand: 'J',
  rightHand: 'K',
  empty: 'empty',
  storage: 'Storage',
  seats: 'Who are you?',
  seatLink: 'Link for this seat',
  loadFailed: 'That file is not a Kepler save.',
  mute: 'Mic',
  hostOnlySettings: 'The host sets the difficulty and the crew name.',
  keyForward: 'Forward', keyBack: 'Back', keyLeft: 'Step left', keyRight: 'Step right', keyTurnLeft: 'Turn left',
  keyTurnRight: 'Turn right', keyJump: 'Jump / duck / jetpack', keyLeftHand: 'Left hand', keyRightHand: 'Right hand', keyPause: 'Pause',
  hintHelp: 'J/K: tap use · hold-release throw · hold drop · empty hold J tank / K backpack · J+K helmet · L jump',
  stormStart: 'Interference storm: radio noise',
  stormEnd: 'The storm is over',
  eruption: 'An eruption shook the planet',
  explosion: '{body} exploded',
  coreWarning: 'CORE WILL EXPLODE IN {minutes} MIN — leave this planet',
  newCrewLanded: 'Another human ship just landed nearby',
  newCrewCrash: 'Another human ship crash-landed nearby',
  radioNoColony: 'Radio: silence. The colony has not been founded yet',
  radioColony: 'Radio: the colony answers from {body}',
  radioRuin: 'Radio: only an old automatic beacon from the colony on {body}',
  radioCrew: 'Radio: a stranded crew calls from {body}',
  aboardHint: 'In the ship · L take off (whoever is aboard) · J/K get out · fuel {fuel} (a battery tapped on the ship adds fuel)',
  suitBox: 'Suit',
  outsideBox: 'Outside',
  benignAmbient: 'Benign ambient',
  verb_give: 'Give', verb_grab: 'Grab', verb_board: 'Board', verb_share: 'Share O₂', verb_punch: 'Punch', verb_hit: 'Hit',
  verb_craft: 'Work', verb_eat: 'Eat', verb_wear: 'Put on suit', verb_store: 'Store', verb_repair: 'Repair suit',
  verb_putOn: 'Put on helmet', verb_refuel: 'Refuel', verb_recharge: 'Recharge tank', verb_takeOut: 'Take out',
  flightHint: 'Flying · W thrust · S brake · Q/E turn · L up · fuel {fuel} · {body} {distance} u · speed {speed}',
};

type UiTextKey = keyof typeof EN;

const ES: Record<UiTextKey, string> = {
  tagline: 'Sobrevive en un planeta diminuto. Solo o con tu tripulación.',
  nickname: 'Apodo',
  flySolo: 'Volar solo',
  waitForCrew: 'Esperar tripulación',
  timeMachine: 'Máquina del tiempo',
  hallOfFame: 'Salón de la fama',
  crew: 'Tripulación',
  yourNickname: 'Tu apodo',
  confirm: 'Confirmar',
  copyLink: 'Copiar enlace',
  leaveCrew: 'Salir',
  takeOff: 'Despegar',
  difficulty: 'Dificultad',
  crewName: 'Nombre de la tripulación (opcional)',
  controls: 'Controles',
  abort: 'Abortar misión',
  leave: 'Salir',
  paused: 'Pausa',
  ready: 'Listo',
  notReady: 'No listo',
  pressReady: 'Pulsa P (o el botón) cuando estés listo. Todos listos = seguir.',
  save: 'Guardar partida',
  close: 'Cerrar',
  resetKeys: 'Teclas por defecto',
  pressAKey: 'Pulsa una tecla…',
  gameOver: 'Fin',
  diedText: '{name} murió. Tu tripulación sobrevivió {minutes} minutos.',
  mail: 'Enviar puntuación por correo',
  saveFinal: 'Guardar estado final',
  backToRoom: 'Volver a la sala de espera',
  minutes: 'min',
  health: 'Salud',
  oxygen: 'Oxígeno',
  air: 'Aire fuera',
  battery: 'Batería',
  feeding: 'Comida',
  temperature: 'Temp',
  radiation: 'Radiación',
  fuel: 'Mochila cohete',
  broken: 'roto',
  helmetOff: 'SIN CASCO',
  suitBroken: 'TRAJE ROTO — un compañero puede repararlo con cinta',
  noOxygen: 'SIN OXÍGENO — un compañero puede darte (mano vacía)',
  leftHand: 'J',
  rightHand: 'K',
  empty: 'vacía',
  storage: 'Mochila',
  seats: '¿Quién eres?',
  seatLink: 'Enlace para este puesto',
  loadFailed: 'Ese archivo no es una partida de Kepler.',
  mute: 'Micro',
  hostOnlySettings: 'El anfitrión elige la dificultad y el nombre.',
  keyForward: 'Avanzar', keyBack: 'Retroceder', keyLeft: 'Paso izquierda', keyRight: 'Paso derecha', keyTurnLeft: 'Girar izquierda',
  keyTurnRight: 'Girar derecha', keyJump: 'Saltar / agacharse / cohete', keyLeftHand: 'Mano izquierda', keyRightHand: 'Mano derecha', keyPause: 'Pausa',
  hintHelp: 'J/K: toque usa · mantener y soltar lanza · mantener suelta · vacía: J tanque / K mochila · J+K casco · L salta',
  stormStart: 'Tormenta de interferencias: ruido en la radio',
  stormEnd: 'Pasó la tormenta',
  eruption: 'Una erupción sacudió el planeta',
  explosion: '{body} explotó',
  coreWarning: 'EL NÚCLEO EXPLOTARÁ EN {minutes} MIN — dejen este planeta',
  newCrewLanded: 'Otra nave humana acaba de aterrizar cerca',
  newCrewCrash: 'Otra nave humana se estrelló cerca',
  radioNoColony: 'Radio: silencio. La colonia aún no fue fundada',
  radioColony: 'Radio: la colonia responde desde {body}',
  radioRuin: 'Radio: solo una vieja baliza automática de la colonia en {body}',
  radioCrew: 'Radio: una tripulación varada llama desde {body}',
  aboardHint: 'En la nave · L despegar (quien esté a bordo) · J/K salir · combustible {fuel} (una batería tocando la nave añade combustible)',
  suitBox: 'Traje',
  outsideBox: 'Exterior',
  benignAmbient: 'Ambiente benigno',
  verb_give: 'Dar', verb_grab: 'Agarrar', verb_board: 'Subir', verb_share: 'Compartir O₂', verb_punch: 'Golpear', verb_hit: 'Pegar',
  verb_craft: 'Trabajar', verb_eat: 'Comer', verb_wear: 'Equipar', verb_store: 'Guardar', verb_repair: 'Reparar traje',
  verb_putOn: 'Ponerse el casco', verb_refuel: 'Cargar combustible', verb_recharge: 'Recargar tanque', verb_takeOut: 'Sacar',
  flightHint: 'Volando · W empuje · S freno · Q/E girar · L arriba · combustible {fuel} · {body} {distance} u · velocidad {speed}',
};

let language: UiTextLanguage = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';

export function uiText_language(): UiTextLanguage {
  return language;
}

export function uiText_setLanguage(next: UiTextLanguage): void {
  language = next;
}

/** The text for a key, with {placeholders} filled. */
export function uiText_t(key: UiTextKey, values: Record<string, string | number> = {}): string {
  let text = (language === 'es' ? ES : EN)[key];
  for (const [name, value] of Object.entries(values)) text = text.replace(`{${name}}`, String(value));
  return text;
}

export type UiTextId = UiTextKey;

const THINGS_ES: Record<string, string> = {
  astronaut: 'astronauta', rock: 'roca', boulder: 'peñasco', tree: 'árbol', menhir: 'menhir', dust: 'polvo', tank: 'tanque',
  ductTape: 'cinta', helmet: 'casco', backpack: 'mochila', battery: 'batería', fruit: 'fruta', redBerry: 'baya roja',
  healRoot: 'raíz curativa', oxygenBubble: 'burbuja de oxígeno', copper: 'cobre', ship: 'nave', wood: 'madera', spark: 'chispa',
  torch: 'antorcha', jetpack: 'mochila cohete', beam: 'viga', robot: 'robot', grass: 'hierba', base: 'base de la colonia',
  otherShip: 'otra nave',
};

/** A thing type's display name ("ductTape" -> "duct tape"). Generated species pass their own name. */
export function uiText_thing(typeKey: string): string {
  if (language === 'es' && THINGS_ES[typeKey]) return THINGS_ES[typeKey];
  return typeKey.replace(/^sp:/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
}
