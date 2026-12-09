/** Google refused the saved login (revoked, expired or password changed): an admin must connect again. */
export class GoogleReconnectError extends Error {
  constructor(message = 'Google no longer accepts the saved login. Connect the account again.') {
    super(message)
    this.name = 'GoogleReconnectError'
  }
}

/** Anything else that went wrong talking to Google. */
export class GoogleApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'GoogleApiError'
  }
}

/** The Google OAuth settings are not in the environment yet. */
export class GoogleNotConfiguredError extends Error {
  constructor() {
    super('Google sign-in is not set up: GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET are missing.')
    this.name = 'GoogleNotConfiguredError'
  }
}
