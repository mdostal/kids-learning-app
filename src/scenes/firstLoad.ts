import Phaser from 'phaser';
import { mayOpenWithout } from '../core/boot';
import { boot, bootFailed } from '../ui/bootScreen';

/** This visit has loaded the page again by itself already (tools/boot/boot.js writes it). */
const triedAgain = (): boolean => {
  try {
    return sessionStorage.getItem('kla.boot-again') !== null;
  } catch {
    return true;
  }
};

/**
 * Watches the files a scene loads while the boot screen is up (t-130). The answer is asked in the scene's create():
 * true means the game must not open: a child would see bright green and empty boxes. The boot screen then offers its
 * try-again button and the game stands still. Once the first place has shown, nothing is ever held up.
 * `needed` says which of the files no child can do without.
 */
export function watchFirstLoad(scene: Phaser.Scene, needed: (key: string) => boolean): () => boolean {
  if (boot.done) return () => false;
  const missing: string[] = [];
  const failed = (file: Phaser.Loader.File): void => void missing.push(file.key);
  scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, failed);
  return () => {
    scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, failed);
    if (mayOpenWithout(missing, needed, triedAgain())) return false;
    bootFailed();
    scene.game.loop.stop();
    return true;
  };
}
