# Users and roles flow

## The three roles

Decided 2026-12-04. The full table is [role-permissions.md](../architecture/role-permissions.md), generated from `lib/auth/permissions.ts`; the database enforces the same rules in its functions and row-level security (`20261206120000_role_hierarchy.sql`, tested by `supabase/tests/role_hierarchy.test.sql`).

|                                                        | Admin            | Moderator                                      | Staff                              |
| ------------------------------------------------------ | ---------------- | ---------------------------------------------- | ---------------------------------- |
| Courses seen                                           | All              | All                                            | Only the ones they are assigned to |
| Students                                               | Everything       | View, add, edit (not delete)                   | View, add, edit (no fees)          |
| Payments                                               | Everything       | View and record (not cancel, not change a fee) | None                               |
| Courses                                                | Everything       | Create and edit (not delete)                   | None                               |
| Certificates                                           | Issue and revoke | Issue only                                     | None                               |
| Attendance, assessments, materials                     | Everything       | Same as staff                                  | Their courses                      |
| Reports                                                | View and export  | View and export                                | Their courses                      |
| GST                                                    | View and change  | View only                                      | None                               |
| Categories, skills, trainer assignments                | Yes              | Yes                                            | No                                 |
| Users and roles                                        | Every account    | Staff and pending accounts only                | No                                 |
| Audit log, brand settings, removing a user permanently | Yes              | No                                             | No                                 |

Rules for accounts:

- Only an admin can make someone an admin or a moderator, create admin or moderator logins or invite codes, or change, disable or reset the password of an admin or moderator. Moderators do not even see admin or moderator invite codes, because an unused one would let them sign up with that role.
- Nobody can change their own role, and the last active admin cannot be demoted or disabled.
- Moderators see the notices sent to admins.

## Managing accounts

1. An admin or moderator opens **Settings → Users and roles**. (The app has no MFA; admin and moderator sessions must sign in again after 12 hours.)
2. They choose a role for another profile from the roles they may give: an admin can pick Admin, Moderator, Staff or Pending; a moderator only Staff or Pending, and only for staff and pending accounts (the controls are hidden on admin and moderator rows). The control saves optimistically and restores the previous role if the request fails.
3. `admin_change_profile_role` checks the caller's role and the rules above, prevents changing your own role, keeps at least one admin (under an advisory lock), changes the profile and writes an audit-log row in one transaction.
4. **Disable User** never deletes the account: the role drops to Pending, the account is banned in Supabase Auth and its audit history stays intact. Approving the user again re-enables it.

5. **Remove permanently** (admins only, shown only for disabled accounts) is for someone who has left and will not return (`POST /api/admin/users/remove`). It clears the profile (name becomes "Former staff member", contact details and notifications are erased), removes them from every course, writes an audit entry, renames their sign-in to an unusable address so their email can be used again, and hides them from this page. Their past activity stays in the audit log. It cannot be undone, and you cannot remove yourself. If the second step (releasing the email) fails, the account still leaves the list, because its profile is already cleared, and appears under **Removal incomplete** at the top of this page with a **Retry** button. That list comes from `GET /api/admin/users/remove`, which checks the 50 most recent removals for a sign-in email that was not released.
6. **Reset password** opens a dialog with two options (`POST /api/admin/users/reset-password`, never offered for disabled accounts, and for moderators only on staff and pending accounts):
   - **Email them a reset link**: a one-hour, single-use link sent by Supabase.
   - **Create a link instead**: shows the one-time link on screen so you can send it yourself (WhatsApp, in person) when mail fails. It points straight at this app (`/reset-password?token_hash=...`), so it needs neither SMTP nor the redirect allow-list. It expires in an hour, works once, and creating another cancels the earlier one. Because whoever holds it can set that account's password, each link is recorded in the audit log, and no link is returned if that record cannot be written.

Staff cannot open this page.

## Forgot password

1. On the sign-in page, **Forgot password?** opens `/forgot-password`. The email goes to `POST /api/auth/forgot-password`, which always answers with the same message (no account discovery) and allows 3 requests per account and 20 per IP every 15 minutes.
2. The emailed link opens `/reset-password`, which signs the browser in with the link's one-time session and asks for a new password (same rules as signup: 8+ characters, a letter and a number).
3. `POST /api/auth/reset-password` sets the password, refuses disabled accounts, and signs out **every** session of the account. The person signs in again with the new password.

A reset link that Supabase builds itself lands on the site's root address with the session in the URL fragment. `RecoveryLinkRedirect` (in the root layout) forwards any such link (`type=recovery`) to `/reset-password`, so the person always reaches the new-password form instead of just being signed in.

## Change your own password

**Settings > User settings > Change password** asks for the current password and a new one (same rules as signup). `POST /api/auth/change-password` checks the current password without touching your session, allows 5 attempts per 15 minutes, refuses a new password equal to the old one, and signs out every other session while keeping this browser signed in.

**Setup required in production (once):** in Supabase > Authentication > Email Templates > **Reset Password**, paste the contents of [`supabase/templates/recovery.html`](../../supabase/templates/recovery.html) (the same file local Supabase uses), and make sure Authentication > URL Configuration > **Site URL** is the app's public address. The email then contains the app's own `/reset-password?token_hash=...` link, so no redirect allow-list entry is needed. Also configure custom SMTP, because the built-in mailer allows only a few emails an hour. If no email arrives, check the `password_reset_email_failed` log events, or create a link from Users and roles.
