# Three-minute Kanban demonstration

**Website** [Kanban Board for Teams](https://allantrinidad-dot.github.io/kanban-board/)
**Source** [Public GitHub repository](https://github.com/allantrinidad-dot/kanban-board)

## Before the demo

- Use two separate laptops with Internet access. Open the public website on both.
- Prepare two different confirmed Supabase Auth accounts with inbox access as needed. Use Laptop A for the owner and Laptop B for the teammate. Each person signs in on their own device.
- Create a disposable demo board with a few example tasks so the workflow fits in three minutes. Keep Laptop B signed in but leave its account off that board.
- Use the eligible email address associated with Laptop B’s confirmed account when creating the invitation. Send only the invitation link through a channel you and the teammate already use.

## Presentation

| Time | Show |
| --- | --- |
| 0:00–0:35 | Open the public site on both laptops. On A, open the private demo board and point out the default **To Do**, **In Progress**, and **Done** columns. On B, refresh **Your boards** and show that the demo board is absent. |
| 0:35–1:10 | On A, add a task with a title, description, and due date. Open it to show its details. Drag it to **In Progress** and refresh A to show that the move persisted. On mobile, use **Jump to column** to reach a column. |
| 1:10–1:50 | On A, open **Share board**, create an Editor invitation for B’s email, and share the link. On B, open the link in the signed-in browser, accept it, and open the shared board. |
| 1:50–2:25 | On B, edit the task title and save. Refresh the board on A and show the same title and column. On A, use the assignee and due-date filters, then clear them. |
| 2:25–3:00 | On A, change B to Viewer. Refresh B and show that it can open task details and has no edit or drag controls. End on the public website and GitHub source links. |

## Two-laptop acceptance checklist

1. **Isolation.** Before sharing, open A’s direct board link on B. Expect **Board unavailable**.
2. **Invitation.** Create a public invitation on A and open it on B. Confirm the site stays on the GitHub Pages domain and the correct signed-in account can accept it. Reopen the same link once and expect it to be unavailable.
3. **Persistence.** Edit or move a task on B, refresh A, and confirm the same title and order. Refresh B using its direct board URL and confirm the board opens. Sign out and open the same direct link. After signing in again, confirm it returns to the shared board.
4. **Permissions.** Downgrade B to Viewer, refresh, and check read-only access. Remove B, refresh again, and expect **Board unavailable**.
5. **Record evidence.** Note the date and browsers, plus the observed result for each step. Capture only sample board data. Keep passwords, session details, and unused invitation links out of recordings and screenshots.

If the test is short on time, rehearse steps 1–4 beforehand and show the invite, edit, and permission change during the timed presentation.
