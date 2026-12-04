# Public credential verification

Every certificate and invoice gets a random verification code when it is issued. Its QR code and link open a public page at `/verify/<code>`. Anyone can open the page without signing in. Students put the certificate link on resumes and LinkedIn, so the page works like other platforms' credential pages: it shows the student's full name and the course, and lets the holder add the certificate to their LinkedIn profile.

## Pages

| Route            | What it shows                                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/verify`        | A form for checking a credential. It accepts a code or a pasted verify link. `/verify?code=<code>` redirects to `/verify/<code>`.   |
| `/verify/<code>` | The credential page for a valid code. An invalid code shows "We couldn't verify this credential" with the form to try another code. |

### Valid certificate

- **Verified certificate** banner naming the issuer (the brand display name from Settings → Brand).
- A certificate card with the course name and the student's full name.
- Details: issued to, issued by, issue date, course period (when start and end dates are recorded) and credential ID (`TAI-<year>-nnnn`).
- The skills recorded on the certificate.
- Actions:
  - **Add to LinkedIn profile:** opens LinkedIn's "Add licence or certification" form, prefilled with the course name, issuer, issue month and year, credential ID and this page's URL.
  - **Share:** shares the page on LinkedIn.
  - **Copy link**.
  - **Print**: the actions are hidden on the printed page.

### Valid invoice

- **Verified invoice** banner naming the issuer, followed by the invoice number as the heading.
- Details: billed to, course, invoice date, issued by, and amount paid including GST.
- Share, Copy link and Print actions. Invoices have no LinkedIn profile button.

A verifier can compare the amount with the PDF they were given, so an edited invoice amount does not pass as genuine.

### Not verified

Unknown, malformed, revoked (certificates) and cancelled (invoices) codes all show the same "We couldn't verify this credential" page. The page never says that a code once existed or why it stopped verifying.

### Temporarily unavailable

If the database cannot be reached, the page says verification is temporarily unavailable instead of "not verified". A holder is never told their genuine credential is invalid because of an outage. The error goes to Sentry and the structured logs.

## Link previews

Each credential page sets its title, description and canonical URL from the credential, and has a 1200×630 share image (`app/verify/[code]/opengraph-image.tsx`), so the link shows a proper preview on LinkedIn, WhatsApp and similar sites. Absolute URLs use `NEXT_PUBLIC_VERIFY_BASE_URL` (via the brand settings). In local development Next.js points the image at `localhost`; production uses the configured domain.

Pages are `noindex, nofollow`: they are reached through the holder's link or QR code, not through search engines.

## How the lookup works

- **Lookup path:**
  - The page (`lib/verification/lookup.ts`) and the JSON API (`GET /api/verify/<code>`) both call the `public_verify_document` database function with the publishable key. There is no service-role fallback.
  - The function only does an exact match on the verification code: there is no lookup by name, invoice number or certificate number.
  - Codes must match `^[A-Za-z0-9_-]{6,128}$` (`lib/verification/code.ts`). Anything else is rejected before the database is called.
- **Returned fields:** the function returns one row. For a valid code that row has:
  - status, document type, full student name, course name, issue date and invoice number;
  - credential ID, course start and end dates, skills, amount paid in paise and issuer name.

  Every other case returns the same row with status `Invalid` and every other field null.

- **Migration:** `20261204120000_public_verify_full_credential.sql` added the full name and the new fields. Before it, only the first letter of the name was shown.
- **Rate limits** (per IP, in `proxy.ts`):
  - 10 requests a minute for `/api/verify/`;
  - 20 a minute for `/verify/` pages, because one visit also loads the share image.

  Over the limit, the page returns a plain-text 429 and logs `verification_rate_limited`.

## Revoking and cancelling

- **Revoking a certificate** (admins, with a reason) or **cancelling an invoice** makes its page show "We couldn't verify this credential" straight away. The page is rendered on every request, so nothing needs clearing.
- **Copies already shared:**
  - LinkedIn and other sites may keep a cached preview image for a while.
  - The page itself always shows the live status.

## Tests

- **Unit tests:**
  - `lib/verification/verification.test.ts` covers code parsing and pasted links, the row-to-credential mapping, dates, rupee formatting and the LinkedIn URLs.
  - `lib/verification/lookup.test.ts` covers the valid, invalid and unavailable results.
- **Database tests:** `supabase/tests/public_verify_credential.test.sql` checks the returned fields and that revoked, cancelled and unknown codes return identical rows.
- **End-to-end:** the Playwright API spec (`tests/api.spec.ts`) issues a certificate and checks that its public page shows the course, "Verified certificate", the full name and the LinkedIn button.

Related: [certificates](certificates.md), [invoices](invoices.md), [security](../security.md).
