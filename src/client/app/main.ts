// @file Browser entry point: loads the styles and starts the app session.
import './style.css';
import { appSession_start } from './appSession';

function main_start(): void {
  const world = document.getElementById('world');
  const ui = document.getElementById('ui');
  if (!world || !ui) throw new Error('index.html must contain #world and #ui');
  void appSession_start(world, ui);
}

main_start();
