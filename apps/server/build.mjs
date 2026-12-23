// Bundles the function into the one file Supabase runs. `--watch` rebuilds on change.
import { build, context } from 'esbuild';
import { readFileSync } from 'node:fs';

const { dependencies } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));
const options = {
  absWorkingDir: import.meta.dirname,
  entryPoints: ['src/index.ts'],
  outfile: '../../supabase/functions/api/index.js',
  bundle: true,
  platform: 'neutral',
  mainFields: ['module', 'main'],
  conditions: ['import'],
  format: 'esm',
  target: 'es2023',
  logLevel: 'info',
  plugins: [
    {
      name: 'deno-npm',
      // The Postgres driver needs Node's sockets, so Deno loads it from npm itself.
      setup: (b) =>
        b.onResolve({ filter: /^pg$/ }, () => ({
          path: `npm:pg@${dependencies.pg.replace('^', '')}`,
          external: true,
        })),
    },
  ],
};
if (process.argv.includes('--watch')) await (await context(options)).watch();
else await build(options);
