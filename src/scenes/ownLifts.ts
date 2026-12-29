import Phaser from 'phaser';
import { LiftOwner } from '../core/liftOwner';

/** The parts of Phaser's input this reaches into (3.90; `private` in its docs, so not in its types). */
interface Plugin {
  systems: Phaser.Scenes.Systems;
  _temp: Phaser.GameObjects.GameObject[];
  processDownEvents(pointer: Phaser.Input.Pointer): number;
  processUpEvents(pointer: Phaser.Input.Pointer): number;
}
interface Manager {
  updateInputPlugins(type: number, pointers: Phaser.Input.Pointer[]): void;
}

let installed = false;

/**
 * In every scene, a finger's lift acts on a thing only when that scene heard the finger land
 * (src/core/liftOwner.ts says why). Call once, before the game is made.
 *
 * A lift the scene does not own reaches no thing in it. The scene itself still hears it (POINTER_UP with
 * nothing under it): that is what ends a walk, a stroke or a carry, and an end may never be missed.
 * It also still counts as taken by this scene, so it does not fall through to a scene further down.
 */
export function installOwnLifts(): void {
  if (installed) return;
  installed = true;
  const owner = new LiftOwner<Phaser.Input.Pointer, Plugin>();
  const watched = new WeakSet<Plugin>();
  const plugin = Phaser.Input.InputPlugin.prototype as unknown as Plugin;
  const manager = Phaser.Input.InputManager.prototype as unknown as Manager;

  const { MOUSE_DOWN, TOUCH_START } = Phaser.Input;
  const update = manager.updateInputPlugins;
  manager.updateInputPlugins = function (this: Manager, type, pointers) {
    if (type === MOUSE_DOWN || type === TOUCH_START) for (const p of pointers) owner.landed(p);
    update.call(this, type, pointers);
    if (type === Phaser.Input.MOUSE_UP || type === Phaser.Input.TOUCH_END || type === Phaser.Input.TOUCH_CANCEL) for (const p of pointers) if (!p.isDown) owner.lifted(p);
  };

  const down = plugin.processDownEvents;
  plugin.processDownEvents = function (this: Plugin, pointer) {
    if (!watched.has(this)) {
      watched.add(this);
      const E = Phaser.Scenes.Events;
      for (const end of [E.PAUSE, E.SLEEP, E.SHUTDOWN]) this.systems.events.on(end, () => owner.left(this));
    }
    // Before the things of the scene hear it: a press that pauses or restarts its own scene takes the note away again.
    owner.heard(pointer, this);
    return down.call(this, pointer);
  };

  const up = plugin.processUpEvents;
  plugin.processUpEvents = function (this: Plugin, pointer) {
    if (owner.mayAct(pointer, this)) return up.call(this, pointer);
    const under = this._temp;
    this._temp = [];
    try {
      up.call(this, pointer);
    } finally {
      this._temp = under;
    }
    return under.length;
  };
}
