import { useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { backupSchema, type Backup } from '@perstiva/core';
import { accountsAvailable, api, type User } from '../lib/api';
import { saveSettings, useData } from '../lib/data';
import { snapshot } from '../lib/db';
import { fmtRest, plural } from '../lib/format';
import {
  clearData,
  deleteAccount,
  guestHasContent,
  mergeInto,
  moveGuestData,
  session,
  signOut,
  unsyncedCount,
} from '../lib/session';
import { stopRest } from '../lib/restTimer';
import { syncNow, syncStatus } from '../lib/sync';
import { setTheme, themePref } from '../lib/theme';
import {
  Button,
  ButtonLink,
  Card,
  Dialog,
  Field,
  Input,
  PageHeader,
  Segmented,
  Select,
  Switch,
  useConfirm,
} from '../ui';
import { toast, toastError } from '../ui/toast';
import { REST_OPTIONS } from './RoutineEditor';

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="mb-2 font-semibold">{title}</h2>
    <Card className="divide-y divide-line">{children}</Card>
  </section>
);
const Row = ({ label, hint, children }: { label: string; hint?: ReactNode; children?: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5">
    <div className="min-w-48 flex-1">
      <p className="font-medium">{label}</p>
      {hint && <p className="text-sm text-ink-2">{hint}</p>}
    </div>
    {children}
  </div>
);

export function Settings() {
  const { db, settings } = useData();
  const set = (patch: Parameters<typeof saveSettings>[2]) =>
    void saveSettings(db, settings, patch).catch(toastError);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Settings" />
      <div className="space-y-8">
        <Account />
        <Section title="Training">
          <Row label="Units" hint="Existing weights are converted, not changed">
            <Segmented
              label="Units"
              value={settings.unit}
              onChange={(unit) => set({ unit })}
              options={[
                { value: 'kg', label: 'Kilograms' },
                { value: 'lb', label: 'Pounds' },
              ]}
            />
          </Row>
          <Row label="Start the rest timer after each set">
            <Switch
              label="Start the rest timer after each set"
              checked={settings.autoRest}
              onChange={(autoRest) => set({ autoRest })}
            />
          </Row>
          <Row label="Default rest" hint="Used when an exercise doesn’t have its own">
            <Select
              aria-label="Default rest"
              className="w-28"
              value={settings.defaultRestSec}
              onChange={(e) => set({ defaultRestSec: Number(e.target.value) })}
            >
              {REST_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {fmtRest(s)}
                </option>
              ))}
            </Select>
          </Row>
        </Section>
        <Section title="Appearance">
          <Row label="Theme">
            <Segmented
              label="Theme"
              value={themePref.use()}
              onChange={setTheme}
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </Row>
        </Section>
        <YourData />
      </div>
    </div>
  );
}

function Account() {
  const s = session.use();
  const status = syncStatus.use();
  const { db } = useData();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'password' | 'delete' | null>(null);
  const [moving, setMoving] = useState(false);
  const guestData = useLiveQuery(async () => !!s && (await guestHasContent()), [s]);
  const failed = useLiveQuery(() => db.outbox.filter((e) => !!e.error).toArray(), [db]) ?? [];

  if (!s)
    return (
      <Section title="Account">
        <Row
          label="You’re using Perstiva as a guest"
          hint={
            <>
              Everything works, but your data is only in this browser and can be lost if its data is cleared.{' '}
              {accountsAvailable
                ? 'An account backs it up and syncs your devices, and your training moves with you.'
                : 'This site has no accounts, so export a backup regularly.'}
            </>
          }
        >
          {accountsAvailable && (
            <div className="flex gap-2">
              <ButtonLink to="/register" variant="primary">
                Create account
              </ButtonLink>
              <ButtonLink to="/signin">Sign in</ButtonLink>
            </div>
          )}
        </Row>
      </Section>
    );

  const leave = async () => {
    try {
      await syncNow(db);
    } catch {
      /* handled below */
    }
    const n = await unsyncedCount();
    if (
      n &&
      !(await confirm({
        title: 'Sign out and lose changes?',
        body: `${plural(n, 'change hasn’t', 'changes haven’t')} reached the server yet. Signing out now deletes ${n === 1 ? 'it' : 'them'} from this device.`,
        confirm: 'Sign out anyway',
        danger: true,
      }))
    )
      return;
    await signOut();
    await navigate('/');
    toast('Signed out');
  };
  const move = async () => {
    setMoving(true);
    try {
      const r = await moveGuestData();
      toast(
        r.complete
          ? `Moved ${plural(r.moved, 'item')} into your account`
          : 'Added here. The rest will finish when you’re back online.',
      );
    } catch (e) {
      toastError(e);
    } finally {
      setMoving(false);
    }
  };
  const text = {
    idle: status.at ? 'Everything is synced' : 'Connecting…',
    syncing: 'Syncing…',
    offline: 'Offline. Changes are saved here and will sync later.',
    error: status.message ?? 'Sync failed. It will retry shortly.',
    'signed-out': 'Your session ended. Sign in again to keep syncing.',
  }[s.expired ? 'signed-out' : status.state];

  return (
    <Section title="Account">
      <Row label={s.user.email} hint={text}>
        {!s.expired ? (
          <Button busy={status.state === 'syncing'} onClick={() => syncNow(db).catch(toastError)}>
            Sync now
          </Button>
        ) : (
          <ButtonLink to="/signin" variant="primary">
            Sign in
          </ButtonLink>
        )}
      </Row>
      {failed.length > 0 && (
        <Row
          label={`${plural(failed.length, 'item')} couldn’t be synced`}
          hint={
            <>
              The server said: {failed[0]!.error}. {failed.length === 1 ? 'It’s' : 'They’re'} still safe on
              this device; edit {failed.length === 1 ? 'it' : 'them'} to try again.
            </>
          }
        />
      )}
      {guestData && !s.expired && (
        <Row
          label="Guest data on this device"
          hint="Training you logged before signing in. Duplicates are skipped and nothing in your account is replaced."
        >
          <Button busy={moving} onClick={move}>
            Move into account
          </Button>
        </Row>
      )}
      {!s.expired && (
        <Row label="Password">
          <Button onClick={() => setDialog('password')}>Change password</Button>
        </Row>
      )}
      <Row label="Sign out" hint="Removes your data from this device. It stays in your account.">
        <Button onClick={() => void leave().catch(toastError)}>Sign out</Button>
      </Row>
      {!s.expired && (
        <Row label="Delete account" hint="Permanently erases your account and training data">
          <Button variant="danger" onClick={() => setDialog('delete')}>
            Delete account
          </Button>
        </Row>
      )}
      {dialog === 'password' && <PasswordDialog user={s.user} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <DeleteDialog onClose={() => setDialog(null)} />}
    </Section>
  );
}

function useSubmit(fn: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      setBusy(false);
    }
  };
  return { busy, error, submit };
}
function PasswordDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const { busy, error, submit } = useSubmit(async () => {
    await api.changePassword(user, current, next);
    toast('Password changed. Other devices were signed out.');
    onClose();
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Change password"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} onClick={submit}>
            Change password
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Current password" error={error}>
          {(a) => (
            <Input
              {...a}
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          )}
        </Field>
        <Field label="New password" hint="At least 10 characters">
          {(a) => (
            <Input
              {...a}
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          )}
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
function DeleteDialog({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState('');
  const navigate = useNavigate();
  const { busy, error, submit } = useSubmit(async () => {
    await deleteAccount(password);
    await navigate('/');
    toast('Your account was deleted');
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Delete account"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep account
          </Button>
          <Button variant="danger" busy={busy} onClick={submit}>
            Delete forever
          </Button>
        </>
      }
    >
      <p className="mb-4 text-ink-2">
        Every workout, routine and achievement in your account will be erased, on the server and on this
        device. This can’t be undone. Export a backup first if you might want them.
      </p>
      <Field label="Enter your password to confirm" error={error}>
        {(a) => (
          <Input
            {...a}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
      </Field>
    </Dialog>
  );
}

function ClearDialog({ onExport, onClose }: { onExport: () => void; onClose: () => void }) {
  const { db } = useData();
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useSubmit(async () => {
    await clearData(db, password);
    stopRest();
    toast('Your data was cleared');
    onClose();
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Clear all data?"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep my data
          </Button>
          <Button variant="danger" busy={busy} onClick={submit}>
            Clear everything
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-ink-2">
          This erases every workout, routine and custom exercise, your weekly target and plan, and your XP,
          rank and achievements
          {db.isGuest
            ? ''
            : ', on the server and on all your devices. That includes workouts another device hasn’t synced yet'}
          . {db.isGuest ? 'Your preferences stay.' : 'Your account and preferences stay.'} This can’t be
          undone.
        </p>
        <Button onClick={onExport}>Export a backup first</Button>
        {!db.isGuest && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <Field label="Enter your password to confirm" error={error}>
              {(a) => (
                <Input
                  {...a}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </Field>
          </form>
        )}
        {db.isGuest && error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

function YourData() {
  const { db } = useData();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [clearing, setClearing] = useState(false);
  const s = session.use();
  const download = async () => {
    const data: Backup = {
      app: 'perstiva',
      version: 1,
      exportedAt: new Date().toISOString(),
      ...(await snapshot(db)),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: `perstiva-${data.exportedAt.slice(0, 10)}.json`,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const restore = async (f: File) => {
    setBusy(true);
    try {
      const parsed = backupSchema.safeParse(
        await f
          .text()
          .then(JSON.parse)
          .catch(() => null),
      );
      if (!parsed.success) {
        toast('That isn’t a Perstiva backup, or it’s damaged. Nothing was changed.', { tone: 'error' });
        return;
      }
      const p = await mergeInto(db, parsed.data, 'imported');
      const n = p.exercises.length + p.routines.length + p.workouts.length;
      toast(
        n
          ? `Imported ${plural(n, 'item')}${p.skipped ? `, skipped ${p.skipped} you already had` : ''}`
          : 'You already have everything in that backup',
      );
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="Your data">
      <Row label="Export your data" hint="Everything as one JSON file">
        <Button onClick={() => void download().catch(toastError)}>Export</Button>
      </Row>
      <Row label="Import a backup" hint="Adds to what’s here. Nothing is replaced.">
        <Button busy={busy} onClick={() => file.current?.click()}>
          Import
        </Button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label="Backup file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void restore(f);
          }}
        />
      </Row>
      {!s?.expired && (
        <Row
          label="Clear all data"
          hint={
            s
              ? 'Erases your training and progress but keeps your account'
              : 'Erases your training and progress from this browser'
          }
        >
          <Button variant="danger" onClick={() => setClearing(true)}>
            Clear data
          </Button>
        </Row>
      )}
      {clearing && (
        <ClearDialog onExport={() => void download().catch(toastError)} onClose={() => setClearing(false)} />
      )}
    </Section>
  );
}
