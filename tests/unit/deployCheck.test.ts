import { describe, expect, it } from 'vitest';
import { branchAlias, previewUrlFromComments } from '../../scripts/deploy-check.mjs';

const vc = (previewUrl: string) =>
  `[vc]: #abc=:${Buffer.from(JSON.stringify({ projects: [{ name: 'kids-learning-app', previewUrl }] })).toString('base64')}\nThe latest updates…`;

describe('deploy-check URL resolution', () => {
  it('reads the preview URL from the Vercel bot comment, newest first', () => {
    expect(previewUrlFromComments([vc('old.vercel.app'), 'unrelated', vc('new.vercel.app')])).toBe('https://new.vercel.app');
  });

  it('returns empty when no Vercel comment carries a preview', () => {
    expect(previewUrlFromComments(['hello', '[vc]: #x:not-base64-json'])).toBe('');
  });

  it('builds the branch alias Vercel serves for dev', () => {
    expect(branchAlias('dev')).toBe('https://kids-learning-app-git-dev-mathew-dostals-projects.vercel.app');
  });
});
