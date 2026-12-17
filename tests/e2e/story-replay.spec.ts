import { expect, test } from './test';
import { expectScene, tapDesign } from './helpers';
import { answerCard, mapSettled, tapSign } from './lantern-helpers';
import { friendsAtHome } from '../../src/core/lantern/friends';
import { toScreen } from '../../src/core/lantern/homeMap';
import { paintedPlace } from '../../src/core/lantern/places';
import { SHELL_STORY, SOUP_STORY } from '../../src/core/lantern/stories';

test.use({ pinLook: null });

for (const [id, homeAt] of Object.entries({ mitten: 'plaza', soup: 'farm', shell: 'sands', button: 'house' })) {
  test(`next local day: tap the friend to replay ${id} without paying for its keepsake again`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-16T12:00:00'));
    await page.goto('./?look=lantern&quality=lite');
    await expectScene(page, 'home');
    await page.evaluate(({ id, homeAt }) => {
      const finished = (beat: number, day = '2026-12-15') => ({ beat, day, plays: 1, keepsake: true });
      const stories = {
        mitten: finished(5, id === 'button' ? '2026-12-16' : '2026-12-15'),
        soup: finished(5), shell: finished(4), button: finished(5),
      };
      const child = { id: 'c1', badge: 'fox', done: [], homeAt, metFriends: ['nubbin'], stories };
      localStorage.setItem('kla.progress', JSON.stringify({ v: 2, current: 'c1', children: [child] }));
    }, { id, homeAt });
    await page.reload();
    await expectScene(page, 'home');
    await mapSettled(page);
    const game = page.locator('#game');
    if (id === 'button') {
      await tapSign(page, 'house');
      await answerCard(page, 'go');
      await expectScene(page, 'world:house');
      const at = paintedPlace('house', 'main')!.storySpots!.nubbin;
      await tapDesign(page, at.x, at.y);
    } else {
      const nubbin = friendsAtHome().find(f => f.id === 'nubbin')!;
      const at = toScreen(id === 'mitten' ? nubbin.at : id === 'soup' ? SOUP_STORY.waitAt : SHELL_STORY.waitAt);
      const x = at.x - Number(await game.getAttribute('data-cam-x'));
      const y = at.y - Number(await game.getAttribute('data-cam-y'));
      await tapDesign(page, x, y - (id === 'shell' ? 0 : 72));
    }
    await expect(game).toHaveAttribute('data-story-' + id, id === 'shell' ? '1/4:kept' : '1/5:kept');
    const child = await page.evaluate(() => JSON.parse(localStorage.getItem('kla.progress')!).children[0]);
    expect(child.stories[id]).toMatchObject({ beat: 1, step: 0, plays: 1, keepsake: true });
    expect(child.wallet).toMatchObject({ hearts: 1, bonusStars: 0 });
  });
}
