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

Board invitations grant access by inserting a membership row. Step 8 documents how acceptance verifies the recipient and keeps the email directory private.

Run the [permission checks](supabase/tests/kanban_permissions.sql) under the two fixture identities and the anonymous role. The test commits a fixture card, reads it in a new transaction under the second identity, and removes the fixtures. See [README.md](README.md) for the hosted verification steps.

## Step 4 · User authentication

The React app includes sign-up, login, and password recovery screens. Registration passes the name to the existing Auth profile trigger. Supabase Auth handles credentials, email confirmation, PKCE callbacks, and token refresh. The account route verifies the current user with Auth before reading the user's profile through the existing RLS policy. Recovery links open a dedicated password form, and successful recovery signs out all sessions so the user can sign in with the new password.

Review responsive layouts and form states in a browser. Verify login, invalid credentials, refresh persistence, profile display, logout, and protected routing with two confirmed test users. Verify actual email delivery separately using an eligible mailbox and the exact callback URLs in [README.md](README.md).

## Step 5 · Board management

The protected dashboard lists boards visible to the signed-in user under the existing RLS policies. Owners can create, rename, and delete their boards, and add and rename columns. Shared members can open boards and see their columns. The workspace requests confirmation before deleting a board.

The default-column trigger runs after the existing owner-membership trigger and uses the existing column-insert policy. Adding the board, membership, and default columns succeeds or rolls back as one transaction. The three default positions are 0, 1, and 2. Existing boards keep their existing columns.

Verify the atomic failure case locally and the board and column lifecycle on hosted Supabase. With two real Auth accounts, verify private-board isolation, authorized view-only access, and persisted changes after refresh. Keep live email delivery on the [final testing checklist](README.md#final-testing-checklist).

## Step 6 · Task card management

Board columns show task cards with assignees and due dates. The details dialog provides the description and edit or delete controls for owners and editors. Viewers can read details. The form validates titles, prevents a second submission while saving, and uses a column dropdown for moves.

The save function runs with the caller’s existing database rights. It preserves positions for in-column edits and appends new or moved cards under a transaction lock per destination column. The roster function exposes only IDs and names of members on an authorized board. Existing profile, board, and card policies and the assignment foreign key remain in force.

Verify the full card lifecycle and refresh persistence on hosted Supabase using separate Auth accounts. Check editor, viewer, and nonmember behavior, assignment restrictions, and concurrent appends. Keep live email delivery on the [final testing checklist](README.md#final-testing-checklist).

## Step 7 · Drag-and-drop ordering

Owners and editors move cards with a mouse, touch, or a keyboard drag handle. The board gives a drop preview, announces keyboard positions, and keeps the card body and column dropdown available. Viewers can still open task details.

The ordering migration normalizes older positions and adds a unique constraint per column. Saves and drags share a board transaction lock. A drag checks expected card IDs in both columns before making a single atomic update. The UI restores the previous order after a failed save and offers to reload the latest order after a conflict.

Verify dragging, cancellation, rollback, and concurrent moves. Refresh and sign in through another browser instance to verify persisted ordering. Keep live email delivery on the [final testing checklist](README.md#final-testing-checklist).

## Step 8 · Teammate invitations and membership

The Share Board dialog lets owners create seven-day invitation links for Editors or Viewers. Recipients must sign in with the exact confirmed email before accepting. The database stores only the token digest, prevents duplicate pending invites, and grants membership and consumes a token in one transaction. Existing member roles take precedence if access was granted separately.

Owners can view the roster, confirm role changes, revoke pending invitations, and remove teammates. Invite data is private to an owner-authorized API, and the five application tables retain their existing RLS policies. The app provides link copying and an email draft for manual delivery.

Use two hosted Auth accounts to verify private isolation, acceptance, Editor and Viewer behavior, and removal. Cover expired and unconfirmed invitations with the local database fixture, and keep live confirmation and recovery delivery on the [final testing checklist](README.md#final-testing-checklist).

## Step 9 · Interface polish and quality assurance

The auth screens, workspace, cards, and sharing controls share the same type, color, spacing, focus, and status styles. Light and dark mode persist per browser. Search and filters use the cards the current user can read. Filtered views keep task editing and dropdown movement available. Dragging uses the full column order.

The [verification report](docs/step-9-verification.md) records local database tests, two-account hosted regressions, browser and accessibility checks, timing samples, and screenshots. The project owner verified live confirmation and recovery links. Keep the [final testing checklist](README.md#final-testing-checklist) current through deployment.

## Step 10 · Public deployment and submission

The public repository deploys to GitHub Pages from `main`. The Pages build provides direct static entry points for authentication, invitations, the dashboard, and board links. The existing Supabase project supplies Auth and data under the same policies. Record verified production behavior and use the [demonstration guide](docs/demonstration.md) for the two-laptop acceptance test.

## Column deletion

Owners can confirm deletion of an empty column when the board has another column. The database function verifies ownership and serializes deletion with card movement and other column deletions. A foreign key protects cards, and existing whole-board deletion still cascades to its cards. Surviving columns retain their positions. Test with disposable boards only.

Review, verify, and commit each task before starting another.
