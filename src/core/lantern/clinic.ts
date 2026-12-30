export const tools = {
  listen: '🩺', temperature: '🌡️', thread: '🧵', blanket: '🛏️', cocoa: '☕',
  clean: '🧽', heart: '💗', hug: '🫂', tea: '🍵', star: '🩹',
};
export type Tool = keyof typeof tools;
export type Patch = 'heart' | 'star';

export const visits = [
  { friend: 'puff', cue: '🥶', steps: ['temperature', 'blanket'] },
  { friend: 'pip', cue: '🧶', steps: ['thread'] },
  { friend: 'plum', cue: '😴', steps: ['listen', 'cocoa'] },
  { friend: 'sprout', cue: '🫣', steps: ['clean', 'heart', 'hug', 'tea'] },
] as const;

export class Clinic {
  free = false;
  visit = 0;
  step = 0;
  private matched = 0;

  get patient() { return visits[this.visit]; }
  get goal(): Tool | undefined { return this.free ? undefined : this.patient.steps[this.step]; }

  use(tool: Tool): boolean {
    if (this.free) return true;
    if (this.goal !== tool) return false;
    if (++this.step === this.patient.steps.length) {
      this.visit = (this.visit + 1) % visits.length;
      this.step = 0;
    }
    if (++this.matched === 2) this.free = true;
    return true;
  }
}
