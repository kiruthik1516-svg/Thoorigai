# Google account setup (Drive and Forms)

The dashboard works through one master Google account. An admin signs in once at
**Settings > Google account**; the login is stored in Supabase Vault and the dashboard uses it for course files
(Drive) and quiz results (Forms).

## One-time setup in Google Cloud

Do this signed in as the master Gmail.

1. Open <https://console.cloud.google.com> and create a project (for example "Academy dashboard").
2. **APIs & Services > Library**: enable the **Google Drive API** and the **Google Forms API**.
3. **APIs & Services > OAuth consent screen**:
   - User type **External**; app name and support email are yours.
   - Scopes to add: `.../auth/drive`, `.../auth/forms.body`, `.../auth/forms.responses.readonly`
     (plus `openid` and `email`).
   - Add the master Gmail as a **test user**.
   - Then press **Publish app** so the status is **In production**. While the status is "Testing", Google expires
     the login every 7 days. Google shows an "unverified app" warning at sign-in; for a single internal account
     choose **Advanced > Go to (app name)**. Verification is not needed for one user.
4. **APIs & Services > Credentials > Create credentials > OAuth client ID**:
   - Application type **Web application**.
   - Authorised redirect URI: `<NEXT_PUBLIC_APP_URL>/api/integrations/google/callback`
     (for local work also `http://localhost:3000/api/integrations/google/callback`).
5. Copy the client ID and secret into Vercel (Production and Preview) as `GOOGLE_OAUTH_CLIENT_ID` and
   `GOOGLE_OAUTH_CLIENT_SECRET`, then redeploy.

## Database migration

Run `supabase/migrations/20261222120000_google_connection.sql` in the Supabase SQL editor and add its version row to
`supabase_migrations.schema_migrations` (see `docs/database-migrations.md`). Supabase Vault must be enabled
(it is on hosted projects).

## Connect

1. Sign in as an admin and open **Settings > Google account**.
2. **Connect Google account**, sign in with the master Gmail and tick every access box.
3. **Test connection** shows the account and how much storage is used (15 GB is shared with Gmail and Photos).

## When it breaks

- **"Needs reconnecting"**: Google revoked the login (password change, access removed, or six months unused).
  Press **Reconnect**.
- **No long-term access** after connecting: remove the app under the Google account's *Third-party apps with
  account access*, then connect again.
- **Redirect URI mismatch** from Google: the URI in Google Cloud must match the one shown on the settings page
  exactly.
