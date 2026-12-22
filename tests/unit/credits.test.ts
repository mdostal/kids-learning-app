import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CREDITS } from '../../src/parent/credits';

it('credits each runtime dependency with its installed copyright notice', () => {
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
  const notices = CREDITS.sections.flatMap(({ paragraphs }) => [...paragraphs]);
  for (const name of Object.keys(dependencies)) {
    const file = name === 'phaser' ? 'LICENSE.md' : 'LICENSE';
    const licence = readFileSync(`node_modules/${name}/${file}`, 'utf8');
    const copyright = licence.split(/\r?\n/).find((line) => line.startsWith('Copyright'));
    expect(notices.find((line) => line.includes(name)), name).toContain(copyright);
  }
});
