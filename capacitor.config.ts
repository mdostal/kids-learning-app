import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Tablet apps (iPad and Android) wrap the same Vite build in `dist/`.
 * See docs/store.md (store checklist), docs/android.md and docs/ios.md.
 *
 * appId is permanent once an app is uploaded to a store. The founder confirmed `app.ramblehollow`
 * (the reverse of ramblehollow.app) on 2026-12-22 (docs/decisions.md).
 */
const config: CapacitorConfig = {
  appId: 'app.ramblehollow',
  appName: 'Ramble Hollow',
  webDir: 'dist',
  // The web view's own ground until the page paints: the start picture's navy, so there is no white between them.
  backgroundColor: '#1a2f4e',
  // Kids-safety: the app never loads anything from the network. No remote server URL,
  // no navigation away from the bundled files.
  android: {
    // No mixed content. Web view debugging stays Capacitor's default: on in debug builds, off in release.
    allowMixedContent: false,
  },
  ios: {
    contentInset: 'never',
    // No link previews (long-press) in kid screens.
    allowsLinkPreview: false,
  },
  plugins: {},
};

export default config;
