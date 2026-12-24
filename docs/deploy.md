# Going live

The website is static files on Cloudflare. Accounts, the database and sync run on Supabase. Without a Supabase project the site still works, for guests only.

## 1. Supabase

1. Create a project, and pick a region near your users.
2. Under **Authentication**, set these. The names move around in the dashboard now and then.

   | Setting                                | Value        |
   | -------------------------------------- | ------------ |
   | Confirm email                          | On           |
   | Minimum password length                | 10           |
   | Require current password when updating | On           |
   | Email code length                      | 6            |
   | Email code expiry                      | 3600 seconds |
   | Anonymous sign-ins, phone sign-ins     | Off          |

3. Under **Email templates**, copy in the two files from `supabase/templates`, with their subjects from `supabase/config.jsonc`. The app asks for a code, so the default templates, which send a link, won't work.
4. Set up an email provider under **SMTP settings**. Supabase's built-in email is only for trying things out.
5. Put the database and function live:
   ```sh
   npx supabase login
   npx supabase link --project-ref <ref>
   npm run build -w @perstiva/server
   npx supabase db push --remote
   npx supabase functions deploy api
   ```

Without `--remote`, database commands act on your local copy.

Don't use `supabase config push`: `config.jsonc` loosens the rate limits for local tests.

To have GitHub do step 5 on every push to `main`, add the repository variable `SUPABASE_PROJECT_REF` and the secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`.

## 2. Cloudflare

1. Under **Workers & Pages**, create a Worker from the GitHub repository.
   - Build command: `npm run build -w @perstiva/web`
   - Deploy command: `npx wrangler deploy`
2. Add the build variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (the publishable key), as described in `apps/web/.env.example`.
3. Add your domain to the Worker. Do this before sharing the site: guests' data belongs to the address they used, and doesn't follow a change of domain.

## 3. Backups

Check what your Supabase plan includes: the free one has had no automatic backups. To take one by hand:

```sh
npx supabase db dump --remote --data-only -f backup.sql
```

Backups contain people's emails and training. Never commit them, and never upload them as artifacts of a public repository, where anyone can download them.
