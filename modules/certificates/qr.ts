/**
 * How the verification QR printed on a certificate is drawn. Used by the admin print page and the public
 * credential page, so both print the same code.
 *
 * Dark navy modules on a transparent background: the code sits straight on the paper, with no white tile. The
 * paper around it is clear for well over the four-module quiet zone a scanner needs. The image is drawn at
 * 288 px (8 px a module) and shown at 72, so it stays sharp in the PDF, which renders at three times the design size.
 */
export const CERTIFICATE_QR_OPTIONS = {
  width: 288,
  margin: 1,
  color: { dark: '#0f1b3d', light: '#00000000' },
} as const
