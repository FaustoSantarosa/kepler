// @file Browser entry point: loads the styles and starts the app session.
import './style.css';
import { appSession_start } from './appSession';

function main_start(): void {
  const world = document.getElementById('world');
  const ui = document.getElementById('ui');
  if (!world || !ui) throw new Error('index.html must contain #world and #ui');
  // Always visible, on every screen: which pushed version this is.
  const version = document.createElement('div');
  version.className = 'version';
  // typeof: a watch build started before vite.config.ts defined it has no version ("v?") instead of crashing.
  version.textContent = `v${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '?'}`;
  document.body.append(version);
  void appSession_start(world, ui);
}

main_start();
