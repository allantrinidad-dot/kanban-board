# Kanban Board for Teams

Project 1 uses React, Vite, and Supabase Free. See [PLAN.md](PLAN.md) for the proposed five-table schema, authentication, and Row Level Security policies. [AGENTS.md](AGENTS.md) records the professor's requirements and [PROMPTS.md](PROMPTS.md) contains task prompts.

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

The check prints status only. Auth should return HTTP 200. The Data API check requests zero rows through the Supabase client. Before the schema is applied, PostgREST returns HTTP 404 with `PGRST205` because its schema cache has no `boards` table. With the table in place, expect HTTP 200. To check PostgreSQL itself before creating tables, run `select 1 as connection_ok;` in the dashboard SQL Editor. It should return one row with `connection_ok` equal to `1`.

See the [React quickstart](https://supabase.com/docs/guides/getting-started/quickstarts/reactjs) and [Supabase API key guide](https://supabase.com/docs/guides/getting-started/api-keys).
