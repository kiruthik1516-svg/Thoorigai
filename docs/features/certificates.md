# Certificate flow

1. An admin opens a student's certificate page and issues the certificate. Printing issues it first if needed.
2. The database issues it in one transaction (`issue_certificate`): it checks the fee is fully paid (HTTP 409 otherwise), allows one active certificate per student and course, numbers it `TAI-<year>-nnnn` from a sequence, takes the student's name and course from the student record, and creates the verification record in the same step.
3. The certificate's QR code and link open its public credential page, `/verify/<code>`. It shows the student's full name, the course, the issue date, the credential ID and skills, and has an **Add to LinkedIn profile** button. See [public credential verification](public-verification.md).
4. **Revoke** (admins, with a reason) keeps the record, marks it revoked and makes its QR code stop verifying. The public page then shows "We couldn't verify this credential". A replacement can then be issued.

Bulk issue by batch is not implemented.
