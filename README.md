# Kanban Board for Teams

Project 1 uses React, Vite, and Supabase Free. See [PLAN.md](PLAN.md) for the five-table schema, authentication, and Row Level Security policies. [AGENTS.md](AGENTS.md) records the professor's requirements and [PROMPTS.md](PROMPTS.md) contains task prompts.

## Run locally

Use a Node.js version supported by [Vite](https://vite.dev/guide/).

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The app shows a setup message until Supabase is configured. Run `npm run lint` and `npm run build` to check the setup.

## Connect Supabase Free

1. Open your Free project in the [Supabase dashboard](https://supabase.com/dashboard).
2. Open **Connect** or **Copy project URL and API keys**. Copy the **Project URL** and **Publishable key** (`sb_publishable_`).
3. If needed, run `cp -n .env.example .env.local` in this project folder. In `.env.local`, set `VITE_SUPABASE_URL` to the Project URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to the publishable key.
4. Restart Vite. Sign-in becomes available when the client is configured.

Vite bundles `VITE_` values in frontend code. Keep the database password, secret key, legacy `service_role` key, and personal access tokens out of frontend environment variables. Git ignores `.env.local`.

Run the hosted connection check from the project folder.

```sh
npm run check:supabase
```

The check prints status only. Auth should return HTTP 200. Before the schema is applied, the Data API reports a missing `boards` table (HTTP 404, `PGRST205`). After migration, the expected result is denied anonymous access (HTTP 401 or 403, `42501`).

## Configure and test authentication

In the Supabase dashboard, keep the Email provider and email confirmation enabled. Under **Authentication → URL Configuration → Redirect URLs**, add both callback URLs for the exact local origin you use.

- `http://localhost:5173/auth/confirm`
- `http://localhost:5173/auth/recover`

Run Vite with `npm run dev -- --host localhost --port 5173 --strictPort` for these URLs. For a deployment, add its exact HTTPS callback URLs and set the dashboard Site URL to the deployed origin. The host must serve the React entry page on direct visits to `/login`, `/signup`, `/forgot-password`, `/auth/confirm`, `/auth/recover`, `/account`, `/boards/<id>`, and `/invite`.

The email flows use PKCE. Open a confirmation or recovery link in the same browser profile and at the same site origin where you submitted the form. If a link is expired or opened in a different browser, request a new one. Supabase's built-in mailer sends only to project team addresses and is rate-limited. Use an eligible test mailbox to verify actual delivery, or configure SMTP separately before offering public sign-up. [Redirect URL setup](https://supabase.com/docs/guides/auth/redirect-urls) · [Built-in mailer limits](https://supabase.com/docs/guides/auth/auth-smtp)

For a smoke test:

1. Open `/account` in a signed-out browser. It should redirect to sign-in.
2. Register with a name and an eligible test email, open the confirmation link, and check that the account page displays the name.
3. Use two disposable confirmed Auth accounts in separate browser profiles. For each account, try an invalid password, sign in correctly, refresh `/account`, then sign out and revisit `/account`. The account page verifies the session with Supabase and reads the user's own profile under the existing RLS policy.
4. From sign-in, request a reset, follow the email link in the same browser, set a new password, and sign in again. Keep test passwords in locally ignored files or a password manager. Use the dashboard's **Create new user** if you need to provision disposable confirmed accounts separately from the email-delivery test.

## Apply the database schema

1. In the Kanban project’s Supabase dashboard, open **SQL Editor → New query**.
2. Paste the entire [schema migration](supabase/migrations/20261209000100_kanban_schema.sql), from `begin;` through `commit;`, and click **Run** once. The transaction creates all five tables, their policies, and the Auth profile trigger together.
3. Run `npm run check:supabase` again and confirm that anonymous board access is denied.
4. In a fresh SQL Editor query, paste and run the entire [permission and persistence test](supabase/tests/kanban_permissions.sql). Expect `Kanban permissions and persistence passed`. The test uses two separate temporary Auth records with simulated authenticated claims and also checks the anonymous role. It commits one test card, reads it from a new transaction as the second account, then deletes both fixtures and their board data. Keep the whole file in a single Run so all transactions use the same database session. If execution stops after the first commit, remove only the two fixture accounts (`kanban-updated@example.invalid` and `kanban-teammate@example.invalid`) in **Authentication → Users** before retrying.

If you later switch from SQL Editor to the Supabase CLI, reconcile the applied migration version in the CLI migration history before running `db push`. The SQL Editor applies the SQL without recording a CLI migration entry.

## Manage boards and columns

For a fresh Supabase project, run the [default-column migration](supabase/migrations/20261209000200_board_default_columns.sql) in SQL Editor after the base schema. Run each migration once in filename order. The database inserts the owner membership and the three default columns in the same transaction as the new board. Existing boards keep their existing columns.

Sign in to open your board dashboard at `/account`. Create a board, open it, then use the board or column controls to make changes. Only the owner sees editing controls. Authorized teammates can open shared boards and view their columns. When deleting a board, verify the name in the confirmation dialog before confirming.

For a smoke test, create a board and check the order of **To Do**, **In Progress**, and **Done**. Rename the board, add and rename a column, and refresh to verify persistence. With a second disposable account, verify the private board is absent from the dashboard and unavailable by its direct URL. Test that canceling deletion keeps the board, then confirm deletion and refresh to verify it stays gone. The [local SQL test](supabase/tests/board_defaults.sql) deliberately fails a default-column insert and checks that the whole board transaction rolls back.

## Manage task cards

For a fresh Supabase project, run the [card management migration](supabase/migrations/20261209000300_card_management.sql) after the base schema and default-column migration. On an existing project, apply only pending migrations. The card migration adds a board roster containing member IDs and names, and a save function that runs under the caller’s existing Row Level Security permissions.

Owners and editors can use **Add task**, then enter a title and optional description, assignee, and due date. Click a card to read its details. In **Edit task**, use the **Column** dropdown to move it. New and moved cards append to the destination column. Editing in place keeps the original position. Due dates are calendar dates, and past dates show an **Overdue** label. Review the task title before confirming deletion.

Viewers can open card details. Assignee choices come from the board roster, and the database rejects assignments outside it. The [local SQL test](supabase/tests/card_management.sql) covers saved fields, movement, and role and roster restrictions. For a hosted smoke test, create and edit a card, move it, refresh the board, and test both cancellation and confirmed deletion. Use the owner and a separate disposable member account to verify editor, viewer, and revoked access.

## Drag and reorder cards

Run the [card ordering migration](supabase/migrations/20261209000400_card_ordering.sql) after the card management migration. It preserves the displayed order of existing cards and enforces a unique position within each column.

Owners and editors can drag a card by its handle with a mouse or touch. Drop above or below another card to insert there, or drop in the column’s open area to append. For keyboard moves, focus the handle and press **Space** or **Enter** to pick up. Use **Up** and **Down** to reorder and **Left** or **Right** to change columns, including when columns stack on mobile. Press **Space** or **Enter** to drop, or **Escape** to cancel. The card body still opens details, and the edit form still offers the column dropdown.

The board previews the new order while saving. If the save fails, it restores the previous layout. If another session changed either affected column, use **Reload order** to fetch the latest version before retrying. The [local SQL regression test](supabase/tests/card_ordering.sql) covers same-column and cross-column moves, duplicate positions, stale moves, and viewer restrictions.

## Share a board

Apply the [invitation migration](supabase/migrations/20261209000500_board_invitations.sql) after the card-ordering migration. In a board you own, open **Share board**, enter the teammate’s email, choose Editor or Viewer, and create a link. Copy it before closing the dialog, or open an email draft and send it with your mail app. The app generates a link and uses no automated email service. For an invitation to work on another device, create it from the app’s shared HTTPS deployment so the link uses that address.

The recipient must sign in with the invited, confirmed email and accept the invitation. Invitations expire after seven days and can be used once. If the recipient signed up from the invite and confirmed in another tab, they can return to the original tab or reopen the original invitation link. Owners use **Share board** to review members, change Editor or Viewer permissions, revoke pending invitations, and remove teammates. Removing a member clears that member’s task assignments.

The [invitation SQL test](supabase/tests/board_invitations.sql) covers hashing, duplicate invitations, expiration, revoked links, unconfirmed or mismatched emails, single use, and removal. In two separate browser sessions, check that an invited teammate can open the board after accepting, a viewer can only read it, and a removed teammate loses access on the next request.

## Theme and task filters

Use the theme button on the sign-in screen or in the workspace header. The app starts with your device’s light or dark preference and remembers your selection in that browser. It respects reduced-motion settings.

On a board, search task titles and descriptions or filter by assignee and due date. Filters combine. The column dropdown and task details remain available in filtered views. Clear the filters to drag cards and verify their position in the full column.

## Step 9 verification

Run `npm test`, `npm run lint`, `npm run build`, and `npm run check:supabase` from a configured checkout. Run the SQL files in [supabase/tests](supabase/tests) after all migrations in an isolated test database. See the [verification report and screenshots](docs/step-9-verification.md) for the hosted and browser results.

## Final testing checklist

- [x] Verify delivery of live Supabase confirmation and password recovery emails and open both links with an eligible mailbox and the configured local callbacks.
- [x] Verify the locally served production build, protected routes, and core flows with the hosted test project.
- [ ] Verify the final deployment serves protected board and authentication routes when opened directly.

See the [React quickstart](https://supabase.com/docs/guides/getting-started/quickstarts/reactjs) and [Supabase API key guide](https://supabase.com/docs/guides/getting-started/api-keys).
