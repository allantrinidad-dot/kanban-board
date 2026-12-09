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

1. In the [Supabase dashboard](https://supabase.com/dashboard), create a project named **Kanban Board for Teams** in a Free organization. Keep the database password in a password manager.
2. Open **Connect** in the project's dashboard and copy the **Project URL** and **Publishable key** for the Data API.
3. In this project's folder, run `cp -n .env.example .env.local` and open `.env.local` in your editor. Replace the placeholder values with the Project URL and the `sb_publishable_` key.
4. Restart Vite to load the new settings. The setup page reports when the client is configured.

Vite includes `VITE_` values in the browser bundle. Use only the Project URL and publishable key here. Keep the secret key, legacy `service_role` key, database password, and personal access tokens out of the browser, Git, and chat. Git ignores `.env.local`.

To verify the hosted connection before creating tables, run the following from the project folder. It checks the Supabase Auth endpoint and prints only its HTTP status. Expect `Supabase Auth HTTP 200`.

```sh
node --env-file=.env.local --input-type=module -e '
  const url = new URL("/auth/v1/settings", process.env.VITE_SUPABASE_URL);
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!key?.startsWith("sb_publishable_")) process.exit(1);
  const response = await fetch(url, { headers: { apikey: key } });
  console.log("Supabase Auth HTTP", response.status);
  if (!response.ok) process.exitCode = 1;
'
```

See the [React quickstart](https://supabase.com/docs/guides/getting-started/quickstarts/reactjs) and [Supabase API key guide](https://supabase.com/docs/guides/getting-started/api-keys).
