# Project 1 plan

## Setup milestone

Create the local Git repository, scaffold React and Vite, and prepare the Supabase client and environment template. Verify lint, build, and local startup, review the staged changes, and commit the setup. Table migrations and policies are future implementation tasks.

## Supabase connection milestone

Use the Free project's URL and publishable key in the ignored `.env.local` file. Verify hosted Auth and the PostgREST Data API with `npm run check:supabase`. Before schema setup, the Data API check confirms that the service responds and reports the missing `boards` table. Verify PostgreSQL with a read-only SQL Editor query. Run lint and a production build, review Git's staged files, and commit the connection tooling and docs.

## Proposed schema

All five application tables will live in the `public` schema. IDs are UUIDs unless specified.

| Table | Planned fields | Relationships and constraints |
| --- | --- | --- |
| `users` | `id`, `display_name`, `created_at` | `id` is the primary key and references `auth.users(id)`. Keep email and credentials in Supabase Auth. |
| `boards` | `id`, `owner_id`, `name`, `created_at` | `owner_id` references `users(id)`. Ownership comes from this field. |
| `board_members` | `board_id`, `user_id`, `created_at` | Composite primary key `(board_id, user_id)`. Foreign keys reference `boards(id)` and `users(id)`. Each row grants access to one collaborator. |
| `columns` | `id`, `board_id`, `name`, `position` | `board_id` references `boards(id)`. Position is a nonnegative integer. Add a unique constraint on `(board_id, id)` for the card foreign key. |
| `cards` | `id`, `board_id`, `column_id`, `title`, `description`, `position`, `created_at` | `(board_id, column_id)` references `columns(board_id, id)` to enforce same-board placement. Position is a nonnegative integer. |

Index `boards(owner_id)`, `board_members(user_id, board_id)`, and the board or column keys used when ordering columns and cards. Cascade deletion from a board through its memberships, columns, and cards. Decide how to handle deletion of a board owner's account before implementing account deletion.

## Authentication and authorization

Use Supabase Auth for email and password sign-up, email confirmation, sign-in, and sign-out. Configure the local Vite URL and any future deployed redirect URLs explicitly in Supabase. Create each profile using a database trigger keyed to the new Auth user's ID. Use the Auth session to control signed-in screens and enforce data access in the database.

Enable RLS on each table in the migration that creates it. Give the anonymous role no access and grant authenticated users only the operations below. Use `auth.uid()` to identify the caller.

| Table | Read | Create, update, delete |
| --- | --- | --- |
| `users` | Own profile and profiles of users who share a board with the caller | Profile creation through the signup trigger. Users can update only their own display name. |
| `boards` | Owner and collaborators | Authenticated users can create boards with themselves as owner. Only the owner can rename or delete the board. |
| `board_members` | Owner and collaborators on the board | Only the board owner can add or remove collaborators. |
| `columns` | Owner and collaborators | Only the owner can create, rename, reorder, or delete columns. |
| `cards` | Owner and collaborators | Owner and collaborators can create, edit, move within a board, or delete cards. |

Check the existing row with `USING` and proposed values with `WITH CHECK` where applicable. Restrict writable columns so updates cannot reassign ownership or move rows across boards. Use the composite foreign key to enforce that card moves stay in the board. If board and membership policies would query each other recursively, use narrowly scoped membership checks in a private schema with a fixed search path and explicit execution grants. Use database ownership and membership data to make authorization decisions.

Verify with an owner, collaborator, signed-in nonmember, and signed-out visitor. Check that a removed collaborator loses access and that cross-board card moves and unauthorized membership or ownership changes are denied. See the [Supabase RLS guide](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Proposed task order

1. Email authentication and profile creation, with profile access restricted to the caller.
2. Board creation and owner access.
3. Collaborator membership and shared access, including shared-board profile visibility.
4. Column management.
5. Card management.
6. Card movement and ordering.

Review, verify, and commit each task before starting another.
