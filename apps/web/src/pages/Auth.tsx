import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { emailSchema, passwordSchema } from '@perstiva/core';
import { accountsAvailable, api, RequestError, type User } from '../lib/api';
import { plural } from '../lib/format';
import { GUEST } from '../lib/db';
import { moveGuestData, openDb, session, setSession } from '../lib/session';
import { Mark } from '../components/Brand';
import { Button, Card, Field, Input, TextLink } from '../ui';
import { toast, toastError } from '../ui/toast';

const Shell = ({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) => (
  <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-4 py-10">
    <Link to="/" aria-label="Perstiva home" className="mb-6 self-start text-accent">
      <Mark className="h-9" />
    </Link>
    <h1 className="mb-6 text-2xl font-semibold tracking-tight">{title}</h1>
    {children}
    {footer && <p className="mt-6 text-sm text-ink-2">{footer}</p>}
  </main>
);

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

/** The code from an email. Codes work wherever the app is open, while a link could open a different browser without its data. */
function CodeField({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  return (
    <Field label="Code from the email" error={error}>
      {(a) => (
        <Input
          {...a}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
          className="text-center text-xl tracking-[0.3em] tabular-nums"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        />
      )}
    </Field>
  );
}
function SendAgain({ send }: { send: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const again = async () => {
    setBusy(true);
    try {
      await send();
      toast('Sent a new code');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="ghost" className="w-full" busy={busy} onClick={() => void again()}>
      Send a new code
    </Button>
  );
}
const CODE_MISSING = 'Enter the 6-digit code';

export function AuthPage({ mode }: { mode: 'signin' | 'register' }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState(() => session.get()?.user.email ?? '');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; code?: string; form?: string }>(
    {},
  );
  const [step, setStep] = useState<'idle' | 'auth' | 'moving'>('idle');
  /** Set once the email has to be confirmed, to the address the code went to. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [guest, setGuest] = useState<{ workouts: number; items: number } | null>(null);
  const [bring, setBring] = useState(true);
  useEffect(() => {
    const db = openDb(GUEST);
    void Promise.all([db.workouts.count(), db.routines.count(), db.exercises.count()]).then(([w, r, e]) =>
      setGuest(w + r + e ? { workouts: w, items: w + r + e } : null),
    );
  }, []);
  if (!accountsAvailable) return <Navigate to="/" replace />;
  const current = session.get();
  if (current && !current.expired && step === 'idle') return <Navigate to="/" replace />;

  const finish = async (user: User) => {
    if (guest && bring) setStep('moving');
    setSession({ user });
    if (guest && bring) {
      try {
        const r = await moveGuestData();
        toast(
          r.complete
            ? `Moved ${plural(r.moved, 'item')} into your account`
            : 'Your guest data was added and will finish syncing when you’re online.',
        );
      } catch {
        toast(
          'You’re signed in, but moving your guest data didn’t finish. It’s safe: try again from Settings.',
          { tone: 'error' },
        );
      }
    }
    await navigate('/', { replace: true });
  };

  const submit = async () => {
    const e = emailSchema.safeParse(email);
    const p = mode === 'register' ? passwordSchema.safeParse(password) : null;
    const found = {
      email: e.success ? undefined : e.error.issues[0]!.message,
      password: p && !p.success ? p.error.issues[0]!.message : password ? undefined : 'Enter your password',
    };
    setErrors(found);
    if (!e.success || found.password) return;
    setStep('auth');
    let user: User | null;
    try {
      user = mode === 'register' ? await api.register(e.data, password) : await api.login(e.data, password);
    } catch (x) {
      if (!(x instanceof RequestError && x.code === 'email_not_confirmed')) {
        setErrors({ form: messageOf(x) });
        setStep('idle');
        return;
      }
      // They left before entering their code last time.
      await api.resend(e.data).catch(toastError);
      user = null;
    }
    if (user) return finish(user);
    setConfirming(e.data);
    setStep('idle');
  };

  const confirm = async (email: string) => {
    if (code.length < 6) {
      setErrors({ code: CODE_MISSING });
      return;
    }
    setErrors({});
    setStep('auth');
    let user: User;
    try {
      user = await api.confirm(email, code);
    } catch (x) {
      setErrors({ code: messageOf(x) });
      setStep('idle');
      return;
    }
    await finish(user);
  };

  if (confirming)
    return (
      <Shell
        title="Check your email"
        footer={
          <>
            Already have an account with this email? No code will come.{' '}
            <TextLink to="/signin" onClick={() => setConfirming(null)}>
              Sign in
            </TextLink>{' '}
            instead.
          </>
        }
      >
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void confirm(confirming);
          }}
        >
          <p className="text-ink-2">
            We sent a 6-digit code to <span className="font-medium break-words text-ink">{confirming}</span>.
            It can take a minute, and might be in spam.
          </p>
          <CodeField value={code} onChange={setCode} error={errors.code} />
          <Button type="submit" variant="primary" size="lg" className="w-full" busy={step !== 'idle'}>
            {step === 'moving' ? 'Moving your training…' : 'Continue'}
          </Button>
          <SendAgain send={() => api.resend(confirming)} />
        </form>
      </Shell>
    );
  return (
    <Shell
      title={mode === 'register' ? 'Create your account' : 'Sign in'}
      footer={
        mode === 'register' ? (
          <>
            Already have an account? <TextLink to="/signin">Sign in</TextLink>
          </>
        ) : (
          <>
            New here? <TextLink to="/register">Create an account</TextLink>
          </>
        )
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {errors.form && (
          <p role="alert" className="rounded-lg bg-danger-soft px-4 py-2.5 text-sm text-danger">
            {errors.form}
          </p>
        )}
        <Field label="Email" error={errors.email}>
          {(a) => (
            <Input
              {...a}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Password"
          error={errors.password}
          hint={mode === 'register' ? 'At least 10 characters. A few random words work well.' : undefined}
        >
          {(a) => (
            <Input
              {...a}
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        {mode === 'signin' && (
          <TextLink to="/forgot" className="inline-block">
            Forgot your password?
          </TextLink>
        )}
        {guest && (
          <Card className="p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={bring}
                onChange={(e) => setBring(e.target.checked)}
                className="mt-1 size-5 accent-accent"
              />
              <span>
                <span className="block font-medium">Bring my guest training with me</span>
                <span className="block text-sm text-ink-2">
                  {guest.workouts ? plural(guest.workouts, 'workout') : plural(guest.items, 'item')} on this
                  device. Duplicates are skipped and nothing in your account is replaced.
                </span>
              </span>
            </label>
          </Card>
        )}
        <Button type="submit" variant="primary" size="lg" className="w-full" busy={step !== 'idle'}>
          {step === 'moving' ? 'Moving your training…' : mode === 'register' ? 'Create account' : 'Sign in'}
        </Button>
        <p className="text-center">
          <TextLink to="/">Continue without an account</TextLink>
        </p>
      </form>
    </Shell>
  );
}

export function Forgot() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(() => session.get()?.user.email ?? '');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  /** Set once the code is used up, so a rejected password doesn't need a new code. */
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; code?: string; password?: string }>({});
  if (!accountsAvailable) return <Navigate to="/" replace />;

  const request = async () => {
    const e = emailSchema.safeParse(email);
    if (!e.success) {
      setErrors({ email: e.error.issues[0]!.message });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.forgot(e.data);
      setSentTo(e.data);
    } catch (x) {
      setErrors({ email: messageOf(x) });
    } finally {
      setBusy(false);
    }
  };
  const reset = async (to: string) => {
    const p = passwordSchema.safeParse(password);
    const found = {
      code: user || code.length === 6 ? undefined : CODE_MISSING,
      password: p.success ? undefined : p.error.issues[0]!.message,
    };
    setErrors(found);
    if (found.code || found.password) return;
    setBusy(true);
    let who = user;
    try {
      if (!who) setUser((who = await api.recover(to, code)));
    } catch (x) {
      setErrors({ code: messageOf(x) });
      setBusy(false);
      return;
    }
    try {
      await api.setPassword(password);
    } catch (x) {
      setErrors({ password: messageOf(x) });
      setBusy(false);
      return;
    }
    setSession({ user: who });
    toast('Password changed. You’re signed in, and other devices were signed out.');
    await navigate('/', { replace: true });
  };

  if (!sentTo)
    return (
      <Shell title="Reset your password" footer={<TextLink to="/signin">Back to sign in</TextLink>}>
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void request();
          }}
        >
          <Field label="Email" error={errors.email}>
            {(a) => (
              <Input
                {...a}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Field>
          <Button type="submit" variant="primary" size="lg" className="w-full" busy={busy}>
            Send reset code
          </Button>
        </form>
      </Shell>
    );
  return (
    <Shell title="Choose a new password" footer={<TextLink to="/signin">Back to sign in</TextLink>}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void reset(sentTo);
        }}
      >
        <p className="text-ink-2">
          If <span className="font-medium break-words text-ink">{sentTo}</span> has an account, we’ve sent it
          a 6-digit code.
        </p>
        {!user && <CodeField value={code} onChange={setCode} error={errors.code} />}
        <Field label="New password" error={errors.password} hint="At least 10 characters">
          {(a) => (
            <Input
              {...a}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" busy={busy}>
          Save password
        </Button>
        {!user && <SendAgain send={() => api.forgot(sentTo)} />}
      </form>
    </Shell>
  );
}
