// @file The bubbles over loose things near the player with what they are made of: "2Fe" on iron's color (shared/matterColors), one box per material (decision 0124).
import { matterColors_back, matterColors_ink } from '../../shared/matterColors';
import { gameMaterials_LIST } from '../game/gameMaterials';
import type { GameState, GameStatePlayer } from '../game/gameState';
import { gameViewMatter_near } from '../game/gameViewMatter';
import type { RenderBubblesBubble } from '../render/renderBubbles';
import { uiNames_symbol } from '../ui/uiNames';

export function appMatter_bubbles(state: GameState, player: GameStatePlayer, marked: readonly number[]): RenderBubblesBubble[] {
  return gameViewMatter_near(state, player, marked).map(({ id, units }) => {
    const parts = units.flatMap((n, i) => {
      const back = matterColors_back(gameMaterials_LIST[i]);
      return n > 0 ? [{ text: `${n}${uiNames_symbol(gameMaterials_LIST[i])}`, back, ink: matterColors_ink(back) }] : [];
    });
    return { thingId: id, text: parts.map((p) => p.text).join(' '), parts };
  });
}
