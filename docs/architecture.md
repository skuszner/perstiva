# Architecture

The parts that are hard to work out from the code, and why they are that way.

## Local first

Every screen reads from IndexedDB and every action writes to it. The network is only used by a background sync, so guest mode is the full app, logging works without signal, and a crash loses nothing. Guests and each account have separate local databases, so signing in never mixes data by accident.

## Sync

Each routine, workout, custom exercise and settings record is saved and sent whole. Writes also go into a local outbox. The app sends the outbox to the server's `sync` endpoint, which returns everything that changed since that device last synced.

- **Conflicts.** If two devices changed the same record, the later edit wins. A finished workout is never reopened or discarded by a device that hadn't heard it was finished.
- **Clearing data** raises the account's epoch. A device that is behind is told to drop its copy, including unsynced edits, instead of uploading old data again.
- **Retries** are safe because ids are created on the device and rewards have unique keys.

## Security

- The tables live in a private schema that Supabase's automatic web API doesn't expose. Browsers can only reach them through our function, which is what keeps XP honest.
- User queries run as an unprivileged database role under row-level security, so a query missing its user filter returns nothing. That role can't change XP already granted.
- The function checks that a token's session still exists, so signing out takes effect at once. Clearing data or deleting the account needs a password sign-in within the last five minutes.
- Requests carry a token instead of cookies, which an injected script could read. That's why the content security policy is strict and no third-party scripts are loaded.

## Choices that might look odd

- **There's no table of personal records.** They're worked out from history, so correcting or deleting a workout can't leave a wrong one behind.
- **Built-in exercises ship in the code** with fixed ids, because guests need them offline.
- **Sign-up and password resets use emailed codes, not links.** A link can open in a different browser from the installed app, without its data.
- **Streaks count weeks, and XP covers one session a day and six days a week,** so nobody is pushed to overtrain.
- **XP and rank are separate.** XP never goes down when you stop training. Rank slips after repeated missed weeks.

The progression rules are in `packages/core/src/progression`, with the numbers in `config.ts`.
