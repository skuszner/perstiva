import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { catalogId } from '../packages/core/src';
import { importSample } from './helpers';

const PAGES = [
  '',
  'routines',
  'routines/new',
  'exercises',
  `exercises/${catalogId('bench-press')}`,
  'history',
  'history/new',
  'analytics',
  'progression',
  'settings',
  'workout',
  'register',
];

for (const theme of ['light', 'dark'])
  test(`every page is accessible and fits the screen in ${theme} @desktop`, async ({ page, isMobile }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.addInitScript((t) => localStorage.setItem('perstiva.theme', t), theme);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await importSample(page);
    await page.goto('');
    await page.getByRole('button', { name: /^Start (Push|Pull|Leg) Day/ }).click();
    await page.getByRole('checkbox').first().click();
    if (isMobile) await page.setViewportSize({ width: 340, height: 720 });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator('h1, input[aria-label="Workout name"]').first()).toBeVisible();
      if (path === 'analytics') await expect(page.locator('.recharts-surface').first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect.soft(overflow, `/${path} scrolls sideways`).toBe(0);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect
        .soft(
          violations.map(
            (v) =>
              `${v.id}: ${v.nodes
                .map((n) => `${n.target} ${n.any[0]?.message ?? ''}`)
                .slice(0, 4)
                .join(' | ')}`,
          ),
          `/${path}`,
        )
        .toEqual([]);
    }
    expect(errors).toEqual([]);
  });
