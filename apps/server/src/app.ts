import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { syncRequestSchema } from '@perstiva/core';
import type { Db } from './db';
import { ApiError } from './errors';
import { clearData, sync } from './sync';

/** What we read from a Supabase access token once its signature has been checked. */
export interface Claims {
  sub: string;
  session_id: string;
  /** How they signed in, and when (in seconds). */
  amr?: { method: string; timestamp: number }[];
}
/** Null when the token isn't one of ours or has expired. */
export type Verify = (token: string) => Promise<Claims | null>;

/** Erasing data needs the password again, which the browser proves by signing in just before. */
const PASSWORD_FRESH_SEC = 5 * 60;

export function createApp({ db, verify }: { db: Db; verify: Verify }) {
  const app = new Hono<{ Variables: { claims: Claims } }>().basePath('/api');

  // Any site may call this: requests carry a token rather than cookies, so other sites have nothing to borrow.
  app.use(
    cors({
      origin: '*',
      allowHeaders: ['Authorization', 'Content-Type', 'apikey'],
      allowMethods: ['POST'],
      maxAge: 86_400,
    }),
  );
  app.use(
    bodyLimit({
      maxSize: 8 * 1024 * 1024,
      onError: () => {
        throw new ApiError(413, 'too_large', 'That request is too large.');
      },
    }),
  );
  app.use(async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.onError((e, c) => {
    if (e instanceof ApiError) return c.json({ error: { code: e.code, message: e.message } }, e.status);
    console.error(`${c.req.method} ${c.req.path} failed:`, e);
    return c.json({ error: { code: 'server_error', message: 'Something went wrong on the server.' } }, 500);
  });
  app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found.' } }, 404));

  app.use(async (c, next) => {
    const token = c.req.header('authorization')?.match(/^Bearer (\S+)$/)?.[1];
    const claims = token ? await verify(token) : null;
    // A token stays valid for up to an hour after signing out, so check that its session still exists.
    const [live] = claims?.session_id
      ? await db.query('select 1 from auth.sessions where id = $1 and user_id = $2', [
          claims.session_id,
          claims.sub,
        ])
      : [];
    if (!claims || !live) throw new ApiError(401, 'signed_out', 'Your session has ended. Sign in again.');
    c.set('claims', claims);
    await next();
  });

  app.post('/sync', async (c) => {
    const json = await c.req.json().catch(() => {
      throw new ApiError(400, 'bad_json', 'The request was not valid JSON.');
    });
    const r = syncRequestSchema.safeParse(json);
    if (!r.success) throw new ApiError(400, 'invalid', r.error.issues[0]!.message);
    return c.json(await sync(db, c.var.claims.sub, r.data));
  });

  const needPassword = ({ amr }: Claims) => {
    const at = Math.max(0, ...(amr ?? []).filter((a) => a.method === 'password').map((a) => a.timestamp));
    if (Date.now() / 1000 - at > PASSWORD_FRESH_SEC)
      throw new ApiError(403, 'password_needed', 'Enter your password again to do this.');
  };
  app.post('/clear', async (c) => {
    needPassword(c.var.claims);
    await clearData(db, c.var.claims.sub);
    return c.json({ ok: true });
  });
  app.post('/delete', async (c) => {
    needPassword(c.var.claims);
    await db.query('delete from auth.users where id = $1', [c.var.claims.sub]); // everything else goes with it
    return c.json({ ok: true });
  });

  return app;
}
