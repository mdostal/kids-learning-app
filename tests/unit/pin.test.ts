import { describe, expect, it } from 'vitest';
import { PinStore, PIN_KEY, PIN_MIN, PIN_MAX, validPin } from '../../src/core/pin';

function memoryStore() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe('validPin', () => {
  it('accepts 4 to 6 digits', () => {
    expect(validPin('1234')).toBe(true);
    expect(validPin('12345')).toBe(true);
    expect(validPin('123456')).toBe(true);
  });

  it('rejects too short, too long, non-digits, empty', () => {
    expect(validPin('')).toBe(false);
    expect(validPin('123')).toBe(false);
    expect(validPin('1234567')).toBe(false);
    expect(validPin('abcd')).toBe(false);
    expect(validPin('12a4')).toBe(false);
    expect(validPin(' 1234')).toBe(false);
    expect(validPin('1234 ')).toBe(false);
  });
});

describe('PinStore', () => {
  it('starts with no PIN', () => {
    const store = new PinStore(memoryStore());
    expect(store.hasPin).toBe(false);
  });

  it('set and check: right PIN passes, wrong PIN fails', async () => {
    const mem = memoryStore();
    const store = new PinStore(mem);
    await store.set('5678');
    expect(store.hasPin).toBe(true);
    expect(await store.check('5678')).toBe(true);
    expect(await store.check('1234')).toBe(false);
    expect(await store.check('')).toBe(false);
  });

  it('never stores the PIN in plaintext', async () => {
    const mem = memoryStore();
    const store = new PinStore(mem);
    await store.set('9876');
    const raw = mem.data.get(PIN_KEY)!;
    expect(raw).not.toContain('9876');
    const parsed = JSON.parse(raw);
    expect(parsed.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(parsed.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('each set uses a different salt', async () => {
    const mem = memoryStore();
    const store = new PinStore(mem);
    await store.set('1111');
    const first = JSON.parse(mem.data.get(PIN_KEY)!);
    await store.set('1111');
    const second = JSON.parse(mem.data.get(PIN_KEY)!);
    expect(first.salt).not.toBe(second.salt);
    expect(first.hash).not.toBe(second.hash);
  });

  it('clear removes the PIN', async () => {
    const mem = memoryStore();
    const store = new PinStore(mem);
    await store.set('4321');
    expect(store.hasPin).toBe(true);
    store.clear();
    expect(store.hasPin).toBe(false);
    expect(await store.check('4321')).toBe(false);
  });

  it('check returns false when no PIN is set', async () => {
    const store = new PinStore(memoryStore());
    expect(await store.check('1234')).toBe(false);
  });

  it('corrupt data means no PIN (never a lockout)', () => {
    const mem = memoryStore();
    mem.data.set(PIN_KEY, 'not json');
    expect(new PinStore(mem).hasPin).toBe(false);

    mem.data.set(PIN_KEY, '{"salt":"short","hash":"abc"}');
    expect(new PinStore(mem).hasPin).toBe(false);

    mem.data.set(PIN_KEY, '{"salt":123,"hash":"abc"}');
    expect(new PinStore(mem).hasPin).toBe(false);

    mem.data.set(PIN_KEY, '[]');
    expect(new PinStore(mem).hasPin).toBe(false);

    mem.data.set(PIN_KEY, 'null');
    expect(new PinStore(mem).hasPin).toBe(false);
  });

  it('corrupt data: check returns false', async () => {
    const mem = memoryStore();
    mem.data.set(PIN_KEY, 'garbage');
    expect(await new PinStore(mem).check('1234')).toBe(false);
  });

  it('null store (private mode) means no PIN', async () => {
    const store = new PinStore(null);
    expect(store.hasPin).toBe(false);
    expect(await store.check('1234')).toBe(false);
  });

  it('set throws on invalid PIN', async () => {
    const store = new PinStore(memoryStore());
    await expect(store.set('abc')).rejects.toThrow();
    await expect(store.set('123')).rejects.toThrow();
    await expect(store.set('1234567')).rejects.toThrow();
  });

  it('round-trip: set, new instance reads it', async () => {
    const mem = memoryStore();
    await new PinStore(mem).set('2468');
    const fresh = new PinStore(mem);
    expect(fresh.hasPin).toBe(true);
    expect(await fresh.check('2468')).toBe(true);
    expect(await fresh.check('1357')).toBe(false);
  });
});
