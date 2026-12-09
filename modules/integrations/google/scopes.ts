/**
 * What the dashboard asks the master Google account to allow. One consent screen covers every phase, so the
 * account never has to be reconnected later for new features.
 *   drive                    create, read, rename, move and trash the course folders and files
 *   forms.body               create a quiz Form from a template and read its questions
 *   forms.responses.readonly read quiz responses and scores into assessment results
 *   openid, email            know which Google account was connected
 */
export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
] as const

/** The scopes that grant access to Drive and Forms (the sign-in ones are proved by reading the account email). */
export const REQUIRED_API_SCOPES = GOOGLE_SCOPES.filter(
  (scope) => scope.startsWith('https://www.googleapis.com/auth/drive') || scope.includes('/forms.'),
)

/** Google lets people untick boxes on the consent screen; a connection missing any API scope is refused. */
export function missingScopes(granted: string): string[] {
  const have = new Set(granted.split(/\s+/).filter(Boolean))
  return REQUIRED_API_SCOPES.filter((scope) => !have.has(scope))
}
