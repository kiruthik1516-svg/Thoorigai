# Invoice flows

1. Open **Invoices** to search and page through payment invoices by invoice number, student name, phone, or register ID. Use the payment-date filter for a specific day.
2. Open an invoice row to view the invoice and use **Download PDF** to download a copy.
3. GST settings supply the seller values used in the print view. Each student's later instalments keep the GST treatment (inclusive or exclusive) of their first invoice, so changing a course's GST setting does not split one student's invoices.
4. **Cancel this invoice** (admins, with a reason) keeps the invoice and its number on record, stamps it CANCELLED, stops it counting toward the student's paid amount, revenue and reports, and revokes its QR verification. It cannot be undone; record a new payment if needed.
5. The QR code on each invoice opens its public page, `/verify/<code>`. It shows the invoice number, who it was billed to, the course, the date and the amount paid including GST, so the recipient can check that a PDF has not been altered. See [public credential verification](public-verification.md).

Invoice numbers are `INV` plus eight digits (`INV00000011`), one running series for every payment. Balances imported from the old spreadsheet were renumbered into the same series; they still print as receipts (no GST), recognised by their payment type, "Opening balance (imported)". Payment dates cannot be in the future. Formal GST credit notes and receipt resend are not implemented.
