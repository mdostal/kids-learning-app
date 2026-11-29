import { registerSW } from 'virtual:pwa-register';

/** Precache everything so the app runs offline after the first visit. */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  registerSW({ immediate: true });
}
