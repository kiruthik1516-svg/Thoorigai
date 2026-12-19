/**
 * The fixed parts of the brand, with no environment lookups. Client components that only need a name, logo or
 * contact address import this instead of `brand`, which validates the environment with zod and so adds zod to
 * the page's JavaScript.
 */
export const brandIdentity = {
  displayName: 'ThoorigAI Infotech',
  legalName: 'ThoorigAI Infotech LLP',
  shortName: 'ThoorigAI',
  tagline: 'Professional Learning & Training',
  /** Printed under the name on invoices and the attendance log sheet. */
  address: '127, Ettayapuram Road, Melur Tuticorin, Tamil Nadu - 628002',
  phone: '9244575008',
  logoPath: '/thoorigai-logo.webp',
  /** The full-colour logo with its own "Colour your future" line, on a transparent background: the certificate only. */
  colourLogoPath: '/thoorigai-logo-colour.webp',
  invoicePrefix: 'TAI',
  supportEmail: 'support@thoorigai.in',
} as const
