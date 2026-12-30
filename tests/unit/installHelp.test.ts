import { describe, expect, it, vi } from 'vitest';
import { HOLD_MS } from '../../src/core/gate';
import {
  detectPlatform,
  installHelp,
  NO_OFFER,
  isInstalled,
  OFFLINE_WORDS,
  offlineState,
  type InstallSource,
  type OfflineFacts,
  type OfflineState,
  type Platform,
} from '../../src/core/installHelp';
import { Progress } from '../../src/core/progress';
import { KEPT_WORDS, ParentArea, type ParentAreaDeps } from '../../src/parent/parentArea';

/** Real user agents, as the browsers send them. */
const UA = {
  ipadOld: 'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1',
  // iPadOS 13+ asks for the desktop site: it says Macintosh, and only its touch screen tells it apart.
  ipadNew: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  iosChrome: 'Mozilla/5.0 (iPad; CPU OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:121.0) Gecko/121.0 Firefox/121.0',
  windowsChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  windowsEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.2210.91',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  linuxFirefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',
};

describe('detectPlatform', () => {
  it.each<[keyof typeof UA, number, Platform]>([
    ['ipadOld', 5, 'ios'],
    ['ipadNew', 5, 'ios'],
    ['iphone', 5, 'ios'],
    ['iosChrome', 5, 'ios'],
    ['androidChrome', 10, 'android'],
    ['androidFirefox', 5, 'android'],
    ['windowsChrome', 0, 'desktop'],
    ['windowsEdge', 10, 'desktop'],
    ['macChrome', 0, 'desktop'],
    ['ipadNew', 0, 'mac-safari'], // the same words with no touch screen: Safari on a Mac
    ['linuxFirefox', 0, 'other'],
  ])('%s with %i touch points is %s', (ua, touch, want) => {
    expect(detectPlatform({ userAgent: UA[ua], maxTouchPoints: touch })).toBe(want);
  });
});

describe('isInstalled', () => {
  const none = { displayModeApp: false, iosStandalone: false, nativeApp: false };
  it('is the browser unless one of the app signs says otherwise', () => {
    expect(isInstalled(none)).toBe(false);
    expect(isInstalled({ ...none, displayModeApp: true })).toBe(true);
    expect(isInstalled({ ...none, iosStandalone: true })).toBe(true);
    expect(isInstalled({ ...none, nativeApp: true })).toBe(true);
  });
});

describe('offlineState', () => {
  const base: OfflineFacts = { nativeApp: false, enabled: true, supported: true, active: false, installing: false, precached: false };
  it('is ready only with a worker in charge and its saved files there', () => {
    expect(offlineState({ ...base, active: true, precached: true })).toBe('ready');
    // A worker in charge but no saved files (cleared storage): not claimed as ready.
    expect(offlineState({ ...base, active: true })).toBe('saving');
  });
  it('is saving while the first worker installs, even with part of the files saved', () => {
    expect(offlineState({ ...base, installing: true })).toBe('saving');
    expect(offlineState({ ...base, installing: true, precached: true })).toBe('saving');
  });
  it('an update fetching beside a ready copy stays ready', () => {
    expect(offlineState({ ...base, active: true, installing: true, precached: true })).toBe('ready');
  });
  it('the tablet apps are always ready; preview builds and browsers with no workers say so', () => {
    expect(offlineState({ ...base, nativeApp: true, enabled: false, supported: false })).toBe('ready');
    expect(offlineState({ ...base, enabled: false, active: true, precached: true })).toBe('off');
    expect(offlineState({ ...base, supported: false })).toBe('unavailable');
    expect(offlineState(base)).toBe('unavailable');
  });
});

describe('installHelp', () => {
  const browser = { installed: false, canPrompt: false };
  it('shows nothing once it runs as the app, whatever the device', () => {
    for (const p of ['ios', 'android', 'desktop', 'mac-safari', 'other'] as const) {
      expect(installHelp(p, { installed: true, canPrompt: true })).toBeNull();
    }
  });
  it('iPad and iPhone: Share, then Add to Home Screen', () => {
    const help = installHelp('ios', browser)!;
    expect(help.button).toBe(false);
    expect(help.steps.map((s) => s.icon)).toEqual(['share', 'add', 'home']);
    expect(help.steps[1].text).toContain('Add to Home Screen');
  });
  it('Android: the menu, then Install app; or the one-tap button when the browser offered it', () => {
    const steps = installHelp('android', browser)!;
    // The Install button is there before Chrome offers anything: a grown-up looks for a button.
    expect(steps.button).toBe(true);
    expect(steps.offered).toBe(false);
    expect(steps.noOffer).toBe(NO_OFFER);
    expect(steps.steps.map((s) => s.icon)).toEqual(['menu', 'add', 'home', 'install']);
    expect(steps.steps[1].text).toContain('Install app');
    const offered = installHelp('android', { installed: false, canPrompt: true })!;
    expect(offered.button).toBe(true);
    expect(offered.offered).toBe(true);
    expect(offered.steps).toHaveLength(1);
  });
  it('only a browser that can install gets the button: Chrome and Edge, not Safari or the rest', () => {
    expect(installHelp('desktop', browser)!.button).toBe(true);
    expect(installHelp('desktop', browser)!.noOffer).toBe(NO_OFFER);
    for (const platform of ['ios', 'mac-safari', 'other'] as const) {
      expect(installHelp(platform, browser)!.button).toBe(false);
      expect(installHelp(platform, browser)!.noOffer).toBeUndefined();
    }
  });
  it('with no offer, the words say a managed browser blocks it and the game still plays', () => {
    expect(NO_OFFER).toContain('managed');
    expect(NO_OFFER).toContain('supervised profile');
    expect(NO_OFFER).toContain('still plays');
    expect(NO_OFFER).toContain(OFFLINE_WORDS.ready);
  });
  it('computer Chrome and Edge: the install icon in the address bar; Mac Safari: Add to Dock', () => {
    expect(installHelp('desktop', browser)!.steps[0]).toEqual({ icon: 'install', text: expect.stringContaining('address bar') });
    expect(installHelp('mac-safari', browser)!.steps[0].text).toContain('Add to Dock');
  });
  it('another browser gets a plain word, not steps that do not exist', () => {
    const help = installHelp('other', browser)!;
    expect(help.steps).toHaveLength(0);
    expect(help.lead).toContain('Safari');
  });
  it('right after installing from this page, says to open it from the new icon', () => {
    const help = installHelp('android', { installed: false, canPrompt: false, justInstalled: true })!;
    expect(help.steps).toHaveLength(0);
    expect(help.lead).toContain('new icon');
  });
  it('mentions no outside address', () => {
    const all = (['ios', 'android', 'desktop', 'mac-safari', 'other'] as const).flatMap((p) => {
      const h = installHelp(p, browser)!;
      return [h.lead, ...h.steps.map((s) => s.text)];
    });
    expect(all.join(' ')).not.toMatch(/https?:|www\./);
  });
});

/** A fake device for the grown-ups area: every answer set by the test. */
function fakeSource(over: Partial<{ platform: Platform; installed: boolean; offline: OfflineState[]; canPrompt: boolean; accept: boolean }> = {}) {
  const offline = [...(over.offline ?? ['ready'])];
  const watchers = new Set<() => void>();
  let canPrompt = over.canPrompt ?? false;
  let installedHere = false;
  const prompt = vi.fn(async () => {
    canPrompt = false;
    if (over.accept) installedHere = true;
    return over.accept ?? false;
  });
  const src: InstallSource = {
    platform: () => over.platform ?? 'ios',
    installed: () => over.installed ?? false,
    // Each look takes the next answer; the last one stays.
    offline: async () => (offline.length > 1 ? offline.shift()! : offline[0]),
    canPrompt: () => canPrompt,
    justInstalled: () => installedHere,
    prompt,
    onChange: (fn) => {
      watchers.add(fn);
      return () => watchers.delete(fn);
    },
  };
  const offer = () => {
    canPrompt = true;
    watchers.forEach((fn) => fn());
  };
  return { src, prompt, offer };
}

const SUM = /What is (\d+) \+ (\d+) \+ (\d+)\?/;

function openDevice(install?: InstallSource, appPlatform?: 'web' | 'android' | 'ios', packs?: ParentAreaDeps['packs']) {
  document.body.innerHTML = '<div id="game"></div>';
  const host = document.getElementById('game')!;
  const data = new Map<string, string>();
  const progress = new Progress({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
  const clock = { t: 0 };
  const area = new ParentArea(host, { progress, sound: { muted: false, setMuted: () => undefined }, now: () => clock.t, rng: () => 0.3, install, appPlatform, packs });
  area.open();
  const hold = document.querySelector('#parent .p-hold')!;
  hold.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  clock.t += HOLD_MS;
  hold.dispatchEvent(new Event('pointerup', { bubbles: true }));
  const [, a, b, c] = document.querySelector('#parent .p-sum')!.textContent!.match(SUM)!;
  for (const d of String(Number(a) + Number(b) + Number(c))) {
    [...document.querySelectorAll<HTMLButtonElement>('#parent .p-num-key')].find((x) => x.textContent === d)!.click();
  }
  document.querySelector<HTMLButtonElement>('#parent [data-tab="device"]')!.click();
  return { host, area };
}

const q = (sel: string) => document.querySelector<HTMLElement>(`#parent ${sel}`);
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the grown-ups area: On this tablet', () => {
  it('is on the Device tab behind the gate, with the status in plain words and the steps for this device', async () => {
    const { src } = fakeSource({ platform: 'ios', offline: ['ready'] });
    openDevice(src);
    expect(q('.p-install h2')!.textContent).toBe('On this tablet');
    expect(q('[data-installed]')!.textContent).toBe('Open in the browser');
    await flush();
    expect(q('[data-offline]')!.dataset.offline).toBe('ready');
    expect(q('[data-offline]')!.textContent).toBe(OFFLINE_WORDS.ready);
    expect(q('.p-install-help')!.dataset.steps).toBe('steps');
    expect([...document.querySelectorAll('#parent .p-install-steps li')].map((li) => li.textContent)).toEqual([
      expect.stringContaining('Share'),
      expect.stringContaining('Add to Home Screen'),
      expect.stringContaining('new icon'),
    ]);
    // Each step has its drawn picture.
    expect(document.querySelectorAll('#parent .p-install-steps svg')).toHaveLength(3);
  });

  it('installed: says so and shows no steps', () => {
    const { src } = fakeSource({ installed: true });
    openDevice(src);
    expect(q('[data-installed]')!.textContent).toBe('Installed as an app');
    expect(q('.p-install-help')!.dataset.steps).toBe('none');
    expect(q('.p-install-steps')).toBeNull();
  });

  it('while saving, looks again until the save is done', async () => {
    vi.useFakeTimers();
    try {
      const { src } = fakeSource({ offline: ['saving', 'saving', 'ready'] });
      openDevice(src);
      await vi.advanceTimersByTimeAsync(0);
      expect(q('[data-offline]')!.textContent).toBe('Saving for offline… (keep this page open)');
      await vi.advanceTimersByTimeAsync(3000);
      expect(q('[data-offline]')!.dataset.offline).toBe('saving');
      await vi.advanceTimersByTimeAsync(3000);
      expect(q('[data-offline]')!.dataset.offline).toBe('ready');
    } finally {
      vi.useRealTimers();
    }
  });

  it("the browser's offer turns the steps into one Install button that shows the browser's own box", async () => {
    const { src, offer, prompt } = fakeSource({ platform: 'android', accept: true });
    openDevice(src);
    expect(q('.p-install-help')!.dataset.steps).toBe('steps');
    offer();
    expect(q('.p-install-help')!.dataset.steps).toBe('button');
    q('.p-install-go')!.click();
    expect(prompt).toHaveBeenCalledTimes(1);
    await flush();
    expect(q('.p-install-lead')!.textContent).toContain('Installed');
  });

  it('with no offer from the browser the Install button is still there, and a tap says why nothing installs', async () => {
    const { src, prompt } = fakeSource({ platform: 'android' });
    openDevice(src);
    expect(q('.p-install-help')!.dataset.steps).toBe('steps');
    const go = q('.p-install-go') as HTMLButtonElement;
    expect(go.textContent).toBe('Install');
    expect((q('.p-install-none') as HTMLElement).hidden).toBe(true);
    go.click();
    await flush();
    expect(prompt).not.toHaveBeenCalled();
    expect(go.disabled).toBe(false);
    expect((q('.p-install-none') as HTMLElement).hidden).toBe(false);
    expect(q('.p-install-none')!.textContent).toBe(NO_OFFER);
  });

  it('in a browser the game is kept by the browser; in the tablet apps by the app', () => {
    openDevice(fakeSource({ platform: 'ios' }).src);
    expect(q('.p-install-kept')!.textContent).toBe(KEPT_WORDS.browser);
    for (const platform of ['android', 'ios'] as const) {
      openDevice(fakeSource({ installed: true }).src, platform);
      expect(q('.p-install-kept')!.textContent).toBe(KEPT_WORDS.app);
      expect(q('.p-install')!.textContent).not.toContain('browser');
    }
  });

  it('the iPad app shows a privacy text and credits that never name Android or Google backup', () => {
    openDevice(fakeSource({ installed: true }).src, 'ios');
    const privacy = q('.p-privacy')!.textContent!;
    expect(privacy).toContain('iCloud backup');
    expect(privacy).not.toMatch(/Android|Google/);
    expect(q('.p-credits')!.textContent).not.toMatch(/android/i);
    expect(q('.p-credits')!.textContent).toContain('@capacitor/core and @capacitor/ios');
    // Nothing on the whole Device tab names another mobile platform or its store and browser.
    expect(q('[data-panel="device"]')!.textContent).not.toMatch(/Android|Google Play|Chrome|Play Store/);
    // The Android app the other way round.
    openDevice(fakeSource({ installed: true }).src, 'android');
    expect(q('.p-privacy')!.textContent).toContain('Google backup');
    expect(q('[data-panel="device"]')!.textContent).not.toMatch(/iCloud|iPad|Safari|App Store|@capacitor\/ios/);
    expect(q('.p-credits')!.textContent).toContain('@capacitor/core and @capacitor/android');
    // A browser keeps the full text.
    openDevice(fakeSource({ platform: 'ios' }).src);
    expect(q('.p-privacy')!.textContent).toContain('Google or iCloud backup');
    expect(q('.p-credits')!.textContent).toContain('@capacitor/android');
  });

  it('is absent when the host gives no install source', () => {
    openDevice();
    expect(q('[data-panel="device"]')).not.toBeNull();
    expect(q('.p-install')).toBeNull();
  });
});

/*
 * The sharp pictures (ow-07, .pHive/epics/open-world/docs/packs-design.md decision 12). The contract:
 * ParentAreaDeps.packs?: { setting(): PackSetting | null }   (src/core/packs.ts; the words come from there)
 * In "On this tablet": the line in [data-packs] (hidden when there is none), and under the words "Keep the download
 * small" the two buttons [data-small-download="on"] and ="off", as every other switch here (aria-pressed).
 */
describe('the grown-ups area: the sharper pictures', () => {
  /** Each look at the line takes the next answer; the last one stays. */
  function fakePacks(lines: (string | null)[], small = false) {
    const left = [...lines];
    const setting = {
      small,
      setSmall: vi.fn((on: boolean) => void (setting.small = on)),
      line: async () => (left.length > 1 ? left.shift()! : left[0]!),
    };
    return { setting, packs: { setting: () => setting } };
  }
  const line = () => {
    const at = q('.p-install [data-packs]');
    return at && !at.hidden ? at.textContent : null;
  };
  const pressed = () => [...document.querySelectorAll<HTMLElement>('#parent .p-install [data-small-download]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.smallDownload);

  it('shows the line and one switch, and the switch changes the setting and the line', async () => {
    const { setting, packs } = fakePacks(['Sharper pictures: 5 of 12 saved. The rest arrive while the game is open.', 'Sharper pictures: 5 of 12 saved, no more are downloaded.']);
    openDevice(fakeSource().src, undefined, packs);
    await flush();
    expect(line()).toBe('Sharper pictures: 5 of 12 saved. The rest arrive while the game is open.');
    expect(q('.p-install')!.textContent).toContain('Keep the download small');
    expect(pressed()).toEqual(['off']);
    q('[data-small-download="on"]')!.click();
    await flush();
    expect(setting.setSmall.mock.calls).toEqual([[true]]);
    expect(pressed()).toEqual(['on']);
    expect(line()).toBe('Sharper pictures: 5 of 12 saved, no more are downloaded.');
  });

  it('the count goes on while the area is open', async () => {
    vi.useFakeTimers();
    try {
      const said = [5, 6].map((n) => `Sharper pictures: ${n} of 12 saved. The rest arrive while the game is open.`);
      openDevice(fakeSource().src, undefined, fakePacks(said).packs);
      await vi.advanceTimersByTimeAsync(0);
      expect(line()).toBe(said[0]);
      await vi.advanceTimersByTimeAsync(3000);
      expect(line()).toBe(said[1]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('with nothing to say there is no line, and the switch is there', async () => {
    openDevice(fakeSource().src, undefined, fakePacks([null]).packs);
    await flush();
    expect(line()).toBeNull();
    expect(pressed()).toEqual(['off']);
  });

  it('a device that does not draw them, and the tablet apps: no line and no switch', async () => {
    for (const packs of [{ setting: () => null }, undefined]) {
      openDevice(fakeSource().src, undefined, packs);
      await flush();
      expect(q('.p-install')).not.toBeNull();
      expect(line()).toBeNull();
      expect(q('[data-small-download]')).toBeNull();
      expect(q('.p-install')!.textContent).not.toContain('Keep the download small');
    }
  });
});
