import { AuthClient, type AuthError, type Session } from '@supabase/auth-js';
import type { SyncRequest, SyncResponse } from '@perstiva/core';
import { local } from './store';

const BASE = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
/** The "publishable" key. It only names the project, so it's safe to ship to browsers. */
const KEY = import.meta.env.VITE_SUPABASE_KEY ?? '';

/** False when the site was built without a backend: it's then guest-only. */
export const accountsAvailable = BASE !== '' && KEY !== '';

export interface User {
  id: string;
  email: string;
}

export class RequestError extends Error {
  /** `code` is 'offline' when the server couldn't be reached at all. */
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
const offline = () =>
  new RequestError('offline', "Can't reach the server. Check your connection and try again.");
const signedOut = () => new RequestError('signed_out', 'Your session has ended. Sign in again.');

/** Renews the access token when it's next needed instead of on a timer. */
const auth = new AuthClient({
  url: `${BASE}/auth/v1`,
  headers: { apikey: KEY },
  storageKey: 'perstiva.auth',
  persistSession: true,
  autoRefreshToken: false,
  detectSessionInUrl: false,
});

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match an account.",
  user_already_exists: 'That email already has an account. Try signing in.',
  email_not_confirmed: 'Confirm your email first.',
  otp_expired: 'That code is wrong or has expired. Check it, or ask for a new one.',
  same_password: "That's already your password. Choose a different one.",
  over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.',
  over_email_send_rate_limit: 'Too many emails requested. Wait a while and try again.',
};
type Data<R> = Extract<R, { error: null }> extends { data: infer D } ? D : unknown;
/** Unwraps a Supabase reply, turning its errors into ones worth showing. */
function ok<R extends { data?: unknown; error: AuthError | null }>({ data, error }: R): Data<R> {
  if (!error) return data as Data<R>;
  if (error.name === 'AuthRetryableFetchError')
    throw error.status
      ? new RequestError('server_error', 'The server had a problem. Try again shortly.')
      : offline();
  if (error.name === 'AuthSessionMissingError') throw signedOut();
  throw new RequestError(error.code ?? 'error', MESSAGES[error.code ?? ''] ?? error.message);
}
const userOf = (s: Session): User => ({ id: s.user.id, email: s.user.email ?? '' });

/** Calls our function (apps/server) as `userId`, refusing if someone else has signed in since. */
async function call<T>(path: string, userId: string, body: unknown = {}): Promise<T> {
  if (!navigator.onLine) throw offline(); // renewing a token would otherwise keep retrying for a while
  const { session } = ok(await auth.getSession());
  if (session?.user.id !== userId) throw signedOut();
  let res: Response;
  try {
    res = await fetch(`${BASE}/functions/v1/api/${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
      headers: {
        'Content-Type': 'application/json',
        apikey: KEY,
        Authorization: `Bearer ${session.access_token}`,
      },
    });
  } catch {
    throw offline();
  }
  const json = (await res.json().catch(() => null)) as
    (T & { error?: { code: string; message: string } }) | null;
  if (!res.ok || !json)
    throw new RequestError(
      json?.error?.code ?? 'server_error',
      json?.error?.message ?? 'The server had a problem. Try again shortly.',
    );
  return json;
}

/** Signs in again, which is how the server knows the password was entered just now. */
async function prove(user: User, password: string): Promise<void> {
  try {
    ok(await auth.signInWithPassword({ email: user.email, password }));
  } catch (e) {
    throw e instanceof RequestError && e.code === 'invalid_credentials'
      ? new RequestError('bad_password', "That isn't your current password.")
      : e;
  }
}

export const api = {
  /** Null when the code we've just emailed is needed first. */
  async register(email: string, password: string): Promise<User | null> {
    const { session } = ok(await auth.signUp({ email, password }));
    return session && userOf(session);
  },
  confirm: async (email: string, code: string): Promise<User> =>
    userOf(ok(await auth.verifyOtp({ email, token: code, type: 'signup' })).session!),
  resend: async (email: string): Promise<void> => void ok(await auth.resend({ email, type: 'signup' })),
  login: async (email: string, password: string): Promise<User> =>
    userOf(ok(await auth.signInWithPassword({ email, password })).session),
  forgot: async (email: string): Promise<void> => void ok(await auth.resetPasswordForEmail(email)),
  /** Uses up a reset code. That signs you in, and `setPassword` finishes the job. */
  recover: async (email: string, code: string): Promise<User> =>
    userOf(ok(await auth.verifyOtp({ email, token: code, type: 'recovery' })).session!),
  /** Also signs out every other device. */
  async setPassword(password: string, currentPassword?: string): Promise<void> {
    ok(await auth.updateUser({ password, ...(currentPassword && { current_password: currentPassword }) }));
    ok(await auth.signOut({ scope: 'others' }));
  },
  async changePassword(user: User, current: string, next: string): Promise<void> {
    await prove(user, current);
    await api.setPassword(next, current);
  },
  /** Always forgets the session here, even when the server can't be told. */
  async logout(): Promise<void> {
    await auth.signOut({ scope: 'local' }).catch(() => {});
    local.set('auth', null);
  },
  async clearData(user: User, password: string): Promise<void> {
    await prove(user, password);
    await call('clear', user.id);
  },
  async deleteAccount(user: User, password: string): Promise<void> {
    await prove(user, password);
    await call('delete', user.id);
    local.set('auth', null);
  },
  sync: (userId: string, req: SyncRequest) => call<SyncResponse>('sync', userId, req),
};
