# Settings flows

- **GST:** `/settings/gst` displays configured invoice GST details to admins and moderators. Only admins can save changes.
- **Users and roles:** `/settings/users` is for admins and moderators (moderators manage staff and pending accounts only). Role changes are audited; see [users-and-roles.md](users-and-roles.md).
- **Trainer assignments:** `/settings/trainers` is for admins and moderators and assigns staff to courses. Assignments restrict what staff can see; see [trainer-assignments.md](trainer-assignments.md).
- **Brand information:** `/settings/brand` shows the display, legal, contact, web and invoice-prefix settings. Admin-only; admins edit them with `POST /api/brand`.
- **Course categories and skills:** `/settings/course-categories` and `/settings/skills` are for admins and moderators.
- **Signatures:** everyone saves their own signature in User settings (`/settings/user#signature`). `/settings/signatures` is admin-only and lists everyone who signs, one row for each person: an admin approves a team member's signature and chooses the documents it may appear on (invoice, certificate, attendance log sheet), and adds, replaces or removes the signature kept by name for people who do not sign in or whose older signature was loaded for them. A signature kept by name sits in the same row as the team member with the same name; if two accounts share a name, it stays in a row of its own. Moderators and staff are turned away to the no-access page.
