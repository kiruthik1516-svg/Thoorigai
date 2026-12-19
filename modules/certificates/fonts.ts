import localFont from 'next/font/local'

// The certificate design (.ttk-certificate in globals.css) sets its headings in var(--font-playfair), the lead line
// in var(--font-greatvibes), labels and names in var(--font-poppins) and running text in var(--font-garamond).
// :root defines those as var(--font-<name>-local, …), so these classes go on <html> (the root layout), where :root
// resolves them. A wrapper lower down is not enough: :root has already resolved the variables by then, to font
// names no @font-face declares. Not preloaded: only pages that show a certificate download the files.
const playfairDisplay = localFont({
  src: '../../public/fonts/playfair-display-latin-variable.woff2',
  variable: '--font-playfair-local',
  display: 'swap',
  weight: '400 900',
  preload: false,
})

const greatVibes = localFont({
  src: '../../public/fonts/great-vibes-latin-400.woff2',
  variable: '--font-greatvibes-local',
  display: 'swap',
  weight: '400',
  preload: false,
})

const poppins = localFont({
  src: [
    { path: '../../public/fonts/poppins-400-latin.woff2', weight: '400', style: 'normal' },
    { path: '../../public/fonts/poppins-500-latin.woff2', weight: '500', style: 'normal' },
    { path: '../../public/fonts/poppins-600-latin.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-poppins-local',
  display: 'swap',
  preload: false,
})

const ebGaramond = localFont({
  src: '../../public/fonts/eb-garamond-latin.woff2',
  variable: '--font-garamond-local',
  display: 'swap',
  weight: '400 700',
  preload: false,
})

/** For the root layout's <html> element. */
export const certificateFonts = `${playfairDisplay.variable} ${greatVibes.variable} ${poppins.variable} ${ebGaramond.variable}`
