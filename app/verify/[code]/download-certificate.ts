/** A4 portrait for a certificate, and half of it (A5 landscape) for the wide invoice. */
const A4: [number, number] = [595.28, 841.89]
const A5_LANDSCAPE: [number, number] = [595.28, 420.94]

/** A name safe to use as a file name on any system. */
export function pdfFileName(holderName: string, kind: string) {
  const safe = holderName
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return `${safe || 'Verified'} - ${kind}.pdf`
}

/**
 * Saves a certificate or invoice as a one-page PDF. The page's own drawing of it is turned into an image,
 * so the file matches what is on screen, fonts and QR code included. Both libraries are loaded only when asked for.
 */
export async function downloadDocument(sheetElement: HTMLElement, fileName: string) {
  const [{ toJpeg }, { PDFDocument }] = await Promise.all([import('html-to-image'), import('pdf-lib')])
  await document.fonts?.ready

  // The size it is drawn at, whatever scale the page shows it at.
  const { offsetWidth: width, offsetHeight: height } = sheetElement
  const sheet = width > height ? A5_LANDSCAPE : A4

  const options = {
    width,
    height,
    // Three image pixels per design pixel: about 225 dpi or better.
    pixelRatio: 3,
    quality: 0.95,
    style: { margin: '0', boxShadow: 'none', transform: 'none' },
  }
  // Safari can leave images and fonts out of the first drawing it makes, so the first one is thrown away.
  await toJpeg(sheetElement, options)
  const picture = await toJpeg(sheetElement, options)

  const pdf = await PDFDocument.create()
  pdf.setTitle(fileName.replace(/\.pdf$/, ''))
  const page = pdf.addPage(sheet)
  page.drawImage(await pdf.embedJpg(picture), { x: 0, y: 0, width: sheet[0], height: sheet[1] })

  const url = URL.createObjectURL(new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  // Some browsers start reading the file only after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
