/**
 * Tablet builds (Capacitor, iPad and Android). The same web build runs in the
 * app's web view; only two things differ there:
 * - speech goes through the device's native text to speech (Android's web view
 *   has none), and
 * - there is no service worker: the app's files are already on the device.
 * Nothing here talks to the network.
 */

import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import type { NativeSpeaker } from './core/lines';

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
