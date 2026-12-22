import Phaser from 'phaser';
import type { Point } from '../../core/walk';
import { SceneKey } from '../../core/worlds';
import { Tones } from '../../core/sound';
import { markState, type Services } from '../../services';
import { openFieldJournal } from '../../ui/fieldJournal';
import { createCanvasTexture } from '../canvasTexture';

const KEY = 'lantern.journal-sign';
const W = 140;
const H = 120;
/** Where the sign hangs on Leafy Trail: on the big pine left of the felt leaf, above the leaf basket. */
export const JOURNAL_SIGN = { x: 330, y: 215 };

/**
 * The Pine Woods field journal (PANT-2850): a little leaf-pressed notebook hangs on the big pine
 * at the trailhead, clear of the HUD and every game's box, and opens the Nature Rubbing Field Journal.
 */
export function addJournalSign(scene: Phaser.Scene, svc: Services, addSpot: (img: Phaser.GameObjects.Image, standAt: Point, action: () => void) => void): void {
  if (!scene.textures.exists(KEY)) {
    const tex = createCanvasTexture(scene, KEY, W, H);
    if (tex) {
      const g = tex.getContext();
      g.fillStyle = '#5a3a22';
      g.fillRect(66, 0, 8, 14);
      g.fillStyle = '#7a4a2a';
      g.strokeStyle = '#4b2e1a';
      g.lineWidth = 5;
      g.beginPath();
      g.roundRect(10, 12, W - 20, H - 18, 14);
      g.fill();
      g.stroke();
      g.fillStyle = '#fbf3df';
      g.fillRect(24, 22, W - 44, H - 38);
      g.font = '50px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🍂', W / 2, H / 2 + 4);
      tex.refresh();
    }
  }
  const sign = scene.add.image(JOURNAL_SIGN.x, JOURNAL_SIGN.y, KEY).setDepth(1).setName('field-journal');
  addSpot(sign, { x: JOURNAL_SIGN.x, y: 720 }, () => {
    // The HUD runs in its own scene; keep its buttons from answering taps through the journal.
    const hud = scene.scene.manager.getScene(SceneKey.Ui)?.input;
    const enabled = hud?.enabled ?? false;
    if (hud) hud.enabled = false;
    svc.sound.play(Tones.tap);
    scene.scene.pause();
    markState('studio', 'journal');
    const dismiss = openFieldJournal(svc, () => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dismiss);
      markState('studio', 'none');
      if (hud) hud.enabled = enabled;
      if (scene.scene.isPaused()) scene.scene.resume();
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dismiss);
  });
}
