import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  addPlan,
  emailedCode,
  finishWorkout,
  importSample,
  logSet,
  newEmail,
  password,
  register,
} from './helpers';

async function secondDevice(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext({ baseURL: 'http://localhost:4199/' })).newPage();
  await page.goto('signin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Sign in');
  return page;
}
const synced = (page: Page) =>
  expect(page.getByText('Everything is synced')).toBeVisible({ timeout: 20_000 });

test('moves a guest’s whole history into a new account and onto another device', async ({
  page,
  browser,
}) => {
  const n = await importSample(page, 45); // more than one upload batch
  expect(n).toBeGreaterThan(100);
  await page.goto('progression');
  const xp = await page.getByText(/XP in total/).textContent();
  const email = await register(page);
  await expect(page.getByText(/^Moved \d+ items/)).toBeVisible({ timeout: 30_000 });
  await page.goto('settings');
  await synced(page);
  await expect(page.getByText('Guest data on this device')).toBeHidden();

  const other = await secondDevice(browser, email);
  await other.goto('settings');
  await synced(other);
  await other.goto('analytics');
  await other.getByRole('button', { name: 'All', exact: true }).click();
  await expect(other.getByText('Workouts', { exact: true }).locator('..')).toContainText(String(n));
  // The server recalculated progression itself and reached the same answer.
  await other.goto('progression');
  await expect(other.getByText(/XP in total/)).toHaveText(xp!);

  // Signing out leaves nothing behind.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText('Pick a plan to start')).toBeVisible();
});

test('works offline and catches up afterwards', async ({ page, browser, context }) => {
  const email = await register(page);
  await addPlan(page);
  await page.goto('settings');
  await synced(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Long enough offline for the access token to expire: it has to be renewed, not treated as signed out.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('perstiva.auth')!);
    localStorage.setItem('perstiva.auth', JSON.stringify({ ...s, expires_at: 1, access_token: 'expired' }));
  });
  await context.setOffline(true);
  await page.goto('');
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await page.reload(); // served by the service worker
  await finishWorkout(page);
  await expect(page.getByText('First mark')).toBeVisible();
  await page.goto('settings');
  await expect(page.getByText(/Offline\. Changes are saved here/)).toBeVisible({ timeout: 15_000 });
  await context.setOffline(false);
  await synced(page);

  const other = await secondDevice(browser, email);
  await other.goto('history');
  await expect(other.getByRole('heading', { name: 'Upper Body' })).toHaveCount(1);
});

test('carries a workout in progress from one device to another', async ({ page, browser }) => {
  const email = await register(page);
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await page.goto('settings');
  await synced(page);
  const other = await secondDevice(browser, email);
  await other.getByRole('link', { name: 'Continue workout' }).click();
  await expect(
    other.getByRole('region', { name: 'Bench Press' }).getByLabel('Set 1 weight in kg'),
  ).toHaveValue('80');
  await finishWorkout(other);
  await other.goto('settings');
  await synced(other);
  await page.reload();
  await synced(page);
  await page.goto('');
  await expect(page.getByRole('link', { name: 'Continue workout' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Recent workouts' })).toBeVisible();
});

test('confirms the email, even after leaving halfway', async ({ page }) => {
  const email = newEmail();
  await page.goto('register');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await emailedCode(email, /is your Perstiva code/);
  await page.getByLabel('Code from the email').fill('000000');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('That code is wrong or has expired')).toBeVisible();

  await page.waitForTimeout(1100); // the server allows one email a second
  await page.goto('signin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await expect(async () => {
    await page.getByLabel('Code from the email').fill(await emailedCode(email, /is your Perstiva code/));
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Pick a plan to start')).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 20_000 });
});

test('resets a forgotten password with a code and signs out other devices', async ({ page, browser }) => {
  const email = await register(page);
  await page.goto('settings');
  await synced(page);
  const other = await (await browser.newContext({ baseURL: 'http://localhost:4199/' })).newPage();
  await other.goto('signin');
  await other.getByLabel('Email').fill(email);
  await other.getByLabel('Password').fill('not the password');
  await other.getByRole('button', { name: 'Sign in' }).click();
  await expect(other.getByRole('alert')).toContainText("don't match");
  await other.getByRole('link', { name: 'Forgot your password?' }).click();
  await other.getByLabel('Email').fill(email);
  await other.getByRole('button', { name: 'Send reset code' }).click();
  await other.getByLabel('New password').fill(password);
  await other.getByLabel('Code from the email').fill('000000');
  await other.getByRole('button', { name: 'Save password' }).click();
  await expect(other.getByText('That code is wrong or has expired')).toBeVisible();
  await other.getByLabel('Code from the email').fill(await emailedCode(email, /password reset code/));
  await other.getByRole('button', { name: 'Save password' }).click();
  await expect(other.getByText("That's already your password")).toBeVisible();
  await other.getByLabel('New password').fill('a much better password'); // without needing another code
  await other.getByRole('button', { name: 'Save password' }).click();
  await expect(other.getByText('Password changed')).toBeVisible();
  await other.goto('settings');
  await synced(other);

  await page.reload();
  await expect(page.getByText('Your session ended')).toBeVisible({ timeout: 20_000 });
});

test('changes the password, then deletes the account', async ({ page }) => {
  const email = await register(page);
  await page.goto('settings');
  await synced(page);
  await page.getByRole('button', { name: 'Change password' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Current password').fill('not the password');
  await dialog.getByLabel('New password').fill('a much better password');
  await dialog.getByRole('button', { name: 'Change password' }).click();
  await expect(dialog.getByText("That isn't your current password.")).toBeVisible();
  await dialog.getByLabel('Current password').fill(password);
  await dialog.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed')).toBeVisible();

  await page.getByRole('button', { name: 'Delete account' }).click();
  await dialog.getByLabel('Enter your password to confirm').fill('a much better password');
  await dialog.getByRole('button', { name: 'Delete forever' }).click();
  await expect(page.getByText('Your account was deleted')).toBeVisible();
  await page.goto('signin');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a much better password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText("don't match");
});

test('clears an account on every device without old data coming back', async ({ page, browser }) => {
  const email = await register(page);
  await addPlan(page);
  await page.goto('settings');
  await synced(page);
  const other = await secondDevice(browser, email);
  await other.goto('');
  await expect(other.getByRole('button', { name: 'Start Upper Body' })).toBeVisible();
  await other.context().setOffline(true);
  await other.getByRole('button', { name: 'Start Upper Body' }).click(); // an edit the server never hears about
  await expect(other.getByRole('region', { name: 'Bench Press' })).toBeVisible();

  await page.getByRole('button', { name: 'Clear data' }).click();
  await page.getByLabel('Enter your password to confirm').fill('not the password');
  await page.getByRole('button', { name: 'Clear everything' }).click();
  await expect(page.getByText("That isn't your current password.")).toBeVisible();
  await page.getByLabel('Enter your password to confirm').fill(password);
  await page.getByRole('button', { name: 'Clear everything' }).click();
  await expect(page.getByText('Your data was cleared')).toBeVisible();

  await other.context().setOffline(false);
  await other.goto('');
  await expect(other.getByText('Pick a plan to start')).toBeVisible({ timeout: 20_000 });
  await other.goto('settings');
  await synced(other);
  await page.reload();
  await synced(page);
  await page.goto('');
  await expect(page.getByText('Pick a plan to start')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Continue workout' })).toBeHidden();
});

/** Holds back the server's next reply, as a slow connection would. `sent` resolves once the server has saved it. */
async function slowReply(page: Page, containing: string, ms: number): Promise<{ sent: Promise<void> }> {
  let seen!: () => void;
  const sent = new Promise<void>((r) => (seen = r));
  let first = true;
  await page.route('**/api/sync', async (route) => {
    const match = first && route.request().postData()?.includes(containing);
    if (match) first = false;
    const response = await route.fetch();
    if (match) {
      seen();
      await new Promise((r) => setTimeout(r, ms));
    }
    await route.fulfill({ response });
  });
  return { sent };
}

test('deletes a workout for good, even while it is still uploading', async ({ page, browser }) => {
  const email = await register(page);
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  const { sent } = await slowReply(page, '"status":"completed"', 5000);
  await finishWorkout(page);
  await sent;
  await page.getByRole('button', { name: 'Workout options' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete workout' }).click();
  await expect(page.getByText('No workouts yet')).toBeVisible();
  // Sent as soon as the reply arrives, rather than minutes later.
  await page.waitForRequest((r) => r.url().includes('/api/sync') && !!r.postData()?.includes('"data":null'), {
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('link', { name: 'Settings' }).click();
  await synced(page);
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.getByText('No workouts yet')).toBeVisible();

  const other = await secondDevice(browser, email);
  await other.goto('settings');
  await synced(other);
  await other.goto('history');
  await expect(other.getByText('No workouts yet')).toBeVisible();
});

/** The notes of every workout stored on this device. */
const storedNotes = (page: Page) =>
  page.evaluate(async () => {
    const wait = <T>(r: IDBRequest<T>) =>
      new Promise<T>((ok, fail) => {
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      });
    const { id } = JSON.parse(localStorage.getItem('perstiva.session')!).user;
    const db = await wait(indexedDB.open(`perstiva-${id}`));
    const workouts = await wait<{ notes: string }[]>(
      db.transaction('workouts').objectStore('workouts').getAll(),
    );
    db.close();
    return workouts.map((w) => w.notes);
  });

test('keeps a note from another device when correcting a workout', async ({ page, browser }) => {
  const email = await register(page);
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await finishWorkout(page);
  const workout = page.url();
  await page.goto('settings');
  await synced(page);
  await page.goto(workout);
  await page.getByRole('button', { name: 'Workout options' }).click();
  await page.getByRole('menuitem', { name: 'Correct workout' }).click();
  await page.getByLabel('Set 1 reps').fill('9');

  const other = await secondDevice(browser, email);
  await other.goto('settings');
  await synced(other);
  await other.goto(workout);
  await other.getByLabel('Notes').fill('Felt easy');
  await other.getByRole('button', { name: 'Save notes' }).click();
  await other.waitForResponse(
    (r) => r.url().includes('/api/sync') && !!r.request().postData()?.includes('Felt easy'),
  );

  // Coming back to the app fetches the note while the correction is still open.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => storedNotes(page), { timeout: 15_000 }).toContain('Felt easy');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('80 × 9')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Notes')).toHaveValue('Felt easy');
});
