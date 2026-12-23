import { Pool } from 'pg';

export interface Sql {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Sql {
  tx<T>(fn: (sql: Sql) => Promise<T>): Promise<T>;
}

export function connect(connectionString: string): Db {
  // Supabase may run many copies of the function at once, so each holds very few connections and lets go of idle ones.
  const pool = new Pool({
    connectionString,
    max: 2,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', (e: Error) => console.error('Idle database connection failed:', e.message));
  return {
    query: async (text, params) => (await pool.query(text, params)).rows,
    async tx(fn) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('begin');
        await client.query("set local statement_timeout = '30s'");
        const result = await fn({ query: async (text, params) => (await client.query(text, params)).rows });
        await client.query('commit');
        return result;
      } catch (e) {
        await client.query('rollback').catch((x: Error) => {
          broken = x;
        });
        throw e;
      } finally {
        client.release(broken);
      }
    },
  };
}

/** Runs `fn` as the owner, with our private schema in reach. */
export const inSchema = <T>(db: Db, fn: (sql: Sql) => Promise<T>): Promise<T> =>
  db.tx(async (sql) => {
    await sql.query('set local search_path = perstiva');
    return fn(sql);
  });

/**
 * Runs `fn` as one user. The transaction drops to an unprivileged role and row-level security limits
 * it to that user's rows, so even a query missing its `where user_id` cannot leak data.
 */
export const asUser = <T>(db: Db, userId: string, fn: (sql: Sql) => Promise<T>): Promise<T> =>
  inSchema(db, async (sql) => {
    await sql.query("select set_config('app.user_id', $1, true)", [userId]);
    await sql.query('set local role perstiva_app');
    return fn(sql);
  });
