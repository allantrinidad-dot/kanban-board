# Project prompts

## Setup

Set up Project 1, Kanban Board for Teams, in `~/Desktop/kanban-board`. Initialize Git, scaffold React and Vite, prepare a Supabase Free connection, and document the professor's requirements and planned database and RLS design. Verify and review the setup, commit it, and report the results before implementing a feature.

## Hosted Supabase connection

Configure the existing Free project's URL and publishable key in the ignored `.env.local` file. Verify Auth and PostgREST with `npm run check:supabase`, and verify PostgreSQL with a read-only query. Run lint and the production build. Review and commit the connection changes after verification. Keep database credentials out of Git and check output. Stop at the connection milestone.

## Database schema and security

Apply the five-table migration to the existing Supabase Free project. Verify Auth profile creation, board isolation, owner-controlled roles, ordering, and assignment constraints with two independent test identities. Check persistence through a fresh session. Run lint and the production build, review the changes, and commit after hosted verification. Stop at Step 3.

## User authentication

Implement responsive sign-up, login, email confirmation, password recovery, and a protected account page using Supabase Auth and the existing profile trigger. Verify registration, invalid credentials, session refresh, logout, and protected access with two hosted test accounts. Record email-delivery limits separately from browser and API results. Keep database policies in place and stop at Step 4.

## Board management

Build the responsive board dashboard and column editor with Supabase persistence. Create the three default columns atomically with each new board, preserve owner and membership policies, and confirm board deletion. Verify create, rename, delete, column management, and refresh persistence. Use two hosted Auth accounts to verify private-board isolation. Keep live email delivery on the final testing checklist and stop at Step 5.

## Task card management

Add responsive task cards and a details dialog with title, description, board-member assignment, and due date. Support creation, editing, deletion confirmation, and moving by column dropdown with persisted positions. Preserve database access policies and verify the owner, editor, viewer, and nonmember cases on hosted Supabase. Keep live authentication email delivery on the final testing checklist and stop before drag-and-drop or invitations.

## Drag-and-drop ordering

Add mouse, touch, and keyboard card dragging for owners and editors. Preserve task details and dropdown movement. Save atomic, unique positions, reject stale order updates, and restore the previous UI when saving fails. Verify cancellation, refresh persistence, another signed-in browser, and viewer and nonmember permissions. Keep email delivery on the final testing checklist and stop before invitations.

## Teammate invitations and membership

Implement owner-only board sharing with expiring, single-use, hashed invitation links for Editors and Viewers. Require a matching confirmed Supabase email, preserve private boards, and provide a copyable link for manual delivery. Verify invite acceptance, expiry, revocation, reuse, role changes, and removal. Use two hosted accounts for cross-session testing and stop before Project 2.

## Interface polish and quality assurance

Polish all Project 1 screens with a consistent system, saved light and dark preferences, and task search and filters. Review and commit each working improvement. Run the existing SQL and two-account browser regressions, audit accessibility and credentials, verify live Auth emails where possible, and save real desktop, tablet, and mobile screenshots. Record actual browser coverage and limitations. Stop before deployment and Project 2.

## Public deployment and submission

Push the existing Project 1 history to a separate public repository and deploy it to GitHub Pages through Actions. Verify the Pages base path, direct links, Supabase callbacks, and shared-board access in separate browser sessions. Scan for credentials, capture deployed screenshots, and record the tested scope in the README and three-minute demonstration guide. Stop after Project 1.

## Delete a column

Add an owner-only trash control beside the column rename icon. Confirm before deleting and preserve every task, the last remaining column, and the order of surviving columns. Verify permissions, cancellation, persistence, and desktop and mobile behavior on disposable boards. Run SQL and JavaScript regressions, lint, and production builds, then commit, push, and verify Pages.

## Future single-feature task template

Implement [one feature] in Project 1. Follow `AGENTS.md` and use `PLAN.md` for the proposed design. Keep the change scoped to this feature. Verify the behavior and any affected access policies, review the diff for scope and sensitive data, commit the working step, and summarize the result.
