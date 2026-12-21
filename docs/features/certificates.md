# Certificate flow

1. An admin opens a student's certificate page and issues the certificate. Printing issues it first if needed.
2. The database issues it in one transaction (`issue_certificate`): it checks the fee is fully paid (HTTP 409 otherwise), allows one active certificate per student and course, numbers it `TAI-<year>-nnnn` from a sequence, takes the student's name and course from the student record, and creates the verification record in the same step.
3. The certificate's QR code and link open its public credential page, `/verify/<code>`. It shows the student's full name, the course, the issue date, the credential ID and skills, and has an **Add to LinkedIn profile** button. See [public credential verification](public-verification.md).
4. **Revoke** (admins, with a reason) keeps the record, marks it revoked and makes its QR code stop verifying. The public page then shows "We couldn't verify this credential". A replacement can then be issued.

Bulk issue by batch is not implemented.

## How the certificate looks

The certificate is drawn live from one component, `CertificateArtwork`, so a design change reaches every certificate at once, including ones issued earlier. Nothing about the design is stored in the database. The same component is used by the admin print page, the public `/verify/<code>` page and the PDF download. It is a 620 x 877 px design (A4 portrait); printing scales it by 1.28 to fill the page.

- **Colour:** coloured shards run off all four corners and down both sides (`CertificateBackdrop.tsx`). They use one hue wheel taken from the logo's rainbow, mirrored left and right. Navy is for text and gold for lines; the seal is gold foil on navy.
- **Type:** Playfair Display for the title and the name, EB Garamond for the running text, Great Vibes for "This is to certify that", Poppins for labels and names. All four are local files in `public/fonts` (licences in `public/fonts/licenses`), loaded by `modules/certificates/fonts.ts` only on pages that show a certificate.
- **Logo:** `public/thoorigai-logo-colour.webp`, the full-colour logo with its own "Colour your future" line on a transparent background. It is used on the certificate only; the rest of the app keeps `/thoorigai-logo.webp`.
- **Seal:** the company stamp's wording and layout on a gold foil seal (`CertificateFoilSeal.tsx`): a serrated gold edge, a navy enamel disc, the company name over the top and the town and PIN under the bottom in gold, a star at each side and the address in the middle. It is pressed on straight, 128 px wide, with a soft shadow. The wording is `SEAL_TEXT` in `CertificateSeal.tsx`, which is the company's purple stamp drawn as vector; that stamp is no longer on the certificate and is still used on the attendance log sheet. The company name comes from the brand. The town, PIN and address lines are copied from the physical stamp, so edit `SEAL_TEXT` if the stamp changes.
- **Bottom row:** certificate number on the left, date of issue on the right, the verification QR in the middle. The QR is drawn straight on the paper: dark navy on a transparent background, 288 px shown at 72 (`modules/certificates/qr.ts`, used by both places that make it). Do not give it a white background again; it blends in on purpose.
- **Signatures:** the signatories' images sit on the plain paper. They are transparent PNGs, so there is no box behind them.
- **Long content:** `certificateDensity` estimates how many lines the name, course and skills need and sets `data-density` to 0 (roomy) to 3 (tight). Level 1 trims only the sentence, box and skills; levels 2 and 3 also shrink the title, logo and name. The levels are CSS in `app/globals.css`, under `.ttk-certificate[data-density=...]`.

Two things to keep in mind when changing it:

- **The PDF is made by html-to-image**, which copies an element's computed styles but not CSS rules onto SVG children. Give SVG shapes and text their colour, width and size as attributes, as `CertificateFoilSeal.tsx` does; a class-styled seal came out as a black disc. Only the typeface comes from CSS, because next/font gives the font a generated name.
- **Two certificates are on the page at once** (the preview and the print copy), so every SVG `id` comes from `useId`. Duplicate ids make a hidden copy's gradients or text paths fail to draw.

The tests are `tests/components/CertificateArtwork.test.tsx` and `tests/certificate-qr.test.ts`, plus the end-to-end checks in `tests/credential-pages.spec.ts`.
