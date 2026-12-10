# Public credential verification

Every certificate and invoice gets a random verification code when it is issued. Its QR code and link open a public page at `/verify/<code>`. Anyone can open the page without signing in. Students put the certificate link on resumes and LinkedIn, so the page works like other platforms' credential pages: it shows the student's full name and the course, and lets the holder add the certificate to their LinkedIn profile.

## Pages

| Route            | What it shows                                                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/verify`        | A QR scanner for the code printed on a certificate or invoice, with "Type the code instead" for a code or pasted link. `/verify?code=<code>` redirects to `/verify/<code>`. |
| `/verify/<code>` | The credential page for a valid code. An invalid code shows "We couldn't verify this credential" with the form to try another code.                                         |

### Scanning a QR code

`/verify` opens with a scanner (`app/verify/QrScanner.tsx`):

- **Camera:** starts only when the visitor taps **Scan QR code**, using the back camera on phones. It stops as soon as a code is found, on **Stop camera**, or when the visitor leaves the page.
- **Decoding:** happens on the device; the image is never uploaded. It uses the browser's built-in reader where there is one (Chrome on Android, Edge). Elsewhere, such as Safari, it loads jsQR, but only once the camera is started.
- **What counts:** a QR code is accepted only if it holds a verify link (`codeFromScan` in `lib/verification/code.ts`). Only the code is used, always against this site, so a link to another host cannot send the visitor elsewhere. Any other QR code, such as a payment QR, gets "That QR code is not a credential link" and scanning continues.
- **When the camera is unavailable** (blocked, missing, or in use by another app), the page says so and points to **Type the code instead**. That folded form also serves desktops and screen readers, and works without JavaScript. It opens by itself after a typed code is rejected.
- **Permissions:** the proxy sends `Permissions-Policy: camera=(self)` on `/verify` only. Every other page keeps `camera=()`.

### Valid certificate

- **Verified certificate** banner naming the issuer (the brand display name from Settings → Brand). On phones it comes first; on wide screens it heads the right-hand column.
- **The certificate itself**, exactly as printed: name, course, dates, skills, credential ID, director and trainer, seal, and a QR code back to this page. It uses the same component as the admin print page (`modules/certificates/components/CertificateArtwork.tsx`), scaled to the screen.
- Details: issued to, issued by, issue date, course period (when start and end dates are recorded), credential ID (`TAI-<year>-nnnn`) and the skills recorded on the certificate.
- Actions:
  - **Add to LinkedIn profile:** opens LinkedIn's "Add licence or certification" form, prefilled with the course name, issuer, issue month and year, credential ID and this page's URL.
  - **Share:** shares the page on LinkedIn.
  - **Copy link**.
  - **Print:** prints only the certificate, on one A4 page. Choose "Save as PDF" in the print dialog for a PDF copy.
- **About the issuer:** logo, legal name and contact email.

### Valid invoice

- **Verified invoice** banner naming the issuer, followed by the invoice number as the heading.
- Details: billed to, course, invoice date, issued by, and amount paid including GST.
- Copy link and Print actions, and the About the issuer card. There are no LinkedIn buttons: an invoice shows what someone paid, and is not something to post.

A verifier can compare the amount with the PDF they were given, so an edited invoice amount does not pass as genuine.

### Not verified

Unknown, malformed, revoked (certificates) and cancelled (invoices) codes all show the same "We couldn't verify this credential" page. The page never says that a code once existed or why it stopped verifying.

### Temporarily unavailable

If the database cannot be reached, the page says verification is temporarily unavailable instead of "not verified". A holder is never told their genuine credential is invalid because of an outage. The error goes to Sentry and the structured logs.

### Other states

- **Loading:** there is no loading skeleton. Visitors arrive by a full page load (a QR scan or a shared link), and with a skeleton the credential would arrive as a streamed swap after the first paint, which delayed the main content by about 2.5 s on a throttled phone in Lighthouse. Lookups are cached, so the page is rendered in one pass instead.
- **Unexpected error:** `app/verify/error.tsx` says something went wrong, that this says nothing about the credential, and offers Try again. It reports to Sentry and shows a reference to quote.
- **Too many requests:** over the rate limit, the proxy returns a short branded page with status 429 and a `Retry-After` header (`lib/verification/rate-limited-page.ts`).

## Link previews

Each credential page sets its title, description and canonical URL from the credential, and has a 1200×630 share image (`app/verify/[code]/opengraph-image.tsx`), so the link shows a proper preview on LinkedIn, WhatsApp and similar sites. Absolute URLs use `NEXT_PUBLIC_VERIFY_BASE_URL` (via the brand settings). In local development Next.js points the image at `localhost`; production uses the configured domain.

Pages are `noindex, nofollow`: they are reached through the holder's link or QR code, not through search engines. `app/robots.txt` still allows them (only `/api/` is disallowed): link-preview bots such as LinkedIn's obey robots.txt, and a crawler has to fetch a page to see its `noindex`.

## Page weight

These pages are opened from a QR code or a shared link, often on a phone, so they download as little as possible:

- **JavaScript:** only the framework and the page's own components, about 190 KB compressed. The theme settings, React Query and the loading bar live in `components/AppProviders.tsx`, used by the `(auth)` and `(dashboard)` layouts, not the root layout. Sentry loads only if an error happens (`lib/observability/client-sentry.ts`).
- **No zod:** client components here import `lib/brand-identity.ts`, not `lib/brand.ts`, whose environment check uses zod.
- **CSS:** `app/globals.css` holds only what these pages use: Tailwind, the design tokens, the element reset, the print and `@page` rules and the certificate design. The dashboard and sign-in styles are in `app/app.css`, which `components/AppProviders.tsx` imports, so these pages never download it. That makes the stylesheet that blocks the first paint about 25 KB compressed instead of 37 KB. A rule a credential page needs must go in `globals.css`.
- **Fonts:** only Plus Jakarta Sans is preloaded. Characters it lacks fall back to the system font, so Inter is never fetched. The certificate's fonts load only on certificate pages.

Checked with Lighthouse (mobile, simulated throttling) on a local production build: the certificate page went from 76 to 82 and the invoice page from 86 to 87. Most of what is left is React and the Next.js runtime.

## How the lookup works

- **Lookup path:**
  - The page (`lib/verification/lookup.ts`) and the JSON API (`GET /api/verify/<code>`) both call the `public_verify_document` database function with the publishable key. There is no service-role fallback.
  - The page caches each answer for up to 5 minutes (`unstable_cache`, tag `public-credentials`), so a visit and its share image do not each hit the database. The JSON API is never cached.
  - Errors are never cached: an outage shows "temporarily unavailable", not an old answer from before.
  - The function only does an exact match on the verification code: there is no lookup by name, invoice number or certificate number.
  - Codes must match `^[A-Za-z0-9_-]{6,128}$` (`lib/verification/code.ts`). Anything else is rejected before the database is called.
- **Returned fields:** the function returns one row. For a valid code that row has:
  - status, document type, full student name, course name, issue date and invoice number;
  - credential ID, course start and end dates, skills, amount paid in paise and issuer name;
  - the certificate's director and trainer names (null for invoices).

  Every other case returns the same row with status `Invalid` and every other field null.

- **Migrations:** `20261204120000_public_verify_full_credential.sql` added the full name and the new fields (before it, only the first letter of the name was shown). `20261205120000_public_verify_signatories.sql` added the director and trainer names. When the function's columns change, also change the cache key in `lookup.ts`, so old cached rows are not reused.
- **Rate limits** (per IP, in `proxy.ts`):
  - 10 requests a minute for `/api/verify/`;
  - 20 a minute for `/verify/` pages, because one visit also loads the share image.

  Over the limit, pages get the branded 429 page and the API a JSON 429; both log `verification_rate_limited`.

## Privacy

A certificate link is a bearer link: whoever has it sees the holder's name, course, issue date, certificate ID, skills and signatories. The certificate page says so and tells the holder to contact the academy office to correct or withdraw it (wording approved by the owner on 2026-12-10). Collecting consent at enrolment is a process step outside the app.

## Revoking and cancelling

- **Revoking a certificate** (admins, with a reason) or **cancelling an invoice** makes its page show "We couldn't verify this credential" straight away. Those routes clear the page cache (`lib/verification/invalidate.ts`, with `expire: 0`, so no visitor is shown the old answer).
- **Other changes that clear the cache:** editing a student (invoice pages show the student's current name and course) and saving brand settings (the issuer name).
- **Changes made outside the app**, such as an edit in the SQL editor, show within 5 minutes.
- **Copies already shared:** LinkedIn and other sites may keep a cached preview image for a while.

## Tests

- **Unit tests:**
  - `lib/verification/verification.test.ts` covers code parsing and pasted links, the row-to-credential mapping, dates, rupee formatting and the LinkedIn URLs.
  - `lib/verification/lookup.test.ts` covers the valid, invalid and unavailable results, the cache settings, and that clearing the cache expires it at once.
  - `lib/verification/rate-limited-page.test.ts` covers the 429 page.
- **Database tests:** `supabase/tests/public_verify_credential.test.sql` checks the returned fields and that revoked, cancelled and unknown codes return identical rows.
- **End-to-end:** the Playwright API spec (`tests/api.spec.ts`) issues a certificate and checks that its public page shows the course, "Verified certificate", the full name and the LinkedIn button.
- **Credential pages, end to end:** `tests/credential-pages.spec.ts` issues a certificate and an invoice, then checks each page as an anonymous visitor: the certificate with both signatories and its QR, the details and share links, the phone layout at 360 px, printing (the certificate alone on one A4 page), the share image, and an axe WCAG 2.2 AA scan. It then revokes the certificate and cancels the invoice and checks both stop verifying straight away, which also proves the cache is cleared. Unknown and malformed codes, the scanner page (camera allowed on `/verify` only) and the typed form (a pasted link, a bad entry) are covered too; the scanner's camera handling is unit-tested in `tests/components/QrScanner.test.tsx`. The unavailable state needs the database down, so it stays in the unit tests.
- **Uptime:** the `Uptime` workflow (`.github/workflows/uptime.yml`) checks production every 15 minutes with a code that matches no document. See [alerts](../operations/alerts.md).

Related: [certificates](certificates.md), [invoices](invoices.md), [security](../security.md).
