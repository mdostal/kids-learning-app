import { describe, expect, it } from 'vitest';
import { linkState, PROJECT } from '../../scripts/vercel-safe.mjs';

/**
 * scripts/vercel-safe.mjs: the Vercel CLI only ever runs against this app's project. A bare
 * `vercel ... --yes` in an unlinked folder made a stray empty project on 2026-12-18.
 */
describe('vercel-safe', () => {
  it('runs in a folder linked to this project', () => {
    expect(linkState({ projectName: PROJECT, projectId: 'prj_x', orgId: 'team_x' })).toBe('ok');
  });

  it('links an unlinked folder to the existing project first', () => {
    expect(linkState(null)).toBe('link');
  });

  it('refuses a folder linked to any other project, or a broken link file', () => {
    expect(linkState({ projectName: 'merge-queue' })).toBe('refuse');
    expect(linkState({})).toBe('refuse');
    expect(linkState('unreadable')).toBe('refuse');
  });
});
