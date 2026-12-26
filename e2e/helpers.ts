import { expect, type Page } from '@playwright/test';
import { sampleBackup } from './seed';

export const password = 'correct horse battery';
export const newEmail = () => `lifter-${crypto.randomUUID()}@example.com`;

export async function importBackup(page: Page, data: object) {
  await page.goto('settings');
  await page.getByLabel('Backup file').setInputFiles({
    name: 'b.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await expect(page.getByText(/^Imported/)).toBeVisible({ timeout: 20_000 });
}
export async function importSample(page: Page, weeks?: number): Promise<number> {
  const data = sampleBackup(weeks);
  await importBackup(page, data);
  return data.workouts.length;
}
/** Adds the starter plan and waits for its first workout to be offered. */
export async function addPlan(page: Page, name = 'Upper / Lower', first = 'Upper Body') {
  await page.goto('');
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole('button', { name: `Start ${first}` })).toBeVisible();
}
/** Reads the newest 6-digit code sent to an address, from the local mailbox. */
export async function emailedCode(email: string, about: RegExp): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(
          `http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`,
        );
        const { messages } = (await res.json()) as { messages: { Subject: string }[] };
        return (code = messages.find((m) => about.test(m.Subject))?.Subject.match(/\d{6}/)?.[0]);
      },
      { timeout: 15_000 },
    )
    .toBeTruthy();
  return code!;
}
export async function register(page: Page, email = newEmail()) {
  await page.goto('register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Code from the email').fill(await emailedCode(email, /is your Perstiva code/));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeHidden({ timeout: 20_000 });
  return email;
}
export async function logSet(page: Page, exercise: string, set: number, kg: string, reps: string) {
  const card = page.getByRole('region', { name: exercise });
  await card.getByLabel(`Set ${set} weight in kg`).fill(kg);
  await card.getByLabel(`Set ${set} reps`).fill(reps);
  await card.getByRole('checkbox', { name: `Set ${set} done` }).click();
  await expect(card.getByRole('checkbox', { name: `Set ${set} done` })).toBeChecked();
}
export async function finishWorkout(page: Page) {
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Save workout' }).click();
  await expect(page.getByText('Working sets')).toBeVisible();
}
