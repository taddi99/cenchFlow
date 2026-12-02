# CenchFlow

CenchFlow is a React and Vite personal finance workspace. It uses Supabase Auth and Postgres for user-scoped transactions, budgets, and notes.

## Run locally

1. Create a Supabase project.
2. In the Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql).
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_APP_URL` to `.env.local`. Get the Supabase values from the project API settings. Set `VITE_APP_URL` to `http://localhost:5173` for local desktop testing.
4. In Supabase Authentication settings, enable email/password sign-in and add `VITE_APP_URL` to the allowed redirect URLs. For email confirmation links opened on a phone, set it to your deployed public HTTPS URL instead of localhost.
5. To deliver confirmation emails to users, configure a custom SMTP provider in Supabase Authentication settings. Supabase's default email service is intended for testing and may not deliver to arbitrary addresses. Check spam/junk folders and verify the configured sender with your provider if messages are still missing.
6. Install dependencies with `npm install`, then start Vite with `npm run dev`.

Only the Supabase publishable/anon key belongs in this browser app. Never put a Supabase service-role key in a `VITE_` variable. Row-level security in the SQL schema restricts each account to its own rows.

## Data and currencies

Amounts are stored as integer minor units to avoid floating-point arithmetic. Each transaction and budget has its own currency. The dashboard and budget view show only records in the selected currency; the app does not invent exchange rates.

Use the Transactions view to export/import CSV transactions or download/restore a full JSON workspace backup. Backups include all records for the currently signed-in account.

## Checks

- `npm run lint`
- `npm test`
- `npm run build`
