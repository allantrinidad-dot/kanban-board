# Step 9 verification

The production build was served locally and connected to the existing Supabase Free project. Hosted tests used two independent disposable Auth accounts and temporary boards. Screenshot fixtures use sample board titles, tasks, and names. The test boards were removed after verification.

| Area | Evidence |
| --- | --- |
| Setup and connection | A clean install succeeded from the npm lockfile. The project’s Auth endpoint responded and all five application tables blocked anonymous reads. Real signed-in requests exercised the existing RLS rules. |
| Authentication | Both hosted test accounts signed in, displayed their profiles, stayed signed in after refresh, and lost protected-page access after sign-out. Invalid credentials were rejected. Browser tests also exercised sign-up validation, confirmation and recovery callbacks, and the password update flow with simulated Auth responses. The project owner confirmed that both live emails arrived and their links worked with an eligible mailbox. |
| Boards and columns | Create, open, rename, delete confirmation, default columns, column add and rename, persistence, and private-board isolation passed. A local forced failure confirmed that board creation and its default columns roll back together. |
| Task cards | Create, view, edit, delete, due dates, member-only assignments, dropdown movement, repeat-submit prevention, and refresh persistence passed. The local and hosted tests covered Owner, Editor, Viewer, and nonmember restrictions. |
| Ordering | Mouse and keyboard dragging, emulated touch, cancellation, persistence in a separately signed-in browser, competing writes, and rollback after a failed save passed. One of two conflicting moves committed and the stale one was rejected. |
| Sharing | Copyable links, matching-email acceptance, duplicate and concurrent single-use protection, revocation, role changes, and removal passed on hosted Supabase. Expiry and unconfirmed-account rejection were also exercised in the isolated PostgreSQL fixture. Separate browsers saw the editor’s persisted change. |
| Theme and filters | System default, saved light and dark preferences, cross-tab propagation, and reduced-motion behavior passed. Search matched titles and descriptions. Assignee and due-date filters worked together, and clearing filters restored drag controls. |
| Browser compatibility | Production smoke flows passed in Chrome 158, Firefox 159, and Playwright WebKit 27.2 at desktop, tablet, and mobile widths. Installed Safari also passed the signed-out redirect and theme-toggle smoke check. Full hosted workflow automation ran in Chrome. |
| Accessibility and links | Axe reported zero violations across 10 sampled screen/theme combinations after the card-label fix. Keyboard checks covered dialog dismissal, card drag and cancel, and filter focus. Nine app entry routes and the main navigation links resolved. The production smoke checks reported no unexpected console or page errors. |
| Security and build | The Row Level Security policies on all five application tables and the prior migrations were preserved. Local SQL regressions, the JavaScript regression suite, lint, and the production build passed. A pattern scan found no credential matches in tracked source, Git history, or build output. Local environment files stayed ignored. |

## Local performance sample

Three Chrome reloads of the production preview at 390 px with a seven-task board and live Supabase returned first contentful paint in **36–52 ms** and showed the first task in **1.32–1.33 seconds**. These are local preview measurements. The initial JavaScript chunk was approximately **133 kB gzip**, and the protected workspace chunk was approximately **27 kB gzip**. The single self-hosted font file was approximately **25 kB**.

## Screenshots

| View | Capture |
| --- | --- |
| Desktop board, light | [1440 px board](screenshots/desktop-board.png) |
| Desktop sign-in, light | [1440 px sign-in](screenshots/desktop-sign-in.png) |
| Tablet dashboard, dark | [820 px dashboard](screenshots/tablet-dashboard.png) |
| Mobile board, dark | [390 px board](screenshots/mobile-board.png) |
| Mobile sharing, dark | [390 px sharing dialog](screenshots/mobile-sharing.png) |

## Remaining verification

Touch was emulated in Chrome. Production hosting, a physical touchscreen pass, and a full manual screen-reader audit remain outside this local check. The built-in authentication mailer still requires an eligible mailbox under the project’s current mail settings. Board invitations use copied links or a manually sent email draft.
