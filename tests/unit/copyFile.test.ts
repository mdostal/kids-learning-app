import { afterEach, describe, expect, it, vi } from 'vitest';
import { COPY_MAX_BYTES } from '../../src/core/progressCopy';
import { COPY_ACCEPT, COPY_TYPE, copyAccept, copySaver, readCopyFile, type ShareNavigator } from '../../src/parent/copyFile';
import { isNativeApp, nativeBackupStore, nativePlatform } from '../../src/native';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('saving the copy: in a browser', () => {
  it('hands the file to the browser’s own download, under its name', async () => {
    const made: Blob[] = [];
    vi.stubGlobal('URL', { createObjectURL: (b: Blob) => (made.push(b), 'blob:copy'), revokeObjectURL: vi.fn() });
    const clicked: { href: string; download: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.getAttribute('href') ?? '', download: this.download });
    });
    const saver = copySaver(false)!;
    expect(saver.how).toBe('download');
    expect(await saver.save('ramble-hollow-progress-2026-12-23.json', '{"app":"ramble-hollow"}\n')).toBe('saved');
    expect(clicked).toEqual([{ href: 'blob:copy', download: 'ramble-hollow-progress-2026-12-23.json' }]);
    expect(made[0].type).toBe(COPY_TYPE);
    expect(await made[0].text()).toBe('{"app":"ramble-hollow"}\n');
    // The link is not left in the page.
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('never uses the share sheet in a browser, even where there is one', () => {
    const nav: ShareNavigator = { share: vi.fn(), canShare: () => true };
    expect(copySaver(false, nav)!.how).toBe('download');
    expect(nav.share).not.toHaveBeenCalled();
  });

  it('a browser that refuses says so', async () => {
    vi.stubGlobal('URL', {
      createObjectURL: () => {
        throw new Error('no blobs here');
      },
    });
    expect(await copySaver(false)!.save('a.json', '{}')).toBe('failed');
  });
});

describe('saving the copy: in the tablet apps', () => {
  it('a web view that can share a file uses the share sheet', async () => {
    const shared: File[] = [];
    const nav: ShareNavigator = { canShare: (d) => d.files.every((f) => f.type === COPY_TYPE), share: async (d) => void shared.push(...d.files) };
    const saver = copySaver(true, nav)!;
    expect(saver.how).toBe('share');
    expect(await saver.save('ramble-hollow-progress-2026-12-23.json', '{"a":1}')).toBe('shared');
    expect(shared.map((f) => [f.name, f.type])).toEqual([['ramble-hollow-progress-2026-12-23.json', COPY_TYPE]]);
    expect(await shared[0].text()).toBe('{"a":1}');
  });

  it('a web view with no way to share a file has no saver, so no button that does nothing', () => {
    // The Android app's web view: no share at all.
    expect(copySaver(true, {})).toBeNull();
    // Share without files (an old iPad).
    expect(copySaver(true, { share: async () => undefined })).toBeNull();
    expect(copySaver(true, { share: async () => undefined, canShare: () => false })).toBeNull();
    expect(
      copySaver(true, {
        share: async () => undefined,
        canShare: () => {
          throw new TypeError('files');
        },
      }),
    ).toBeNull();
  });

  it('a grown-up closing the share sheet is a cancel, anything else a failure', async () => {
    const abort = Object.assign(new Error('closed'), { name: 'AbortError' });
    const closing = copySaver(true, { canShare: () => true, share: () => Promise.reject(abort) })!;
    expect(await closing.save('a.json', '{}')).toBe('cancelled');
    const failing = copySaver(true, { canShare: () => true, share: () => Promise.reject(new Error('NotAllowedError')) })!;
    expect(await failing.save('a.json', '{}')).toBe('failed');
  });
});

describe('picking a copy to bring back', () => {
  it('offers JSON files, and more kinds in the Android app, where the picker greys files out by type', () => {
    expect(COPY_ACCEPT).toBe('application/json,.json');
    expect(copyAccept('web')).toBe(COPY_ACCEPT);
    expect(copyAccept('ios')).toBe(COPY_ACCEPT);
    expect(copyAccept('android').split(',')).toEqual(['application/json', '.json', 'text/plain', 'application/octet-stream']);
  });

  it('reads a picked file’s text', async () => {
    expect(await readCopyFile(new File(['{"app":"ramble-hollow"}'], 'copy.json'))).toEqual({ ok: true, text: '{"app":"ramble-hollow"}' });
    expect(await readCopyFile(new File([], 'empty.json'))).toEqual({ ok: true, text: '' });
  });

  it('a huge file is refused by its size and never read', async () => {
    const text = vi.fn(async () => 'x');
    const huge = { size: COPY_MAX_BYTES + 1, text } as unknown as Blob;
    expect(await readCopyFile(huge)).toEqual({ ok: false, reason: 'too-big' });
    expect(text).not.toHaveBeenCalled();
  });

  it('a file the device cannot read says so', async () => {
    const gone = { size: 10, text: () => Promise.reject(new Error('NotReadableError')) } as unknown as Blob;
    expect(await readCopyFile(gone)).toEqual({ ok: false, reason: 'unreadable' });
  });
});

describe('in a browser there is no backup store', () => {
  it('the settings plugin is never used outside the tablet apps', () => {
    expect(isNativeApp()).toBe(false);
    expect(nativePlatform()).toBe('web');
    expect(nativeBackupStore()).toBeNull();
  });
});
