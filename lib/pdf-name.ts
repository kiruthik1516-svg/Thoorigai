/**
 * The name a browser gives a saved PDF is the page title, so a printable document sets the title to this while it
 * is open: the parts joined as "Student Name - Document", without characters a file name cannot hold.
 */
export function pdfName(...parts: string[]): string {
  const clean = (value: string) =>
    value
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  return parts.map(clean).filter(Boolean).join(' - ')
}
