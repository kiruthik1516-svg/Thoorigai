/**
 * Verification codes come from `generateVerificationCode` (URL-safe base64 alphabet). `_` and `-` are legal
 * characters, so safety comes from exact equality in `public_verify_document`, not from this filter. The
 * filter only rejects input that can never be a code before it costs a database round trip.
 */
export const VERIFICATION_CODE_PATTERN = /^[A-Za-z0-9_-]{6,128}$/

/** A path segment or typed code as a valid code, or null. Tolerates double encoding, quotes and spaces. */
export function parseVerificationCode(raw: string): string | null {
  let code = raw
  try {
    code = decodeURIComponent(raw)
  } catch {
    // A malformed escape sequence (for example a bare `%`) is just not a code.
  }
  code = code.trim().replace(/^['"]|['"]$/g, '')
  return VERIFICATION_CODE_PATTERN.test(code) ? code : null
}

/**
 * What someone typed or pasted into the "verify a credential" box: a bare code, or a whole verify link
 * (with or without https://, query string or trailing slash).
 */
export function codeFromInput(input: string): string | null {
  const text = input.trim()
  const fromLink = /\/verify\/([^/?#\s]+)/.exec(text)
  return parseVerificationCode(fromLink?.[1] ?? text)
}

/**
 * The code in a scanned QR code, or null. Stricter than typed input: our certificates and invoices encode a whole
 * verify link, so a QR code that is not one (a payment QR, a website) is rejected rather than treated as a code.
 * The host is not checked: only the code is used, always against this site.
 */
export function codeFromScan(text: string): string | null {
  const fromLink = /\/verify\/([^/?#\s]+)/.exec(text.trim())
  return fromLink ? parseVerificationCode(fromLink[1]) : null
}
