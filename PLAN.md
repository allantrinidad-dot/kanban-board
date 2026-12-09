# Project 1 plan

## Setup milestone

Create the local Git repository, scaffold React and Vite, and prepare the Supabase client and environment template. Verify lint, build, and local startup, review the staged changes, and commit the setup. The database schema follows in Step 3.

## Supabase connection milestone

Use the Free project's URL and publishable key in the ignored `.env.local` file. Verify hosted Auth and the PostgREST Data API with `npm run check:supabase`. Before schema setup, the Data API check confirms that the service responds and reports the missing `boards` table. Verify PostgreSQL with a read-only SQL Editor query. Run lint and a production build, review Git's staged files, and commit the connection tooling and docs.

## Step 3 · Database schema and security

The [migration](supabase/migrations/20261209000100_kanban_schema.sql) creates five application tables in `public`. IDs are UUIDs.

| Table | Fields | Integrity and access |
| --- | --- | --- |
| `users` | `id`, `email`, `name` | The primary key references `auth.users(id)`. A trigger creates new profiles and syncs email changes. Existing Auth users are backfilled. Each user can read their own profile and update their own name. |
| `boards` | `id`, `name`, `owner_id` | Authenticated users create boards under their own identity. Only owners can rename or delete their boards. |
| `board_members` | `board_id`, `user_id`, `role` | Composite primary key. Board creation adds the owner membership. Owners grant, change, and revoke the `editor` and `viewer` roles. The owner row and ownership column are protected from client changes. |
| `columns` | `id`, `board_id`, `title`, `position` | Each column belongs to a board. Owners manage columns. Board members can read them. |
| `cards` | `id`, `column_id`, `title`, `description`, `assignee_id`, `due_date`, `position` and internal `board_id` | Owners and editors manage cards. Viewers can read them. Composite foreign keys restrict moves to columns on the same board and require the assignee to be a member of that board. Removing a member clears their assignments. |

All five tables have RLS and explicit grants. Membership policies use a private function that checks only the caller’s membership. The Auth trigger copies profile data. Authentication credentials stay in Supabase Auth, and profile email stays private to the account.

Positions are nonnegative integers. List columns by board and cards by column using `ORDER BY position, id` to resolve ties deterministically. Indexes cover these queries and the membership and assignment lookups. Deleting a board cascades to its members, columns, and cards. Deleting an owner’s Auth account cascades to its boards.

The membership design gives future invitations a narrow grant target. A future acceptance flow can use a single-use, expiring token stored as a hash in a private schema. Validate the signed-in recipient and the inviter’s current ownership, then consume the invite and insert an editor or viewer membership in one transaction. The eventual invite flow can resolve recipients privately without a public email directory.

Run the [permission checks](supabase/tests/kanban_permissions.sql) under the two fixture identities and the anonymous role. The test commits a fixture card, reads it in a new transaction under the second identity, and removes the fixtures. See [README.md](README.md) for the hosted verification steps.

## Proposed task order

1. Email authentication interface using the existing profile trigger.
2. Board creation and owner management interface.
3. Teammate invitation and acceptance workflow.
4. Column management.
5. Card management.
6. Card movement and ordering.

Review, verify, and commit each task before starting another.
