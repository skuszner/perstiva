import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { connect, type Db } from '../src/db';

const dir = new URL('../../../supabase/migrations/', import.meta.url);

/**
 * Real Postgres compiled to WebAssembly, with the two Supabase tables we rely on stubbed, so these
 * tests need no Docker. CI also runs them against Supabase's own database through TEST_DATABASE_URL.
 */
export async function testDb(): Promise<Db> {
  if (process.env.TEST_DATABASE_URL) return connect(process.env.TEST_DATABASE_URL);
  const pg = await PGlite.create();
  await pg.exec(`create schema auth;
    create table auth.users (id uuid primary key);
    create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users on delete cascade);`);
  for (const f of readdirSync(dir).sort()) await pg.exec(readFileSync(new URL(f, dir), 'utf8'));
  return {
    query: async (text, params) => (await pg.query(text, params)).rows as never,
    tx: (fn) =>
      pg.transaction((t) =>
        fn({ query: async (text, params) => (await t.query(text, params)).rows as never }),
      ) as never,
  };
}
