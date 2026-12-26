import { describe, expect, it, vi } from 'vitest';
import { MUTE_KEY, MUTE_LOCK_KEY, SoundGate, Tones, type KeyValueStore, type ToneContext } from '../../src/core/sound';

function fakeContext(): ToneContext & { oscillators: number } {
  const param = () => ({ setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const ctx = {
    oscillators: 0,
    currentTime: 0,
    destination: {} as AudioNode,
    state: 'suspended',
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: vi.fn(() => {
      ctx.oscillators++;
      return { type: 'sine', frequency: param(), connect: vi.fn(), start: vi.fn(), stop: vi.fn() } as unknown as OscillatorNode;
    }),
    createGain: vi.fn(() => ({ gain: param(), connect: vi.fn() }) as unknown as GainNode),
  };
  return ctx;
}

function memoryStore(init: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

describe('SoundGate', () => {
  it('does not create audio or play before the first tap', () => {
    const make = vi.fn(fakeContext);
    const gate = new SoundGate(make, null);
    expect(gate.unlocked).toBe(false);
    expect(gate.play(Tones.tap)).toBe(false);
    expect(make).not.toHaveBeenCalled();
  });

  it('plays after the first tap', () => {
    const ctx = fakeContext();
    const gate = new SoundGate(() => ctx, null);
    gate.unlock();
    expect(gate.unlocked).toBe(true);
    expect(ctx.resume).toHaveBeenCalled();
    expect(gate.play(Tones.door)).toBe(true);
    expect(ctx.oscillators).toBe(Tones.door.length);
  });

  it('creates the audio context only once', () => {
    const make = vi.fn(fakeContext);
    const gate = new SoundGate(make, null);
    gate.unlock();
    gate.unlock();
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('mute silences everything and is remembered on the device', () => {
    const ctx = fakeContext();
    const store = memoryStore();
    const gate = new SoundGate(() => ctx, store);
    gate.unlock();
    const seen: boolean[] = [];
    gate.onMuteChange((m) => seen.push(m));
    expect(gate.toggleMute()).toBe(true);
    expect(gate.play(Tones.tap)).toBe(false);
    expect(store.data[MUTE_KEY]).toBe('1');
    expect(new SoundGate(fakeContext, store).muted).toBe(true);
    gate.toggleMute();
    expect(gate.play(Tones.tap)).toBe(true);
    expect(seen).toEqual([true, false]);
  });

  it('the grown-ups lock keeps the speaker button from changing the sound, on or off, and is remembered on the device', () => {
    const store = memoryStore();
    const gate = new SoundGate(fakeContext, store);
    const seenLock: boolean[] = [];
    const seenMute: boolean[] = [];
    gate.onLockChange((l) => seenLock.push(l));
    gate.onMuteChange((m) => seenMute.push(m));
    expect(gate.locked).toBe(false);

    // Locked with the sound on: the child's button changes nothing.
    gate.setLocked(true);
    expect(store.data[MUTE_LOCK_KEY]).toBe('1');
    expect(gate.refusals).toBe(0);
    expect(gate.toggleMute()).toBe(false);
    expect(gate.muted).toBe(false);
    expect(seenMute).toEqual([]);
    expect(gate.refusals).toBe(1);

    // The grown-up's own switch still works while it is locked.
    gate.setMuted(true);
    expect(gate.muted).toBe(true);
    // Locked with the sound off: the child's button does not bring it back.
    expect(gate.toggleMute()).toBe(true);
    expect(gate.muted).toBe(true);
    expect(store.data[MUTE_KEY]).toBe('1');

    // Both choices come back after the app is closed.
    const again = new SoundGate(fakeContext, store);
    expect(again.locked).toBe(true);
    expect(again.muted).toBe(true);

    gate.setLocked(false);
    expect(store.data[MUTE_LOCK_KEY]).toBe('0');
    expect(gate.toggleMute()).toBe(false);
    expect(seenLock).toEqual([true, false]);
    expect(new SoundGate(fakeContext, store).locked).toBe(false);
  });

  it('the lock holds for the sitting when the device will not save it, and with no store at all', () => {
    const full: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    for (const store of [full, null]) {
      const gate = new SoundGate(fakeContext, store);
      const seen: boolean[] = [];
      gate.onLockChange((l) => seen.push(l));
      gate.setLocked(true);
      expect(gate.locked).toBe(true);
      expect(seen).toEqual([true]);
      expect(gate.toggleMute()).toBe(false);
      expect(gate.muted).toBe(false);
    }
  });

  it('copes with no audio support', () => {
    const gate = new SoundGate(() => null, null);
    gate.unlock();
    expect(gate.play(Tones.tap)).toBe(false);
  });

  it('plays waves and glides, and skips rests without an oscillator', () => {
    const ctx = fakeContext();
    const gate = new SoundGate(() => ctx, null);
    gate.unlock();
    expect(gate.play([{ freq: 300, to: 150, ms: 100, wave: 'square', vol: 0.5 }, { freq: 0, ms: 100 }, { freq: 400, ms: 100 }])).toBe(true);
    expect(ctx.oscillators).toBe(2);
    const first = (ctx.createOscillator as ReturnType<typeof vi.fn>).mock.results[0].value;
    expect(first.type).toBe('square');
    expect(first.frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(150, 0.1);
    const second = (ctx.createOscillator as ReturnType<typeof vi.fn>).mock.results[1].value;
    expect(second.start).toHaveBeenCalledWith(0.2);
    expect(second.frequency.exponentialRampToValueAtTime).not.toHaveBeenCalled();
  });
});
