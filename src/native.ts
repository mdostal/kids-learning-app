/**
 * Tablet builds (Capacitor, iPad and Android). The same web build runs in the
 * app's web view; only two things differ there:
 * - speech goes through the device's native text to speech (Android's web view
 *   has none), and
 * - there is no service worker: the app's files are already on the device, and
 * - the progress is also written to the app's native settings store, which the
 *   tablet's own backup carries (src/core/backupMirror.ts), and
 * - the Android app can ask the tablet to pin it to the screen (src/core/stayLock.ts).
 * Nothing here talks to the network.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import type { MirrorStore } from './core/backupMirror';
import type { NativeSpeaker } from './core/lines';
import type { PinState, ScreenPinner } from './core/stayLock';

/** True inside the iPad or Android app, false in a browser or the PWA. */
export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** The native speech plugin inside the app; null in a browser (the web voice is used there). */
export function nativeSpeaker(): NativeSpeaker | null {
  if (!isNativeApp()) return null;
  return {
    speak: (options) => TextToSpeech.speak(options),
    stop: () => TextToSpeech.stop(),
  };
}

/** 'android' or 'ios' inside the apps, 'web' in a browser. */
export function nativePlatform(): string {
  return Capacitor.getPlatform();
}

/**
 * The app's native settings store (SharedPreferences on Android, UserDefaults on iPad), which
 * the tablet's own backup carries; null in a browser. In a browser the plugin would fall back to
 * localStorage, a second copy of the save for no reason, so it is never called there.
 */
export function nativeBackupStore(): MirrorStore | null {
  if (!isNativeApp()) return null;
  return {
    get: async (key) => (await Preferences.get({ key })).value,
    set: (key, value) => Preferences.set({ key, value }),
    remove: (key) => Preferences.remove({ key }),
  };
}

/** The Android app's own plugin (android/app/src/main/java/app/ramblehollow/StayLockPlugin.java). */
interface StayLockNative {
  state(): Promise<{ mode: PinState }>;
  start(): Promise<void>;
  stop(): Promise<void>;
}

/**
 * The tablet's app pinning, in the Android app only; null on iPad (Guided Access is started by the
 * person, never by an app) and in a browser (a page cannot hold the screen).
 */
export function nativePinner(): ScreenPinner | null {
  if (Capacitor.getPlatform() !== 'android') return null;
  const plugin = registerPlugin<StayLockNative>('StayLock');
  return {
    state: async () => (await plugin.state()).mode,
    start: () => plugin.start(),
    stop: () => plugin.stop(),
  };
}
