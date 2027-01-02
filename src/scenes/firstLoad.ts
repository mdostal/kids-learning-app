import Phaser from 'phaser';
import { mayOpenWithout } from '../core/boot';
import { boot, bootAlive, bootFailed } from '../ui/bootScreen';

/** This visit has loaded the page again already, by itself or by a press (tools/boot/boot.js writes both). */
const triedAgain = (): boolean => {
  try {
    return ['kla.boot-again', 'kla.boot-pressed'].some((key) => sessionStorage.getItem(key) !== null);
  } catch {
    return true;
  }
};

/** Loader file types that end as a texture. */
const PICTURES = new Set(['image', 'spritesheet', 'svg']);

/**
 * Watches the files a scene loads while the boot screen is up (t-130): call it before the scene asks for any. The
 * answer is asked in the scene's create(): true means the game must not open: a child would see bright green and
 * empty boxes. The boot screen then offers its try-again button and the game stands still. Once the first place has
 * shown, nothing is ever held up. `needed` says which of the files no child can do without.
 */
export function watchFirstLoad(scene: Phaser.Scene, needed: (key: string) => boolean): () => boolean {
  if (boot.done) return () => false;
  const { ADD, FILE_LOAD_ERROR, FILE_PROGRESS } = Phaser.Loader.Events;
  const pictures = new Set<string>();
  const missing = new Set<string>();
  const added = (key: string, type: string): void => void (PICTURES.has(type) && pictures.add(key));
  const failed = (file: Phaser.Loader.File): void => void missing.add(file.key);
  scene.load.on(ADD, added).on(FILE_LOAD_ERROR, failed).on(FILE_PROGRESS, bootAlive);
  return () => {
    scene.load.off(ADD, added).off(FILE_LOAD_ERROR, failed).off(FILE_PROGRESS, bootAlive);
    // A picture that came in damaged is no load error to Phaser: it just never becomes a texture.
    for (const key of pictures) if (!scene.textures.exists(key)) missing.add(key);
    // One that failed may have been made another way since (land cut from its sheet, HomeScene).
    if (mayOpenWithout([...missing].filter((key) => !scene.textures.exists(key)), needed, triedAgain())) return false;
    bootFailed();
    scene.game.loop.stop();
    return true;
  };
}
