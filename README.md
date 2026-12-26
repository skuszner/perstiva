<div align="center">

<img src="apps/web/public/icon.svg" alt="" width="96" height="96">

# Perstiva

_From the Latin **perstare**: to persist, to stand firm._

**[perstiva.com](https://perstiva.com)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/app-dark.webp">
  <img src="docs/images/app-light.webp" alt="Perstiva's home page on a computer, and a workout being logged on a phone" width="840">
</picture>

</div>

A workout tracker for strength training: plan routines, log sets in a tap, follow your progress. It works fully as a guest with no account, works offline, and syncs across devices once you sign in.

## Run it locally

Needs Node 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
```

That's enough for guest mode, which is most of the app. For accounts and sync, start Docker and run the local Supabase too:

```sh
npm run db         # the first run downloads a few GB
```

No real emails are sent locally. Read them, including sign-up codes, at http://127.0.0.1:54324. The database browser is at http://127.0.0.1:54323.

After changing `apps/server` or `packages/core`, restart the local function so it picks up the new code: `docker restart supabase_edge_runtime_perstiva`.

| Command             | What it does                                                               |
| ------------------- | -------------------------------------------------------------------------- |
| `npm test`          | Unit and API tests. No Docker needed                                       |
| `npm run test:e2e`  | Browser tests against the production build. Needs `npm run db` and Chrome  |
| `npm run typecheck` | Type-checks every package                                                  |
| `npm run lint`      | Looks for likely mistakes                                                  |
| `npm run format`    | Formats every file. VS Code does this on save, with the Prettier extension |
| `npm run build`     | Builds the website and the function                                        |
| `npm run db:stop`   | Stops the local Supabase, keeping its data                                 |
| `npm run db:reset`  | Empties the local database and applies the migrations again                |

## Layout

| Path            | Contents                                                                              |
| --------------- | ------------------------------------------------------------------------------------- |
| `packages/core` | Rules shared by browser and server: validation, volume, records, streaks, XP, merging |
| `apps/web`      | React app (Vite, Tailwind, IndexedDB)                                                 |
| `apps/server`   | Sync, XP and account deletion, bundled into a Supabase Edge Function                  |
| `supabase`      | Database migrations, email templates and local settings                               |

See [docs/architecture.md](docs/architecture.md) for how it fits together and why, and [docs/deploy.md](docs/deploy.md) to host your own.

> [!NOTE]
> Developed with the help of [Claude Code](https://claude.com/claude-code).

## License

[MIT](LICENSE)
