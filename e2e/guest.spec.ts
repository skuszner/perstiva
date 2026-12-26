import AxeBuilder from '@axe-core/playwright';
import { devices, expect, test } from '@playwright/test';
import { addDays, localDay, newId } from '../packages/core/src';
import { addPlan, finishWorkout, importBackup, importSample, logSet } from './helpers';
import { sampleBackup } from './seed';

/** The sample data with no weekdays set, so the home page offers Push Day whatever day the test runs. */
function unscheduledBackup() {
  const data = sampleBackup(4);
  return { ...data, routines: data.routines.map((r) => ({ ...r, days: [] })) };
}

test('logs a workout as a guest, surviving refreshes and pauses', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await expect(page.getByRole('timer')).toContainText('Rest after Bench Press');
  // Typed but not ticked: must survive too.
  await page.getByRole('region', { name: 'Bench Press' }).getByLabel('Set 2 weight in kg').fill('82,5');
  await page.getByRole('button', { name: 'Pause workout' }).click();
  await expect(page.getByText('Paused.')).toBeVisible();
  await page.reload();
  const bench = page.getByRole('region', { name: 'Bench Press' });
  await expect(bench.getByRole('checkbox', { name: 'Set 1 done' })).toBeChecked();
  await expect(bench.getByLabel('Set 2 weight in kg')).toHaveValue('82.5');
  await expect(page.getByText('Paused.')).toBeVisible();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();

  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('15 sets aren’t ticked off')).toBeVisible();
  await page.getByRole('button', { name: 'Save workout' }).dblclick();
  await expect(page.getByText('First mark')).toBeVisible();
  await expect(page.getByText('640 kg').first()).toBeVisible();
  await page.goto('history');
  await expect(page.getByRole('heading', { name: 'Upper Body' })).toHaveCount(1);
});

test('suggests last time’s numbers, logs them in one tap, and spots a record', async ({ page }) => {
  await addPlan(page, 'Full Body', 'Full Body');
  const start = page.getByRole('button', { name: 'Start Full Body' });
  await start.click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await finishWorkout(page);
  await page.goto('');
  await start.click();
  const bench = page.getByRole('region', { name: 'Bench Press' });
  await expect(bench.getByText('80 × 8')).toBeVisible();
  await bench.getByRole('checkbox', { name: 'Set 1 done' }).click();
  await expect(bench.getByLabel('Set 1 weight in kg')).toHaveValue('80');
  await expect(bench.getByLabel('Set 1 reps')).toHaveValue('8');
  await expect(bench.getByText('Record', { exact: true })).toBeHidden();
  await logSet(page, 'Bench Press', 2, '85', '5');
  await expect(bench.getByText('Record', { exact: true })).toBeVisible();
  await finishWorkout(page);
  await expect(page.getByText(/records? in this workout/)).toBeVisible();
});

test('won’t tick a set it knows nothing about, or save an empty workout', async ({ page }) => {
  await addPlan(page, 'Full Body', 'Full Body');
  await page.getByRole('button', { name: 'Start Full Body' }).click();
  const squat = page.getByRole('region', { name: 'Back Squat' });
  await squat.getByRole('checkbox', { name: 'Set 1 done' }).click();
  await expect(squat.getByRole('checkbox', { name: 'Set 1 done' })).not.toBeChecked();
  await expect(squat.getByLabel('Set 1 weight in kg')).toBeFocused();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('Nothing logged yet')).toBeVisible();
  await page.getByRole('button', { name: 'Discard workout' }).click();
  await expect(page.getByRole('button', { name: 'Start Full Body' })).toBeVisible();
});

test('keeps history intact when the routine and exercise behind it change', async ({ page }) => {
  await page.goto('routines/new');
  await page.getByLabel('Name').fill('Odd lifts');
  await page.getByRole('button', { name: 'Choose exercises' }).click();
  await page.getByLabel('Search exercises').fill('Zercher');
  await page.getByRole('button', { name: 'Create “Zercher”' }).click();
  await page.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Zercher Squat');
  await page.getByLabel('Main muscle').selectOption('quadriceps');
  await page.getByRole('button', { name: 'Create exercise' }).click();
  await page.getByRole('button', { name: 'Add 1 exercise' }).click();
  await page.getByRole('button', { name: 'Save routine' }).click();
  await expect(page.getByRole('heading', { name: 'Odd lifts' })).toBeVisible(); // or the bottom bar's Start gets clicked instead
  await page.getByRole('button', { name: 'Start', exact: true }).first().click();
  await logSet(page, 'Zercher Squat', 1, '60', '5');
  await finishWorkout(page);
  const url = page.url();

  await page.goto('routines');
  await page.getByRole('button', { name: 'Options for Odd lifts' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.goto('exercises');
  await page.getByLabel('Search exercises').fill('zercher');
  await page.getByRole('link', { name: /Zercher Squat/ }).click();
  await page.getByRole('button', { name: 'Exercise options' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByText(/Zercher Squat deleted/)).toBeVisible();

  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Odd lifts' })).toBeVisible();
  await expect(page.getByText('Zercher Squat').first()).toBeVisible();
  await expect(page.getByText('60 × 5')).toBeVisible();
});

test('edits, reorders and manages a workout in progress', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  const names = page.locator('main section h2');
  await expect(names.first()).toHaveText('Bench Press');
  await page.getByRole('button', { name: 'Options for Bench Press' }).click();
  await page.getByRole('menuitem', { name: 'Move down' }).click();
  await expect(names.first()).toHaveText('Barbell Row');
  await page.getByRole('button', { name: 'Options for Lat Pulldown' }).click();
  await page.getByRole('menuitem', { name: 'Remove exercise' }).click();
  await expect(names).toHaveCount(5);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(names).toHaveCount(6);
  // A warm-up on its own doesn't make a workout.
  const row = page.getByRole('region', { name: 'Barbell Row' });
  await row.getByRole('button', { name: /^Set 1:/ }).click();
  await page.getByRole('menuitem', { name: 'Warm-up' }).click();
  await row.getByLabel('Warm-up weight in kg').fill('40');
  await row.getByLabel('Warm-up reps').fill('10');
  await row.getByRole('checkbox', { name: 'Warm-up done' }).click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('Nothing logged yet')).toBeVisible();
});

test('converts units without changing what was lifted', async ({ page }) => {
  await addPlan(page);
  await page.goto('settings');
  await page.getByRole('button', { name: 'Pounds' }).click();
  await expect(page.getByRole('button', { name: 'Pounds' })).toHaveAttribute('aria-pressed', 'true'); // shown once it's saved
  await page.goto('');
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  const bench = page.getByRole('region', { name: 'Bench Press' });
  await bench.getByLabel('Set 1 weight in lb').fill('135');
  await bench.getByLabel('Set 1 reps').fill('5');
  await bench.getByRole('checkbox', { name: 'Set 1 done' }).click();
  await finishWorkout(page);
  await expect(page.getByText('135 × 5')).toBeVisible();
  await expect(page.getByText('675 lb').first()).toBeVisible();
});

test('shows which muscles an exercise works', async ({ page }) => {
  await page.goto('exercises');
  await page.getByLabel('Search exercises').fill('romanian');
  await page.getByRole('link', { name: /^Romanian Deadlift/ }).click();
  await expect(
    page.getByRole('img', { name: 'Mainly works hamstrings, and also glutes, back' }),
  ).toBeVisible();
  // A custom exercise previews its muscles while being described.
  await page.goto('exercises');
  await page.getByRole('button', { name: 'New exercise' }).click();
  await page.getByLabel('Main muscle').selectOption('calves');
  await page.getByRole('dialog').getByRole('button', { name: 'Core' }).click();
  await expect(page.getByRole('img', { name: 'Mainly works calves, and also core' })).toBeVisible();
});

test('shows the muscles for each exercise during a workout', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await page.getByRole('button', { name: 'Muscles worked by Bench Press' }).click();
  await expect(
    page.getByRole('dialog').getByRole('img', { name: /^Mainly works chest, and also / }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
});

test('shows the muscles trained on each day of the month', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await logSet(page, 'Dumbbell Shoulder Press', 1, '10', '12');
  await finishWorkout(page);
  await page.goto('');
  await expect(page.getByRole('button', { name: /: chest, shoulders$/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    page.getByRole('img', { name: 'Trained chest, shoulders, with help from triceps' }),
  ).toBeVisible();
});

test('tells apart two workouts with the same name on one day', async ({ page }) => {
  await addPlan(page, 'Full Body', 'Full Body');
  for (const sets of [1, 2]) {
    await page.goto('');
    await page.getByRole('button', { name: 'Start Full Body' }).click();
    for (let n = 1; n <= sets; n++) await logSet(page, 'Bench Press', n, '80', '8');
    await finishWorkout(page);
  }
  await page.goto('');
  const week = page.locator('section', { has: page.getByRole('button', { name: 'Previous month' }) });
  await expect(week.getByRole('listitem').filter({ hasText: /^Full Body.* · 1 set$/ })).toBeVisible();
  await expect(week.getByRole('listitem').filter({ hasText: /^Full Body.* · 2 sets$/ })).toBeVisible();
});

test('follows a repeating cycle instead of the week', async ({ page }) => {
  for (const name of ['Push Day', 'Pull Day', 'Leg Day']) {
    await page.goto('routines/new');
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Choose exercises' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Bench Press/ })
      .first()
      .click();
    await page.getByRole('dialog').getByRole('button', { name: /^Add/ }).click();
    await page.getByRole('button', { name: 'Save routine' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await expect(page.getByRole('img', { name: /^Trains chest, with help from / })).toHaveCount(3);
  await page.getByRole('button', { name: 'Set up a cycle' }).click();
  await expect(page.getByText('at least 5 training days in any week')).toBeVisible();
  await page.getByRole('button', { name: 'Save cycle' }).click();
  await expect(page.getByRole('list', { name: 'Your cycle' }).getByRole('listitem')).toHaveText([
    'Push Day',
    'Pull Day',
    'Leg Day',
    'Rest',
  ]);

  await page.goto('');
  await expect(page.getByText('Next in your cycle')).toBeVisible();
  await page.getByRole('button', { name: 'Start Push Day' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await finishWorkout(page);
  await expect(page.getByRole('progressbar', { name: 'Progress to Bronze II' })).toBeVisible(); // the bar beside the rank measures the rank
  await page.goto('');
  await expect(page.getByRole('progressbar', { name: 'Progress to Bronze II' })).toBeVisible();
  await expect(page.getByText('Done for today. Next is tomorrow')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pull Day' })).toBeVisible();
  await expect(page.getByText('1 of 5 days this week')).toBeVisible();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByText(/: Leg Day planned$/).first()).toBeAttached();
  await expect(page.getByText(/: rest day$/).first()).toBeAttached();
});

test('moves a workout started after midnight to the day before', async ({ page }) => {
  const data = unscheduledBackup();
  const day = addDays(localDay(), -3);
  const at = (h: number, m: number) => {
    const d = new Date(`${day}T00:00:00`);
    d.setHours(h, m);
    return d.toISOString();
  };
  const workout = { ...data.workouts[0]!, localDate: day, startedAt: at(0, 10), completedAt: at(1, 5) };
  await importBackup(page, { ...data, workouts: [workout], settings: null });
  await page.goto(`history/${workout.id}`);
  await page.getByRole('button', { name: 'Workout options' }).click();
  await page.getByRole('menuitem', { name: 'Correct workout' }).click();
  const days = page.getByRole('group', { name: 'Counts towards' }).getByRole('button');
  await expect(days.nth(1)).toHaveAttribute('aria-pressed', 'true');
  const before = await days.first().innerText();
  await days.first().click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Workout corrected')).toBeVisible();
  await expect(page.getByText(new RegExp(`^${before},`))).toBeVisible();
  await page.reload();
  await expect(page.getByText(new RegExp(`^${before},`))).toBeVisible();
});

test('logs a workout that was done days ago', async ({ page }) => {
  await addPlan(page);
  await page.goto('history');
  await page.getByRole('link', { name: 'Log a past workout' }).click();
  await page.getByLabel('Routine').selectOption({ label: 'Upper Body' });
  await expect(page.getByLabel('Name')).toHaveValue('Upper Body');
  const day = addDays(localDay(), -5);
  await page.getByLabel('Date').fill(day);
  await page.getByLabel('Started at').fill('07:30');
  await page.getByLabel('Length in minutes').fill('45');
  await page.getByRole('button', { name: 'Save workout' }).click();
  await expect(page.getByText('Tick off at least one working set.')).toBeVisible();
  await logSet(page, 'Bench Press', 1, '80', '8');
  // Leaving by accident asks first.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await page.getByRole('button', { name: 'Save workout' }).click();
  const unticked = page.getByRole('dialog', { name: 'Save without the unticked sets?' });
  await unticked.getByRole('button', { name: 'Save workout' }).click();
  await expect(page.getByText('45 min')).toBeVisible();
  await expect(page.getByText(/\+\d+ XP/)).toBeVisible();
  await page.reload();
  const label = new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  await expect(page.getByText(new RegExp(`${label}.*, .*7:30`))).toBeVisible();
  await page.goto('workout');
  await expect(page.getByText('No workout in progress')).toBeVisible();
});

test('keeps what was typed when the routine of a past workout changes', async ({ page }) => {
  await addPlan(page);
  await page.goto('history/new');
  const routine = page.getByRole('combobox', { name: 'Routine' });
  const weight = page.getByLabel('Set 1 weight in kg').first();
  await page.getByLabel('Name').fill('Morning lift');
  await routine.selectOption({ label: 'Upper Body' });
  await expect(weight).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue('Morning lift');
  await weight.fill('77'); // not ticked
  await routine.selectOption({ label: 'Lower Body' });
  const ask = page.getByRole('dialog', { name: 'Change routine?' });
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(weight).toHaveValue('77');
});

test('asks before throwing away a correction', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await finishWorkout(page);
  await page.getByRole('button', { name: 'Workout options' }).click();
  await page.getByRole('menuitem', { name: 'Correct workout' }).click();
  await page.getByLabel('Set 1 reps').fill('9');
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByLabel('Set 1 reps')).toHaveValue('9');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('80 × 9')).toBeVisible();
  // Nothing left to lose, so leaving doesn't ask.
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page.getByText('Recent workouts')).toBeVisible();
});

test('keeps a new name when Finish is tapped straight after typing it', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  const name = page.getByLabel('Workout name');
  await name.fill('');
  await name.blur();
  await expect(name).toHaveValue('Upper Body');
  await name.fill('Heavy bench');
  // Phones can press a button without taking the focus out of the box first.
  await page.getByRole('button', { name: 'Finish' }).evaluate((b: HTMLElement) => b.click());
  await page.getByRole('button', { name: 'Save workout' }).click();
  await expect(page.getByRole('heading', { name: 'Heavy bench' })).toBeVisible();
});

test('offers weekdays again once every routine in the cycle is deleted', async ({ page }) => {
  await addPlan(page, 'Full Body', 'Full Body');
  await page.goto('routines');
  await page.getByRole('button', { name: 'Set up a cycle' }).click();
  await page.getByRole('button', { name: 'Save cycle' }).click();
  await expect(page.getByText('Cycle saved')).toBeVisible();
  await page.getByRole('button', { name: 'Options for Full Body' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: /^Upper/ }).click();
  await page.getByRole('link', { name: 'Edit' }).first().click();
  await expect(page.getByRole('button', { name: 'Mon', exact: true })).toBeVisible();
});

test('adds a forgotten exercise when correcting a workout', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await finishWorkout(page);
  await page.getByRole('button', { name: 'Workout options' }).click();
  await page.getByRole('menuitem', { name: 'Correct workout' }).click();
  await page.getByRole('button', { name: 'Add exercises' }).click();
  await page.getByLabel('Search exercises').fill('deadlift');
  await page.getByRole('button', { name: /^Deadlift/ }).click();
  await page.getByRole('button', { name: 'Add 1 exercise' }).click();
  await logSet(page, 'Deadlift', 1, '120', '5');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('link', { name: 'Deadlift' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bench Press' })).toBeVisible();
});

test('clears a guest’s data but keeps preferences', async ({ page }) => {
  await importSample(page, 4);
  await page.getByRole('button', { name: 'Pounds' }).click();
  await page.getByRole('button', { name: 'Clear data' }).click();
  await page.getByRole('button', { name: 'Keep my data' }).click();
  await page.goto('history');
  await expect(page.getByText('Push Day').first()).toBeVisible();
  await page.goto('settings');
  await page.getByRole('button', { name: 'Clear data' }).click();
  await page.getByRole('button', { name: 'Clear everything' }).click();
  await expect(page.getByText('Your data was cleared')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pounds' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('');
  await expect(page.getByText('Pick a plan to start')).toBeVisible();
  await importSample(page, 4); // nothing left behind to clash with a backup
});

test('shows the old and new rank when a workout earns a rank up', async ({ page }) => {
  const data = unscheduledBackup();
  const base = data.workouts[0]!;
  // Two full sessions and a single set come to just under the 400 XP that Bronze II needs.
  const workouts = [3, 2, 1].map((ago) => {
    const localDate = addDays(localDay(), -ago);
    const startedAt = `${localDate}T10:00:00.000Z`;
    const single = [{ ...base.exercises[0]!, sets: base.exercises[0]!.sets.slice(-1) }];
    return {
      ...base,
      id: newId(),
      localDate,
      startedAt,
      completedAt: `${localDate}T11:00:00.000Z`,
      updatedAt: startedAt,
      exercises: ago === 1 ? single : base.exercises,
    };
  });
  await importBackup(page, { ...data, workouts, settings: null });
  await page.goto('');
  await page.getByRole('button', { name: 'Start Push Day' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await finishWorkout(page);
  await expect(page.getByRole('heading', { name: 'Rank up' })).toBeVisible();
  await expect(page.getByText('You went from Bronze III to Bronze II')).toBeAttached();
  await expect(page.getByRole('progressbar', { name: 'Progress to Bronze I' })).toBeVisible();
});

test('shows all of last time’s numbers on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await addPlan(page, 'Full Body', 'Full Body');
  for (const again of [false, true]) {
    await page.goto('');
    await page.getByRole('button', { name: 'Start Full Body' }).click();
    if (again) break;
    await logSet(page, 'Bench Press', 1, '132.25', '12');
    await finishWorkout(page);
  }
  const previous = page
    .getByRole('region', { name: 'Bench Press' })
    .getByText(/132\.25 ×\s12/)
    .first();
  await expect(previous).toBeVisible();
  const fits = await previous.evaluate((el) => {
    const text = document.createRange();
    text.selectNodeContents(el);
    const [t, input] = [text.getBoundingClientRect(), el.nextElementSibling!.getBoundingClientRect()];
    return { oneLine: text.getClientRects().length === 1, clear: t.right <= input.left };
  });
  expect(fits).toEqual({ oneLine: true, clear: true });
});

test('warns before a rank slips, and stops once the week is saved', async ({ page }) => {
  const data = unscheduledBackup();
  const localDate = addDays(localDay(), -14); // so all of last week was missed
  const startedAt = `${localDate}T10:00:00.000Z`;
  const workout = { ...data.workouts[0]!, localDate, startedAt, completedAt: `${localDate}T11:00:00.000Z` };
  const backup = { ...data, workouts: [workout], settings: null };
  await importBackup(page, backup);
  await page.goto('progression');
  await expect(page.getByText('Train once by Sunday to keep it steady.')).toBeVisible();
  await page.goto('');
  await expect(page.getByText('Your rank could slip this week.')).toBeVisible();
  await page.getByRole('button', { name: 'Start Push Day' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await finishWorkout(page);
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'Recent workouts' })).toBeVisible();
  await expect(page.getByText('Your rank could slip this week.')).toBeHidden();
});

test('moves between tabs during a workout without losing your place', async ({ page }) => {
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(bar.getByRole('link', { name: 'Workout' })).toHaveAttribute('aria-current', 'page');
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
  await bar.getByRole('link', { name: 'History' }).click();
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  await bar.getByRole('link', { name: /^Current workout, Rest \d/ }).click();
  await expect(page.getByLabel('Workout name')).toHaveValue('Upper Body');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(400);
});

test('beeps when a rest ends, never later when the next set is ticked', async ({ page }) => {
  // Stands in for a phone's sound: while it's switched off, notes wait and then play once it's back on.
  await page.addInitScript(() => {
    const phone = { on: true, heard: 0, waiting: 0, resumed: [] as (() => void)[] };
    class FakeAudio {
      currentTime = 0;
      destination = {};
      get state() {
        return phone.on ? 'running' : 'suspended';
      }
      resume() {
        return new Promise<void>((done) => (phone.on ? done() : phone.resumed.push(done)));
      }
      createGain() {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
      }
      createOscillator() {
        const start = () => void (phone.on ? phone.heard++ : phone.waiting++);
        return { frequency: {}, connect: (next: unknown) => next, start, stop() {} };
      }
    }
    Object.assign(window, { phone, AudioContext: FakeAudio });
  });
  const heard = () => page.evaluate(() => (window as any).phone.heard as number);
  const setSound = (on: boolean) =>
    page.evaluate((on) => {
      const { phone } = window as any;
      phone.on = on;
      if (!on) return;
      phone.heard += phone.waiting;
      phone.waiting = 0;
      for (const done of phone.resumed.splice(0)) done();
    }, on);
  const timer = page.getByRole('timer');
  await page.clock.install();
  await addPlan(page);
  await page.getByRole('button', { name: 'Start Upper Body' }).click();

  await logSet(page, 'Bench Press', 1, '80', '8');
  await expect(timer).toBeVisible();
  await page.clock.runFor('10:00');
  await expect(timer).toBeHidden();
  expect(await heard()).toBe(2);

  // The phone has switched the sound off by the time this rest ends.
  await logSet(page, 'Bench Press', 2, '80', '8');
  await setSound(false);
  await page.clock.runFor('10:00');
  await expect(timer).toBeHidden();
  await logSet(page, 'Bench Press', 3, '80', '8');
  await setSound(true);
  await expect(timer).toBeVisible();
  expect(await heard()).toBe(2);

  // The whole app was asleep when this one ended.
  await page.clock.fastForward('10:00');
  await expect(timer).toBeHidden();
  expect(await heard()).toBe(2);
});

test('explores training by tapping muscles on the body', async ({ page }) => {
  await importSample(page, 6);
  await page.goto('analytics');
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Muscle groups' }) });
  await card.locator('[data-part=triceps] path').last().click();
  const detail = page.getByRole('region', { name: 'Triceps' });
  await expect(detail.getByText(/^Last trained/)).toBeVisible();
  await expect(detail.getByRole('link', { name: 'Triceps Pushdown' })).toBeVisible();
  await card.locator('[data-part=forearms] path').last().click();
  await expect(page.getByRole('region', { name: 'Forearms' })).toContainText('Not trained directly yet');

  // The same thing without the picture, and the keyboard keeps its place.
  await page.getByRole('button', { name: 'Back to all muscles' }).click();
  const row = card.getByRole('button', { name: /^Chest/ });
  await row.press('Enter');
  await expect(page.getByRole('button', { name: 'Back to all muscles' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row).toBeFocused();

  await row.click();
  await page.getByRole('link', { name: 'See chest exercises' }).click();
  await expect(page.getByRole('button', { name: 'Chest', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.goto('exercises?muscle=calves');
  await expect(page.getByRole('button', { name: 'Calves', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Calves', exact: true })).toBeInViewport({ ratio: 1 });
  await page.getByRole('link', { name: /^Standing Calf Raise/ }).click();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Calves', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('celebrates a record once, without getting in the way', async ({ page }) => {
  await addPlan(page, 'Full Body', 'Full Body');
  const start = page.getByRole('button', { name: 'Start Full Body' });
  await start.click();
  await logSet(page, 'Bench Press', 1, '80', '8');
  await finishWorkout(page);
  await page.goto('');
  await start.click();
  const bench = page.getByRole('region', { name: 'Bench Press' });
  await logSet(page, 'Bench Press', 1, '85', '5');
  await expect(bench.getByText('New record', { exact: true })).toBeVisible();
  await expect(bench.getByText('New record. Heaviest weight, +5 kg')).toBeAttached();
  await expect(bench.getByText('New record', { exact: true })).toBeHidden();
  await expect(bench.getByText('+5 kg', { exact: true })).toBeVisible();
  // The same weight again keeps its badge, but isn't a second record.
  await logSet(page, 'Bench Press', 2, '85', '5');
  await expect(bench.getByText('Record', { exact: true })).toHaveCount(2);
  await expect(bench.getByText('New record', { exact: true })).toBeHidden();
  await logSet(page, 'Bench Press', 3, '90', '5');
  await expect(bench.getByText('New record', { exact: true })).toBeVisible();
});

test('asks what to start, with the next workout first', async ({ page }) => {
  const start = page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Start', exact: true });
  // With no routines there's nothing to ask.
  await page.goto('history');
  await start.click();
  await expect(page.getByLabel('Workout name')).toBeVisible();
  await page.getByRole('button', { name: 'Workout options' }).click();
  await page.getByRole('menuitem', { name: 'Discard workout' }).click();

  await addPlan(page);
  await page.goto('routines');
  await start.click();
  const menu = page.getByRole('dialog', { name: 'Start a workout' });
  await expect(menu.getByRole('button', { name: /^Empty workout/ })).toBeVisible();
  await menu.getByRole('button', { name: /^Upper Body/ }).click();
  await expect(page.getByLabel('Workout name')).toHaveValue('Upper Body');
});

test('offers to install the app when the browser can', async ({ page }) => {
  const more = page.getByRole('button', { name: 'More', exact: true });
  const install = page.getByRole('dialog', { name: 'More' }).getByRole('button', { name: 'Install app' });
  await page.goto('history');
  await more.click();
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
  await expect(install).toBeHidden();
  await page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: () => Promise.resolve(void (document.body.dataset.asked = 'yes')),
    });
    dispatchEvent(e);
  });
  await install.click();
  await expect(page.locator('body')).toHaveAttribute('data-asked', 'yes');
  // An offer can only be used once.
  await more.click();
  await expect(install).toBeHidden();
});

test.describe('on an iPhone', () => {
  test.use({ userAgent: devices['iPhone 15'].userAgent });
  test('explains how to install the app', async ({ page }) => {
    await page.goto('history');
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name: 'Install app' }).click();
    const steps = page.getByRole('dialog', { name: 'Install Perstiva' });
    await expect(steps.getByText('Choose Add to Home Screen')).toBeVisible();
    await expect(steps.getByText(/keeps its own data/)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });
});
