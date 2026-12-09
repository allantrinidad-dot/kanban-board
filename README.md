# Kanban Board for Teams

Project 1 uses React, Vite, and Supabase Free. See [PLAN.md](PLAN.md) for the five-table schema, authentication, and Row Level Security policies. [AGENTS.md](AGENTS.md) records the professor's requirements and [PROMPTS.md](PROMPTS.md) contains task prompts.

## Run locally

Use a Node.js version supported by [Vite](https://vite.dev/guide/).

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The starter page loads before the Supabase project is configured. Run `npm run lint` and `npm run build` to check the setup.

## Connect Supabase Free

1. Open your Free project in the [Supabase dashboard](https://supabase.com/dashboard).
2. Open **Connect** or **Copy project URL and API keys**. Copy the **Project URL** and **Publishable key** (`sb_publishable_`).
3. If needed, run `cp -n .env.example .env.local` in this project folder. In `.env.local`, set `VITE_SUPABASE_URL` to the Project URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to the publishable key.
4. Restart Vite. The setup page reports when the client is configured.

Vite bundles `VITE_` values in frontend code. Keep the database password, secret key, legacy `service_role` key, and personal access tokens out of frontend environment variables. Git ignores `.env.local`.

Run the hosted connection check from the project folder.

```sh
npm run check:supabase
```

The check prints status only. Auth should return HTTP 200. Before the schema is applied, the Data API reports a missing `boards` table (HTTP 404, `PGRST205`). After migration, the expected result is denied anonymous access (HTTP 401 or 403, `42501`).

## Apply the database schema

1. In the Kanban project’s Supabase dashboard, open **SQL Editor → New query**.
2. Paste the entire [schema migration](supabase/migrations/20261209000100_kanban_schema.sql), from `begin;` through `commit;`, and click **Run** once. The transaction creates all five tables, their policies, and the Auth profile trigger together.
3. Run `npm run check:supabase` again and confirm that anonymous board access is denied.
4. In a fresh SQL Editor query, paste and run the entire [permission and persistence test](supabase/tests/kanban_permissions.sql). Expect `Kanban permissions and persistence passed`. The test uses two separate temporary Auth records with simulated authenticated claims and also checks the anonymous role. It commits one test card, reads it from a new transaction as the second account, then deletes both fixtures and their board data. Keep the whole file in a single Run so all transactions use the same database session. If execution stops after the first commit, remove only the two fixture accounts (`kanban-updated@example.invalid` and `kanban-teammate@example.invalid`) in **Authentication → Users** before retrying.

If you later switch from SQL Editor to the Supabase CLI, reconcile the applied migration version in the CLI migration history before running `db push`. The SQL Editor applies the SQL without recording a CLI migration entry.

See the [React quickstart](https://supabase.com/docs/guides/getting-started/quickstarts/reactjs) and [Supabase API key guide](https://supabase.com/docs/guides/getting-started/api-keys).
