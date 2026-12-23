/**
 * Getting the progress copy (src/core/progressCopy.ts) out of the game as a file and back in:
 * the part that touches the browser. Only a grown-up gets here (the parent area is behind the
 * gate). Nothing is sent: the file is handed to the device's own download, or to its share sheet,
 * and a file comes back in through the device's own file picker.
 *
 * Saving a copy, by where the game runs:
 * - In a browser (and the installed web app): the browser's own download.
 * - In the iPad and Android apps a download link does nothing, so the copy goes through the
 *   system share sheet ("Save to Files"), and only where the web view says it can share a file.
 *   Where it can't (the Android app's web view has no share), there is no saver and the
 *   grown-ups' area shows no Save button, rather than one that does nothing.
 */

import { COPY_MAX_BYTES } from '../core/progressCopy';

export const COPY_TYPE = 'application/json';

/** What a grown-up may pick when bringing a copy back. */
export const COPY_ACCEPT = 'application/json,.json';
/**
 * The Android app's picker greys out files by type, and a .json that came by email or a file
 * manager is often labelled as plain text or as unknown data there. The file is checked strictly
 * after it is picked, so a wider picker costs nothing.
 */
export const COPY_ACCEPT_ANDROID = `${COPY_ACCEPT},text/plain,application/octet-stream`;

export function copyAccept(platform: string): string {
  return platform === 'android' ? COPY_ACCEPT_ANDROID : COPY_ACCEPT;
}

/** 'saved': handed to the browser's download. 'shared': the share sheet finished. */
export type SaveOutcome = 'saved' | 'shared' | 'cancelled' | 'failed';

export interface CopySaver {
  readonly how: 'download' | 'share';
  save(name: string, text: string): Promise<SaveOutcome>;
}

/** The parts of `navigator` the share path uses. */
export interface ShareNavigator {
  share?: (data: { files: File[] }) => Promise<void>;
  canShare?: (data: { files: File[] }) => boolean;
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: COPY_TYPE }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  // The browser has taken the file by now; a little later the address is let go.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** How this device can save the copy, or null when it has no way (no button is shown then). */
export function copySaver(nativeApp: boolean, nav: ShareNavigator = navigator as ShareNavigator): CopySaver | null {
  if (!nativeApp) {
    return {
      how: 'download',
      save: async (name, text) => {
        try {
          download(name, text);
          return 'saved';
        } catch {
          return 'failed';
        }
      },
    };
  }
  const file = (name: string, text: string): File => new File([text], name, { type: COPY_TYPE });
  let can: boolean;
  try {
    can = typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file('copy.json', '{}')] });
  } catch {
    can = false;
  }
  if (!can) return null;
  return {
    how: 'share',
    save: async (name, text) => {
      try {
        await nav.share!({ files: [file(name, text)] });
        return 'shared';
      } catch (err) {
        return (err as { name?: string } | null)?.name === 'AbortError' ? 'cancelled' : 'failed';
      }
    },
  };
}

export type PickedFile = { ok: true; text: string } | { ok: false; reason: 'too-big' | 'unreadable' };

/** A picked file's text. A file too big to be a copy is never read. */
export async function readCopyFile(file: Blob): Promise<PickedFile> {
  if (file.size > COPY_MAX_BYTES) return { ok: false, reason: 'too-big' };
  try {
    return { ok: true, text: await file.text() };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}
