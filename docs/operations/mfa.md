# Multi-factor sign-in

Admins and moderators enter a 6-digit code from an authenticator app after their password. Staff do not have to.

## What people see

- **First sign-in:** a QR code to scan with Google Authenticator, Microsoft Authenticator or similar, then the code it shows.
- **Every sign-in after that:** just the code.
- **Before a high-risk change** (roles, admin or moderator invite codes, password-reset links, removing a user, resetting someone's code, GST, brand settings): the code again if it was last entered more than 15 minutes ago. Save the change again after entering it.

## Lost or new phone

Another admin opens **Users and roles** and chooses **Reset sign-in code** on the account. Confirm it is really that person asking, by a call or in person. They set up a new code at their next sign-in. The reset is written to the audit log.

There are no printed recovery codes (Supabase does not provide them), so **keep at least two admins set up**.

## If every admin is locked out

The Supabase project owner runs this in the SQL editor, with the admin's email:

```sql
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'admin@example.com');
```

## Emergency off switch

If the code step itself is broken:

1. In Vercel, set `MFA_REQUIRED` to `false` for Production and redeploy.
2. Accounts that already set up a code are still held to it by the database. To lift that too, run:

```sql
alter role authenticator reset pgrst.db_pre_request;
notify pgrst, 'reload config';
```

and remove the `require_mfa` policies from the tables (see `supabase/migrations/20261223120000_mfa_enforcement.sql`). Turn both back on as soon as the fault is fixed.

## How it is enforced

| Layer        | Rule                                                                                  |
| ------------ | ------------------------------------------------------------------------------------- |
| Pages        | `getCurrentProfile` sends admins and moderators without a code to `/mfa`              |
| API          | `withApi` answers `403 MFA_REQUIRED`, or `MFA_REAUTH_REQUIRED` for a high-risk change |
| Database     | An account with a code set up can read only its own profile until the code is entered |
| File storage | Same rule                                                                             |

Local development and the Playwright suite do not require it. Set `MFA_REQUIRED=true` in `.env.local` to try it.
