// @file The names of what a rock is made of and of the robots' parts, in English and Spanish: the second line of the action labels.
import { uiText_language } from './uiText';

const NAMES: Record<string, readonly [string, string]> = {
  iron: ['iron', 'hierro'], copper: ['copper', 'cobre'], carbon: ['carbon', 'carbono'], silicon: ['silicon', 'silicio'], sulfur: ['sulfur', 'azufre'],
  uranium: ['uranium', 'uranio'], lithium: ['lithium', 'litio'], sodium: ['sodium', 'sodio'], nickel: ['nickel', 'níquel'],
};
/** Chemical symbols, the same in every language. */
const SYMBOLS: Record<string, string> = { iron: 'Fe', copper: 'Cu', carbon: 'C', silicon: 'Si', sulfur: 'S', uranium: 'U', lithium: 'Li', sodium: 'Na', nickel: 'Ni' };
const PARTS: Record<string, readonly [string, string]> = {
  battery: ['battery', 'batería'], wheels: ['wheels', 'ruedas'], helix: ['propeller', 'hélice'], light: ['light sensor', 'sensor de luz'],
  magnetism: ['magnetic sensor', 'sensor magnético'], radiation: ['radiation sensor', 'sensor de radiación'], storage: ['storage unit', 'unidad de almacenaje'],
  grabbing: ['arm', 'brazo'], laser: ['laser', 'láser'], computation: ['computation unit', 'unidad de cálculo'],
};

/** A material (gameMaterials); '' when unknown. */
export function uiNames_material(key: string): string {
  return NAMES[key]?.[uiText_language() === 'es' ? 1 : 0] ?? '';
}

/** A material's chemical symbol. */
export function uiNames_symbol(key: string): string {
  return SYMBOLS[key] ?? key;
}

/** A kind of robot part (config_ROBOT_KINDS); '' when unknown. */
export function uiNames_part(kind: string): string {
  return PARTS[kind]?.[uiText_language() === 'es' ? 1 : 0] ?? '';
}
