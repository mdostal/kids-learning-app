/**
 * The optional grown-up PIN (PANT-2149): a 4-to-6-digit code a grown-up sets so
 * a tablet handed to an older child stays in kid screens. Stored on this device
 * only (localStorage), as a salted SHA-256 hash — never plaintext, never sent
 * anywhere. Bad or absent data means "no PIN": the gate falls back to the sum,
 * never a lockout. A forgotten PIN is cleared by clearing the app's storage.
 */

import type { KeyValueStore } from './sound';

export const PIN_KEY = 'kla.pin';
export const PIN_MIN = 4;
export const PIN_MAX = 6;

/** What localStorage holds: a per-device random salt and the SHA-256 hash of salt+pin. */
interface PinRecord {
  /** Hex-encoded 16-byte random salt. */
  salt: string;
  /** Hex-encoded SHA-256(salt + ':' + pin). */
  hash: string;
}

/** True when `pin` is 4 to 6 digits (and nothing else). */
export function validPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_MIN},${PIN_MAX}}$`).test(pin);
}

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPin(salt: string, pin: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

function newSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return toHex(bytes.buffer);
}

/** Read the stored record; anything unexpected returns null (no PIN set). */
function readRecord(store: KeyValueStore | null): PinRecord | null {
  if (!store) return null;
  let raw: string | null;
  try {
    raw = store.getItem(PIN_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const o: unknown = JSON.parse(raw);
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const r = o as Record<string, unknown>;
    if (typeof r.salt !== 'string' || typeof r.hash !== 'string') return null;
    if (!/^[0-9a-f]{32}$/.test(r.salt) || !/^[0-9a-f]{64}$/.test(r.hash)) return null;
    return { salt: r.salt, hash: r.hash };
  } catch {
    return null;
  }
}

export class PinStore {
  constructor(private readonly store: KeyValueStore | null) {}

  /** Whether a PIN is set (valid stored data). */
  get hasPin(): boolean {
    return readRecord(this.store) !== null;
  }

  /** Check a PIN against the stored hash. Returns false when no PIN is set or the PIN is wrong. */
  async check(pin: string): Promise<boolean> {
    const rec = readRecord(this.store);
    if (!rec || !validPin(pin)) return false;
    const hash = await hashPin(rec.salt, pin);
    return hash === rec.hash;
  }

  /** Set or replace the PIN. Throws on an invalid PIN (not 4–6 digits). */
  async set(pin: string): Promise<void> {
    if (!validPin(pin)) throw new Error(`PIN must be ${PIN_MIN} to ${PIN_MAX} digits`);
    const salt = newSalt();
    const hash = await hashPin(salt, pin);
    const record: PinRecord = { salt, hash };
    try {
      this.store?.setItem(PIN_KEY, JSON.stringify(record));
    } catch {
      // Storage full or blocked: the PIN just isn't saved (sum flow continues).
    }
  }

  /** Remove the PIN (the gate goes back to the sum). */
  clear(): void {
    try {
      this.store?.setItem(PIN_KEY, '');
    } catch {
      // Storage blocked: nothing to do.
    }
  }
}
