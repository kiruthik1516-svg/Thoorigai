// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  DEFAULT_THEME,
  DEFAULT_ACCENT,
  DEFAULT_GRADIENT_CONFIG,
  ACCENT_SWATCHES,
  generatePalette,
  getStoredTheme,
  getStoredAccent,
  applyTheme,
  computeGlassmorphismTokens,
  applyGradientOnly,
  applyGlassmorphismOnly,
  accentForTheme,
  accentIsAdjusted,
  computeCanvasGradient,
} from './theme'

const hexToRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

describe('Theme utilities', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.style.cssText = ''
  })

  it('exports valid constants and accent swatches', () => {
    expect(DEFAULT_THEME).toBe('light')
    expect(DEFAULT_ACCENT).toBe('#1f7d52')
    expect(ACCENT_SWATCHES.length).toBeGreaterThan(0)
    expect(ACCENT_SWATCHES.some((s) => s.hex === DEFAULT_ACCENT)).toBe(true)
  })

  it('generates exact default palette for pine green #1f7d52', () => {
    const palette = generatePalette('#1f7d52')
    expect(palette.g1).toBe('#1f7d52')
    expect(palette.g2).toBe('#279664')
    expect(palette.g3).toBe('#34ad77')
    expect(palette.g4).toBe('#e8f5ee')
    expect(palette.g5).toBe('#c2e5d3')
    expect(palette.g1b).toBe('#155a3a')
    expect(palette.g2b).toBe('#0d3b25')
  })

  it('generates harmonic palette for custom 6-digit and 3-digit hex codes', () => {
    const p1 = generatePalette('#4f46e5')
    expect(p1.g1).toBe('#4f46e5')
    expect(p1.g2).toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(p1.g3).toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(p1.g4).toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(p1.g5).toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(p1.g1b).toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(p1.g2b).toMatch(/^#[0-9a-fA-F]{6}$/)

    const p2 = generatePalette('#f00')
    expect(p2.g1).toBe('#f00')
    expect(p2.g2).toMatch(/^#[0-9a-fA-F]{6}$/)
  })

  it('keeps every shade of a grey accent grey', () => {
    const palette = generatePalette('#6b6b6b')
    for (const hex of Object.values(palette)) expect(hex).toMatch(/^#([0-9a-f]{2})\1\1$/i)
  })

  it('reads stored theme with fallbacks', () => {
    expect(getStoredTheme()).toBe('light')

    localStorage.setItem('thoorigai_theme', 'dark')
    expect(getStoredTheme()).toBe('dark')

    localStorage.setItem('thoorigai_theme', 'invalid-theme')
    expect(getStoredTheme()).toBe('light')

    // test localStorage error handling
    vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => {
      throw new Error('Access denied')
    })
    expect(getStoredTheme()).toBe('light')
  })

  it('follows the device setting until a theme is chosen', () => {
    const matchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({ matches: query === '(prefers-color-scheme: dark)' })) as never
    try {
      expect(getStoredTheme()).toBe('dark')
      localStorage.setItem('thoorigai_theme', 'light')
      expect(getStoredTheme()).toBe('light')
    } finally {
      window.matchMedia = matchMedia
    }
  })

  it('reads stored accent with validation', () => {
    expect(getStoredAccent()).toBe('#1f7d52')

    localStorage.setItem('thoorigai_accent', '#059669')
    expect(getStoredAccent()).toBe('#059669')

    localStorage.setItem('thoorigai_accent', 'not-a-color')
    expect(getStoredAccent()).toBe('#1f7d52')

    vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => {
      throw new Error('Access denied')
    })
    expect(getStoredAccent()).toBe('#1f7d52')
  })

  it('applies theme and CSS variables to documentElement', () => {
    applyTheme('dark', '#4f46e5')

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(document.documentElement.style.getPropertyValue('--g1')).toBe('#4f46e5')
    expect(document.documentElement.style.getPropertyValue('--g2')).toBeTruthy()
    expect(document.documentElement.style.getPropertyValue('--g3')).toBeTruthy()
    expect(document.documentElement.style.getPropertyValue('--g4')).toBeTruthy()
    expect(document.documentElement.style.getPropertyValue('--g5')).toBeTruthy()
    expect(document.documentElement.style.getPropertyValue('--g1b')).toBeTruthy()
    expect(document.documentElement.style.getPropertyValue('--g2b')).toBeTruthy()

    expect(localStorage.getItem('thoorigai_theme')).toBe('dark')
    expect(localStorage.getItem('thoorigai_accent')).toBe('#4f46e5')
  })

  it('computes glassmorphism tokens for dark and light modes', () => {
    const darkGlass = computeGlassmorphismTokens('dark', DEFAULT_GRADIENT_CONFIG)
    expect(darkGlass.cardBg).toContain('rgba')
    expect(darkGlass.cardBlur).toBe(`${DEFAULT_GRADIENT_CONFIG.glassBlur}px`)
    expect(darkGlass.canvasColor).toBe('#000000')

    const lightGlass = computeGlassmorphismTokens('light', DEFAULT_GRADIENT_CONFIG)
    expect(lightGlass.cardBg).toContain('rgba')
    expect(lightGlass.cardBlur).toBe(`${DEFAULT_GRADIENT_CONFIG.glassBlur}px`)
    expect(lightGlass.canvasColor).toBe('#ffffff')
  })

  it('keeps the dark page pure black whatever the accent', () => {
    expect(computeCanvasGradient('#4f46e5', 'dark', DEFAULT_GRADIENT_CONFIG)).toBe('linear-gradient(#000000, #000000)')
  })

  it('lightens an accent that would disappear on black, and only then', () => {
    expect(accentForTheme('#000000', 'light')).toBe('#000000')
    expect(accentForTheme('#1f7d52', 'dark')).toBe('#1f7d52')
    expect(accentForTheme('#000000', 'dark')).toBe('#6b6b6b')

    applyTheme('dark', '#000000')
    expect(document.documentElement.style.getPropertyValue('--g1')).toBe('#6b6b6b')
    // The chosen colour is what gets remembered.
    expect(localStorage.getItem('thoorigai_accent')).toBe('#000000')
  })

  it('darkens an accent too light for the white text on buttons, and leaves every stock swatch alone', () => {
    const contrastWithWhite = (hex: string) => {
      const [r, g, b] = hexToRgb(hex).map((v) =>
        v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
      )
      return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)
    }
    for (const swatch of ACCENT_SWATCHES) {
      expect(accentForTheme(swatch.hex, 'light')).toBe(swatch.hex)
      expect(accentIsAdjusted(swatch.hex, 'light')).toBe(false)
    }
    for (const pale of ['#ffffff', '#fde047', '#f9a8d4', '#e5e7eb']) {
      const used = accentForTheme(pale, 'light')
      expect(used).not.toBe(pale)
      expect(contrastWithWhite(used)).toBeGreaterThanOrEqual(3)
      expect(accentIsAdjusted(pale, 'light')).toBe(true)
      // Dark theme too: white text on a pale button is just as unreadable there.
      expect(contrastWithWhite(accentForTheme(pale, 'dark'))).toBeGreaterThanOrEqual(3)
    }

    applyTheme('light', '#ffffff')
    expect(contrastWithWhite(document.documentElement.style.getPropertyValue('--g1'))).toBeGreaterThanOrEqual(3)
    // What the person picked is what gets remembered.
    expect(localStorage.getItem('thoorigai_accent')).toBe('#ffffff')
  })

  it('applies gradient and glassmorphism directly to DOM', () => {
    applyGradientOnly('#1f7d52', 'light', DEFAULT_GRADIENT_CONFIG)
    expect(document.documentElement.style.getPropertyValue('--bg-canvas-gradient')).toBeTruthy()

    applyGlassmorphismOnly('light', '#1f7d52', DEFAULT_GRADIENT_CONFIG)
    expect(document.documentElement.style.getPropertyValue('--card-glass-bg')).toBeTruthy()
  })
})
