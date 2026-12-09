# Deployment verification

[Live site](https://allantrinidad-dot.github.io/kanban-board/) · [Public repository](https://github.com/allantrinidad-dot/kanban-board) · [First successful Pages workflow](https://github.com/allantrinidad-dot/kanban-board/actions/runs/48335787498)

Tests ran on the GitHub Pages website against Supabase Free using two real disposable Auth accounts and temporary boards. The temporary test boards were removed after verification.

| Area | Result |
| --- | --- |
| Hosting and routing | GitHub Actions built and published the site. Direct entry and refresh worked on authentication, invitation, dashboard, and board routes. The board entry point accepts its ID as a query parameter and serves the application with HTTP 200. |
| Authentication | Both real accounts signed in, restored their sessions on refresh, and lost protected access after logout. An incorrect password was rejected. Signup confirmation and recovery callbacks ran on the deployed frontend with simulated Auth responses. |
| Boards and tasks | Board creation, default columns, rename, deletion, task editing, assignment, due dates, dropdown movement, search and filters, and saved changes after refresh passed. |
| Ordering and shared access | Mouse, keyboard, and emulated touch movement passed. Concurrent writes rejected the stale order and a simulated failed save restored the prior order. A live invitation link was accepted in a separate signed-in browser. The owner saw the teammate’s saved edit after refresh. Viewer, revoked, and nonmember access matched the database policies. |
| Database and builds | All local SQL regressions, JavaScript tests, lint, and the production Pages build passed. Supabase Auth returned HTTP 200 and anonymous board access was denied. The credential audit scanned 129 Git history blobs before publication and 14 live routes and assets after publication. The hosted frontend contained the expected project URL and publishable key. The scan found no private credential patterns or test credentials. |
| Browsers | Chrome and Playwright WebKit passed the production smoke tests with no unexpected console or page errors. Native Safari opened sign-in and navigated to password recovery. Firefox completed the interactions, but the strict console check flagged one canceled Manrope font request. |
| Accessibility and layout | Desktop, tablet, and mobile layouts passed. Axe reported zero violations on 10 sampled screen and theme combinations. |

## Screenshots

Captured from the deployed site with sample board data.

- [Desktop board](deployed/desktop-board.png)
- [Desktop sign-in](deployed/desktop-sign-in.png)
- [Tablet dashboard](deployed/tablet-dashboard.png)
- [Mobile board](deployed/mobile-board.png)
- [Mobile sharing](deployed/mobile-sharing.png)

## Remaining verification

- Production Auth URL settings require confirmation in the Supabase dashboard. The deployed frontend’s callback paths were tested, and live email delivery was verified previously on localhost. Production live delivery needs an eligible mailbox. A new confirmation test also needs an eligible address without a confirmed app account.
- The separate browser sessions used in automation verify shared access and persistence. Follow the [two-laptop checklist](demonstration.md#two-laptop-acceptance-checklist) to verify those same results on two physical devices.
