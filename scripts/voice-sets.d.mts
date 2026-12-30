export interface VoiceSetFile {
  voice: string;
  pack: { voice?: string; hashes?: readonly string[]; label?: string; confirmed?: boolean; confirmedAt?: string; default?: boolean; install?: boolean };
}
export const BASE_VOICE: string;
export function readVoiceSets(repo: string): VoiceSetFile[];
export function isConfirmed(s: VoiceSetFile): boolean;
export function inDefault(s: VoiceSetFile): boolean;
export function inInstall(s: VoiceSetFile): boolean;
export function installs(voice: string, sets: VoiceSetFile[]): boolean;
export const LATER_FILE: string;
export const LATER_SUFFIX: string;
export function laterName(voice: string): string;
export function readLater(repo: string): Map<string, Set<string>>;
