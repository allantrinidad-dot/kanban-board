# Kanban Board for Teams

**[Open the live website](https://allantrinidad-dot.github.io/kanban-board/)** · [Public GitHub repository](https://github.com/allantrinidad-dot/kanban-board) · [Three-minute demonstration and two-laptop checklist](docs/demonstration.md)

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

Run Vite with `npm run dev -- --host localhost --port 5173 --strictPort` for these URLs. See the GitHub Pages deployment section for the production callback URLs and static route setup.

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
4. After applying all migrations, run the entire [permission and persistence test](supabase/tests/kanban_permissions.sql) in an isolated test database. Expect `Kanban permissions and persistence passed`. The test uses two separate temporary Auth records with simulated authenticated claims and also checks the anonymous role. It commits one test card, reads it from a new transaction as the second account, then deletes both fixtures and their board data. Keep the whole file in a single Run so all transactions use the same database session. If execution stops after the first commit, remove only the two fixture accounts (`kanban-updated@example.invalid` and `kanban-teammate@example.invalid`) in **Authentication → Users** before retrying.

If you later switch from SQL Editor to the Supabase CLI, reconcile the applied migration version in the CLI migration history before running `db push`. The SQL Editor applies the SQL without recording a CLI migration entry.

## Manage boards and columns

For a fresh Supabase project, run the [default-column migration](supabase/migrations/20261209000200_board_default_columns.sql) in SQL Editor after the base schema. Run each migration once in filename order. The database inserts the owner membership and the three default columns in the same transaction as the new board. Existing boards keep their existing columns.

Sign in to open your board dashboard at `/account`. Create a board, open it, then use the board or column controls to make changes. Only the owner sees editing controls. Authorized teammates can open shared boards and view their columns. When deleting a board, verify the name in the confirmation dialog before confirming.

For a smoke test, create a board and check the order of **To Do**, **In Progress**, and **Done**. Rename the board, add and rename a column, and refresh to verify persistence. With a second disposable account, verify the private board is absent from the dashboard and unavailable by its direct URL. Test that canceling deletion keeps the board, then confirm deletion and refresh to verify it stays gone. The [local SQL test](supabase/tests/board_defaults.sql) deliberately fails a default-column insert and checks that the whole board transaction rolls back.

### Delete a column

Apply the [column deletion migration](supabase/migrations/20261209000600_delete_board_column.sql) before deploying this feature. On a board you own, select the trash icon beside the rename icon. Move or remove any tasks in the column before confirming deletion. A board must keep at least one column. The remaining columns keep their saved positions.

The [column deletion SQL regression](supabase/tests/column_deletion.sql) verifies the owner-only operation, nonempty and last-column guards, and ordinary board deletion. For a browser check, use a disposable board. Cancel once, confirm an empty column deletion, and reload to verify that the column stays gone. Use a teammate account to verify that the trash control is unavailable.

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

## GitHub Pages deployment

The [GitHub Actions workflow](.github/workflows/pages.yml) runs tests, lint, and the Pages build on pushes to `main`. The regular Vite build uses `/`. `npm run build:pages` targets `/kanban-board/` and generates a static entry page for each app route. A board’s ID is a query parameter on `/kanban-board/boards/`, which lets a static host serve refreshes and direct links with HTTP 200. Supabase decides whether the signed-in user can see the board.

The GitHub repository variables are `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Deployments use the project URL and publishable key. Database passwords, service-role keys, and personal tokens belong outside the client bundle and repository.

Open **Authentication → URL Configuration** for your Supabase project. In **Site URL**, enter the live site URL and select **Save changes**. Under **Redirect URLs**, select **Add URL** and add each exact production callback below, including the final slash. Keep the local callback entries if you develop locally.

- `https://allantrinidad-dot.github.io/kanban-board/auth/confirm/`
- `https://allantrinidad-dot.github.io/kanban-board/auth/recover/`

See the [final production quality audit](docs/final-audit.md) for Lighthouse results, regression coverage, and current screenshots.

## Database schema

| Application table | Fields and purpose |
| --- | --- |
| `users` | `id`, `email`, and `name`. The profile ID references the Supabase Auth user. |
| `boards` | `id`, `name`, and `owner_id`. Owners manage their boards. |
| `board_members` | `board_id`, `user_id`, and `role`. Stores Owner, Editor, and Viewer access. |
| `columns` | `id`, `board_id`, `title`, and `position`. A new board receives three columns in its creation transaction. |
| `cards` | `id`, `column_id`, `title`, `description`, `assignee_id`, `due_date`, and `position`, plus the internal `board_id` used by constraints. |

RLS protects all five application tables. A private invitations table holds hashed, expiring tokens. Apply the [SQL migrations](supabase/migrations) in filename order when configuring a new project. [PLAN.md](PLAN.md) describes the access and ordering rules.

## Known limitations

Board invitations use copyable links and manual email drafts. The built-in Supabase Auth mailer is limited to eligible project-team addresses and is rate-limited. Board changes appear on the other session after refresh or reopening the board. The physical-device checklist is in the [demonstration guide](docs/demonstration.md).

## Codex contribution

Codex implemented the React and Vite application, Supabase client and SQL migrations, authentication, board and task management, accessible ordering, invitations, responsive themes and filters, regression tests, and the deployment workflow. Codex also prepared the documentation and captures. The project owner supplied the requirements, applied the hosted migrations, and participated in live email verification.

## Deployed screenshots

[Desktop board](docs/deployed/desktop-board.png) · [Tablet dashboard](docs/deployed/tablet-dashboard.png) · [Mobile board](docs/deployed/mobile-board.png) · [Sign-in](docs/deployed/desktop-sign-in.png) · [Mobile sharing](docs/deployed/mobile-sharing.png)

The [deployment verification report](docs/deployed-verification.md) records the two-account tests, browser checks, and remaining verification.

## Final testing checklist

- [x] Verify delivery of live Supabase confirmation and password recovery emails and open both links with an eligible mailbox and the configured local callbacks.
- [x] Verify the locally served production build, protected routes, and core flows with the hosted test project.
- [x] Verify the deployed protected board and authentication routes, and public invitations, using two separate browser sessions.
- [ ] Confirm live confirmation and recovery emails against the deployed callbacks.
- [ ] Complete the professor’s physical two-laptop test.

See the [React quickstart](https://supabase.com/docs/guides/getting-started/quickstarts/reactjs) and [Supabase API key guide](https://supabase.com/docs/guides/getting-started/api-keys).
