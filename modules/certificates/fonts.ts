import localFont from 'next/font/local'

// The certificate design (.ttk-certificate in globals.css) sets its headings in var(--font-playfair) and the
// holder's name in var(--font-greatvibes). :root defines those as var(--font-playfair-local, …) and
// var(--font-greatvibes-local, …), so these classes go on <html> (the root layout), where :root resolves them.
// A wrapper lower down is not enough: :root has already resolved the variables by then, to font names no
// @font-face declares. Not preloaded: only pages that show a certificate download the files.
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

/** For the root layout's <html> element. */
export const certificateFonts = `${playfairDisplay.variable} ${greatVibes.variable}`
