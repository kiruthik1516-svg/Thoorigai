/** The certificate artwork is drawn at 620 x 877 px, which is A4 portrait (595.28 x 841.89 pt). */
const ARTWORK = { width: 620, height: 877 }
const A4: [number, number] = [595.28, 841.89]

/** A name safe to use as a file name on any system. */
export function certificateFileName(holderName: string) {
  const safe = holderName
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return `${safe || 'Certificate'} - certificate.pdf`
}

/**
 * Saves a certificate as a one-page A4 PDF. The page's own drawing of it is turned into an image, so the file
 * matches what is on screen, fonts and QR code included. Both libraries are loaded only when asked for.
 */
export async function downloadCertificate(certificate: HTMLElement, fileName: string) {
  const [{ toJpeg }, { PDFDocument }] = await Promise.all([import('html-to-image'), import('pdf-lib')])
  await document.fonts?.ready

  const options = {
    ...ARTWORK,
    // Three image pixels per design pixel: about 225 dpi on A4.
    pixelRatio: 3,
    quality: 0.95,
    style: { margin: '0', boxShadow: 'none', transform: 'none' },
  }
  // Safari can leave images and fonts out of the first drawing it makes, so the first one is thrown away.
  await toJpeg(certificate, options)
  const picture = await toJpeg(certificate, options)

  const pdf = await PDFDocument.create()
  pdf.setTitle(fileName.replace(/\.pdf$/, ''))
  const page = pdf.addPage(A4)
  page.drawImage(await pdf.embedJpg(picture), { x: 0, y: 0, width: A4[0], height: A4[1] })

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
