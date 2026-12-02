import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Tablet apps (iPad and Android) wrap the same Vite build in `dist/`.
 * See docs/store.md (store checklist), docs/android.md and docs/ios.md.
 *
 * appId is permanent once an app is uploaded to a store. It is a working id
 * until the founder confirms the app's name (docs/store.md, "Before the first upload").
 */
const config: CapacitorConfig = {
  appId: 'com.mdostal.kidslearning',
  appName: 'Kids Learning App',
  webDir: 'dist',
  // Kids-safety: the app never loads anything from the network. No remote server URL,
  // no navigation away from the bundled files.
  android: {
    // No mixed content, no WebView debugging in release builds.
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: 'never',
    // No link previews (long-press) in kid screens.
    allowsLinkPreview: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {},
};

export default config;
