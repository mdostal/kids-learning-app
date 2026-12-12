import Phaser from 'phaser';
import { GUIDE } from '../../core/layout';
import { dressPuppet } from '../../core/lantern/outfits';
import { roundCreature } from '../../lantern/rig';
import { PuppetView } from '../../puppet/phaser/PuppetView';
import { Puppet } from '../../puppet/puppet';
import { parseRig } from '../../puppet/schema';
import { markState, services } from '../../services';
import { Tex } from '../textures';

/**
 * The guide's picture inside the games, in the painted look.
 *
 * The games, the map and the "who is playing" screen show the guide as one picture (Tex.Guide). In the
 * first flat look that picture is a drawing of the green guide. In the painted look the child walks the
 * map as a painted character, so the picture is that same character, in what it is wearing: the puppet is
 * drawn once, standing still and facing the child, onto a texture kept under the same name.
 *
 * The texture is PORTRAIT_RES times GUIDE's size so it stays sharp where a game shows the guide large;
 * `guideScale` is what a screen multiplies its own scale by so the picture is shown at GUIDE's size.
 */
export const PORTRAIT_RES = 3;
/** Clear space round the puppet inside the picture, in GUIDE px. */
const MARGIN = 4;

function isPainted(scene: Phaser.Scene): boolean {
  return scene.textures.exists(Tex.Guide) && scene.textures.get(Tex.Guide) instanceof Phaser.Textures.DynamicTexture;
}

/**
 * Draw the child's walker onto the guide's picture. The painted home map and the painted places call
 * this with `start` (they are only ever made in the painted look); every other screen calls it without,
 * and it does nothing in the flat look.
 */
export function paintGuide(scene: Phaser.Scene, start = false): void {
  if (!isPainted(scene)) {
    if (!start) return;
    if (scene.textures.exists(Tex.Guide)) scene.textures.remove(Tex.Guide);
    scene.textures.addDynamicTexture(Tex.Guide, GUIDE.width * PORTRAIT_RES, GUIDE.height * PORTRAIT_RES);
  }
  const picture = scene.textures.get(Tex.Guide) as Phaser.Textures.DynamicTexture;
  const { progress } = services(scene);
  const view = new PuppetView(scene, 0, 0, new Puppet(parseRig(roundCreature), progress.walker, { seed: 11 }), { interactive: false, shadow: false });
  dressPuppet(view.puppet, progress.outfitOf(view.puppet.skin));
  view.freeze(0);
  const box = view.partBounds();
  picture.clear();
  if (box && box.width > 0 && box.height > 0) {
    const fit = Math.min((GUIDE.width - 2 * MARGIN) / box.width, (GUIDE.height - 2 * MARGIN) / box.height) * PORTRAIT_RES;
    view.setScale(fit);
    // Feet on the bottom edge, centred: the games stand the picture on the ground by its bottom.
    view.setPosition((GUIDE.width * PORTRAIT_RES) / 2 - box.centerX * fit, (GUIDE.height - MARGIN) * PORTRAIT_RES - box.bottom * fit);
    picture.draw(view);
  }
  view.destroy();
  // Which character the picture shows, for the browser tests (absent in the flat look).
  markState('guidePicture', progress.walker);
}

/** What a screen multiplies its scale for Tex.Guide by, so the picture is shown at GUIDE's size in either look. */
export function guideScale(scene: Phaser.Scene): number {
  return scene.textures.exists(Tex.Guide) ? GUIDE.width / scene.textures.getFrame(Tex.Guide).width : 1;
}
