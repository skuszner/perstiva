import { AuthClient } from '@supabase/auth-js';
import { createApp, type Claims } from './app';
import { connect } from './db';

// Runs as a Supabase Edge Function, which provides Deno and these variables.
declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};
const env = (name: string): string => {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`${name} is not set`);
  return v;
};

const key = env('SUPABASE_ANON_KEY');
const auth = new AuthClient({
  url: `${env('SUPABASE_URL')}/auth/v1`,
  headers: { apikey: key },
  persistSession: false,
  autoRefreshToken: false,
});

const app = createApp({
  db: connect(env('SUPABASE_DB_URL')),
  verify: async (token) => {
    const { data, error } = await auth.getClaims(token);
    // "Can't check right now" must not look like "signed out", or a hiccup would end everyone's session.
    if (
      error &&
      (error.status === undefined ? error.name === 'AuthRetryableFetchError' : error.status >= 500)
    )
      throw error;
    return error || !data ? null : (data.claims as unknown as Claims);
  },
});
Deno.serve(app.fetch);
