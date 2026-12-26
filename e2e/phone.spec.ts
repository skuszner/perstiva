import { expect, test, type Locator, type Page } from '@playwright/test';
import { addPlan, logSet } from './helpers';

/** Puts a finger on something and drags it up the screen, or just lifts it again. */
async function touch(page: Page, target: Locator, drag: number) {
  const box = (await target.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
  await send('touchStart', y);
  for (let d = 10; d <= drag; d += 10) await send('touchMove', y - d);
  // Holding still before letting go stops the page coasting on, which would swallow the next tap.
  if (drag) await page.waitForTimeout(200);
  if (drag) await send('touchMove', y - drag - 1);
  await send('touchEnd');
}

test('ends a rest that ran out while the phone was asleep', async ({ page }) => {
  await page.clock.install();
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await expect(page.getByRole('timer')).toBeVisible();
  // Phones stop timers while asleep: the time moves on, but nothing that was scheduled gets any closer.
  await page.clock.setSystemTime(Date.now() + 10 * 60_000);
  await page.clock.runFor(1000);
  await expect(page.getByRole('timer')).toBeHidden();
});

test('keeps the rest bar still when coming back to the workout', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await page.waitForTimeout(1100);
  await nav.getByRole('link', { name: 'History' }).click();
  await expect(page.getByRole('timer')).toBeHidden();
  // Notes how see-through the bar is on every frame from the moment it's back.
  await page.evaluate(() => {
    const seen: number[] = ((window as any).seen = []);
    const look = () => {
      const bar = document.querySelector('[role=timer]');
      if (bar) seen.push(Number(getComputedStyle(bar).opacity));
      requestAnimationFrame(look);
    };
    look();
  });
  await nav.getByRole('link', { name: /Current workout/ }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  expect(await page.evaluate(() => Math.min(...(window as any).seen))).toBe(1);
});

test('opens a menu on a tap, not when scrolling past it', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  const card = page.getByRole('region', { name: 'Bench Press' });
  for (const button of [
    card.getByRole('button', { name: /^Set 2:/ }),
    card.getByRole('button', { name: 'Options for Bench Press' }),
  ]) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await touch(page, button, 150);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
    await expect(page.getByRole('menu')).toBeHidden();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await touch(page, button, 0);
    await expect(page.getByRole('menu')).toBeVisible();
    await touch(page, button, 0);
    await expect(page.getByRole('menu')).toBeHidden();
  }
});

test('keeps the phone layout when turned sideways', async ({ page }) => {
  await page.setViewportSize({ width: 932, height: 430 });
  await page.goto('');
  await expect(page.getByRole('button', { name: 'More', exact: true })).toBeVisible();
  await expect(page.getByRole('complementary')).toBeHidden();
});
