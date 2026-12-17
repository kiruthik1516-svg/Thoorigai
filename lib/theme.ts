export type ThemeMode = 'light' | 'dark'

export interface AccentSwatch {
  name: string
  hex: string
}

export const DEFAULT_THEME: ThemeMode = 'light'
export const DEFAULT_ACCENT = '#1f7d52'

export const ACCENT_SWATCHES: AccentSwatch[] = [
  { name: 'Warm Amber', hex: '#d97706' },
  { name: 'Pine Green', hex: '#1f7d52' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Ocean Blue', hex: '#0284c7' },
  { name: 'Royal Indigo', hex: '#4f46e5' },
  { name: 'Violet', hex: '#7c3aed' },
  { name: 'Crimson Rose', hex: '#e11d48' },
]

export type GradientDirectionPreset = '135deg' | '45deg' | '180deg' | '90deg' | 'radial' | 'mesh'
export type GradientStyle = 'linear' | 'radial' | 'mesh'
export type GlassmorphismLevel = 'subtle' | 'balanced' | 'deep'

export interface GradientConfig {
  angle: number // 0 to 360 degrees
  directionPreset: GradientDirectionPreset
  intensity: number // 10 to 100 percentage
  style: GradientStyle
  glassPop: GlassmorphismLevel
  glassOpacity: number // 50 to 95 percentage
  glassBlur: number // 8 to 32 px
}

export const DEFAULT_GRADIENT_CONFIG: GradientConfig = {
  angle: 135,
  directionPreset: '135deg',
  intensity: 48,
  style: 'linear',
  glassPop: 'balanced',
  glassOpacity: 74,
  glassBlur: 18,
}

export interface Palette {
  g1: string
  g2: string
  g3: string
  g4: string
  g5: string
  g1b: string
  g2b: string
}

const rgbCache = new Map<string, [number, number, number]>()

export function hexToRgb(hex: string): [number, number, number] {
  const cached = rgbCache.get(hex)
  if (cached) return cached

  let clean = hex.replace(/^#/, '')
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('')
  }
  const num = parseInt(clean, 16) || 0
  const res: [number, number, number] = [(num >> 16) & 255, (num >> 8) & 255, num & 255]
  rgbCache.set(hex, res)
  return res
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      case b:
        h = (r - g) / d + 4
        break
    }
    h /= 6
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)]
}

export function hslToHex(h: number, s: number, l: number): string {
  l /= 100
  const a = (s * Math.min(l, 1 - l)) / 100
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

const paletteCache = new Map<string, Palette>()

export function generatePalette(baseHex: string): Palette {
  const lower = baseHex.toLowerCase()
  const cached = paletteCache.get(lower)
  if (cached) return cached

  // Default pine #1f7d52 overrides for exact match
  if (lower === '#1f7d52') {
    const p: Palette = {
      g1: '#1f7d52',
      g2: '#279664',
      g3: '#34ad77',
      g4: '#e8f5ee',
      g5: '#c2e5d3',
      g1b: '#155a3a',
      g2b: '#0d3b25',
    }
    paletteCache.set(lower, p)
    return p
  }

  const [r, g, b] = hexToRgb(baseHex)
  const [h, s, l] = rgbToHsl(r, g, b)

  const g1 = baseHex
  // A grey (or black) accent has no hue: adding saturation to it would tint the lighter shades red.
  const boost = (by: number) => (s === 0 ? 0 : Math.min(100, s + by))
  const g2 = hslToHex(h, boost(5), Math.min(90, l + 8))
  const g3 = hslToHex(h, boost(10), Math.min(92, l + 16))
  const g4 = hslToHex(h, Math.min(70, s), 94)
  const g5 = hslToHex(h, Math.min(70, s), 84)
  const g1b = hslToHex(h, s, Math.max(10, l - 9))
  const g2b = hslToHex(h, s, Math.max(6, l - 17))

  const res: Palette = { g1, g2, g3, g4, g5, g1b, g2b }
  paletteCache.set(lower, res)
  return res
}

export function computeCanvasGradient(accentHex: string, theme: ThemeMode, config: GradientConfig): string {
  const [r, g, b] = hexToRgb(accentHex)
  const palette = generatePalette(accentHex)
  const [r2, g2, b2] = hexToRgb(palette.g2)
  const k = Math.min(1, Math.max(0.1, config.intensity / 100))

  // OLED black: the dark page stays pure black, so the accent glow and its sliders only colour the light theme.
  if (theme === 'dark') return 'linear-gradient(#000000, #000000)'

  // Light mode
  if (config.style === 'radial' || config.directionPreset === 'radial') {
    return `radial-gradient(circle at 85% 15%, rgba(${r}, ${g}, ${b}, ${(0.48 * k).toFixed(3)}) 0%, rgba(${r}, ${g}, ${b}, ${(0.14 * k).toFixed(3)}) 48%, rgba(255, 255, 255, 0.98) 85%)`
  }
  if (config.style === 'mesh' || config.directionPreset === 'mesh') {
    return `radial-gradient(at 90% 12%, rgba(${r}, ${g}, ${b}, ${(0.5 * k).toFixed(3)}) 0px, transparent 55%), radial-gradient(at 10% 88%, rgba(${r2}, ${g2}, ${b2}, ${(0.26 * k).toFixed(3)}) 0px, transparent 50%), linear-gradient(${config.angle}deg, rgba(255, 255, 255, 0.98) 0%, rgba(${r}, ${g}, ${b}, ${(0.18 * k).toFixed(3)}) 100%)`
  }
  // linear
  return `linear-gradient(${config.angle}deg, rgba(255, 255, 255, 0.98) 0%, rgba(${r}, ${g}, ${b}, ${(0.1 * k).toFixed(3)}) 38%, rgba(${r}, ${g}, ${b}, ${(0.46 * k).toFixed(3)}) 100%)`
}

export function computeGlassmorphismTokens(theme: ThemeMode, config: GradientConfig) {
  const alpha = Math.min(0.96, Math.max(0.4, config.glassOpacity / 100))
  const blurPx = `${config.glassBlur}px`

  if (theme === 'dark') {
    const darkAlpha = Math.max(0.45, alpha - 0.1)
    const shadow =
      config.glassPop === 'deep'
        ? '0 24px 52px -12px rgba(0, 0, 0, 0.7), inset 0 1px 1px 0 rgba(255, 255, 255, 0.16)'
        : config.glassPop === 'subtle'
          ? '0 8px 24px -4px rgba(0, 0, 0, 0.4), inset 0 1px 1px 0 rgba(255, 255, 255, 0.08)'
          : '0 16px 36px -8px rgba(0, 0, 0, 0.55), inset 0 1px 1px 0 rgba(255, 255, 255, 0.12)'
    const border =
      config.glassPop === 'deep'
        ? 'rgba(255, 255, 255, 0.16)'
        : config.glassPop === 'subtle'
          ? 'rgba(255, 255, 255, 0.08)'
          : 'rgba(255, 255, 255, 0.12)'

    return {
      cardBg: `rgba(20, 20, 20, ${darkAlpha.toFixed(2)})`,
      cardBlur: blurPx,
      cardBorder: border,
      cardShadow: shadow,
      sidebarGlassBg: 'rgba(0, 0, 0, 0.88)',
      topbarGlassBg: 'rgba(0, 0, 0, 0.88)',
      canvasColor: '#000000',
    }
  }

  // Light mode — Clean match between sidebar and topbar
  const shadow =
    config.glassPop === 'deep'
      ? '0 24px 50px -10px rgba(15, 23, 42, 0.12), 0 4px 14px -2px rgba(15, 23, 42, 0.05), inset 0 1.5px 2px 0 rgba(255, 255, 255, 1)'
      : config.glassPop === 'subtle'
        ? '0 8px 24px -4px rgba(15, 23, 42, 0.05), inset 0 1px 1px 0 rgba(255, 255, 255, 0.7)'
        : '0 14px 34px -8px rgba(15, 23, 42, 0.08), 0 2px 6px -1px rgba(15, 23, 42, 0.03), inset 0 1px 1.5px 0 rgba(255, 255, 255, 0.95)'
  const border =
    config.glassPop === 'deep'
      ? 'rgba(255, 255, 255, 0.92)'
      : config.glassPop === 'subtle'
        ? 'rgba(255, 255, 255, 0.6)'
        : 'rgba(255, 255, 255, 0.76)'

  return {
    cardBg: `rgba(255, 255, 255, ${alpha.toFixed(2)})`,
    cardBlur: blurPx,
    cardBorder: border,
    cardShadow: shadow,
    sidebarGlassBg: 'rgba(255, 255, 255, 0.78)',
    topbarGlassBg: 'rgba(255, 255, 255, 0.78)',
    canvasColor: '#ffffff',
  }
}

const STORAGE_THEME_KEY = 'thoorigai_theme'
const STORAGE_ACCENT_KEY = 'thoorigai_accent'
const STORAGE_GRADIENT_KEY = 'thoorigai_gradient_config'

/** The device's light/dark setting, used until someone picks a theme in the app. */
export function systemTheme(): ThemeMode {
  try {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

export function getStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return DEFAULT_THEME
  try {
    const val = localStorage.getItem(STORAGE_THEME_KEY)
    if (val === 'dark' || val === 'light') return val
  } catch {
    // ignore
  }
  return systemTheme()
}

export function getStoredAccent(): string {
  if (typeof window === 'undefined') return DEFAULT_ACCENT
  try {
    const val = localStorage.getItem(STORAGE_ACCENT_KEY)
    if (val && /^#[0-9a-fA-F]{6}$/.test(val)) return val
  } catch {
    // ignore
  }
  return DEFAULT_ACCENT
}

export function getStoredGradientConfig(): GradientConfig {
  if (typeof window === 'undefined') return DEFAULT_GRADIENT_CONFIG
  try {
    const val = localStorage.getItem(STORAGE_GRADIENT_KEY)
    if (val) {
      const parsed = JSON.parse(val)
      return { ...DEFAULT_GRADIENT_CONFIG, ...parsed }
    }
  } catch {
    // ignore
  }
  return DEFAULT_GRADIENT_CONFIG
}

let saveStorageTimeout: ReturnType<typeof setTimeout> | null = null

export function saveStorageImmediately(theme: ThemeMode, accentHex: string, gradientCfg: GradientConfig) {
  if (saveStorageTimeout) {
    clearTimeout(saveStorageTimeout)
    saveStorageTimeout = null
  }
  try {
    localStorage.setItem(STORAGE_THEME_KEY, theme)
    localStorage.setItem(STORAGE_ACCENT_KEY, accentHex)
    localStorage.setItem(STORAGE_GRADIENT_KEY, JSON.stringify(gradientCfg))
  } catch {
    // ignore
  }
}

export function debouncedSaveStorage(theme: ThemeMode, accentHex: string, gradientCfg: GradientConfig) {
  if (saveStorageTimeout) clearTimeout(saveStorageTimeout)
  saveStorageTimeout = setTimeout(() => {
    saveStorageImmediately(theme, accentHex, gradientCfg)
  }, 200)
}

/**
 * Fast direct updater for gradient changes during slider dragging.
 * Skips recalculating palette, sets only --bg-canvas-gradient on DOM, and debounces storage.
 */
export function applyGradientOnly(accentHex: string, theme: ThemeMode, config: GradientConfig) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const canvasGradient = computeCanvasGradient(accentHex, theme, config)
  root.style.setProperty('--bg-canvas-gradient', canvasGradient)
  debouncedSaveStorage(theme, accentHex, config)
}

/**
 * Fast direct updater for glassmorphism pop/opacity/blur slider changes.
 */
export function applyGlassmorphismOnly(theme: ThemeMode, accentHex: string, config: GradientConfig) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const glass = computeGlassmorphismTokens(theme, config)
  root.style.setProperty('--card-glass-bg', glass.cardBg)
  root.style.setProperty('--card-glass-blur', glass.cardBlur)
  root.style.setProperty('--card-glass-border', glass.cardBorder)
  root.style.setProperty('--card-glass-shadow', glass.cardShadow)
  root.style.setProperty('--sidebar-glass-bg', glass.sidebarGlassBg)
  root.style.setProperty('--topbar-glass-bg', glass.topbarGlassBg)
  root.style.setProperty('--card', glass.cardBg)
  root.style.setProperty('--panel', glass.cardBg)
  root.style.setProperty('--card-border', glass.cardBorder)
  root.style.setProperty('--shadow-card', glass.cardShadow)
  debouncedSaveStorage(theme, accentHex, config)
}

/** Relative luminance (WCAG) of a colour: 0 is black, 1 is white. */
function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * The lightest an accent can be and still carry white text at 3:1, the WCAG minimum for bold and interface text. The
 * stock swatches (amber is the lightest) all pass; only colours that make white text vanish are changed.
 */
export const MAX_ACCENT_LUMINANCE = 0.3

/**
 * The accent the interface actually fills buttons and active items with. Both ends of the range need help:
 * - A very light accent (yellow, white, pale pink) cannot carry the white text printed on buttons, the active menu
 *   item and the active tabs, so it is darkened until white text reads clearly.
 * - A very dark accent (black, navy) cannot be seen on a black page, so the dark theme uses a lighter mix of it:
 *   light enough to stand out from black, still dark enough for white button text.
 * The hue stays the one that was picked.
 */
export function accentForTheme(accentHex: string, theme: ThemeMode): string {
  const base = hexToRgb(accentHex)
  const toHex = (rgb: number[]) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`

  if (luminance(base) > MAX_ACCENT_LUMINANCE) {
    let mixed: number[] = base
    for (let mix = 0.02; luminance(mixed) > MAX_ACCENT_LUMINANCE && mix <= 1; mix += 0.02) {
      mixed = base.map((v) => Math.round(v * (1 - mix)))
    }
    return toHex(mixed)
  }

  if (theme !== 'dark' || luminance(base) >= 0.1) return accentHex
  let mixed: number[] = base
  for (let mix = 0.02; luminance(mixed) < 0.14 && mix <= 1; mix += 0.02) {
    mixed = base.map((v) => Math.round(v + (255 - v) * mix))
  }
  return toHex(mixed)
}

/** True when the picked colour is not used as it is (see accentForTheme), so the picker can say so. */
export function accentIsAdjusted(accentHex: string, theme: ThemeMode): boolean {
  return accentForTheme(accentHex, theme).toLowerCase() !== accentHex.toLowerCase()
}

export function applyTheme(theme: ThemeMode, accentHex: string, config?: GradientConfig) {
  if (typeof document === 'undefined') return
  const root = document.documentElement

  const gradientCfg = config ?? getStoredGradientConfig()

  // 1. Set theme attribute only if changed to avoid full DOM style tree invalidation
  if (root.getAttribute('data-theme') !== theme) {
    root.setAttribute('data-theme', theme)
  }

  // 2. Compute palette & apply CSS variables
  const accent = accentForTheme(accentHex, theme)
  const palette = generatePalette(accent)
  // The light tints (--g4/--g5) and the dark accent text (--g1b) are made for a white page. On the dark theme
  // they are a translucent wash of the accent and its light shade, or active items glow pale on black.
  const dark = theme === 'dark'
  const [ar, ag, ab] = hexToRgb(accent)
  const tint = dark ? `rgba(${ar}, ${ag}, ${ab}, 0.16)` : palette.g4
  const tintBorder = dark ? `rgba(${ar}, ${ag}, ${ab}, 0.32)` : palette.g5
  const accentText = dark ? palette.g3 : palette.g1b
  root.style.setProperty('--g1', palette.g1)
  root.style.setProperty('--g2', palette.g2)
  root.style.setProperty('--g3', palette.g3)
  root.style.setProperty('--g4', tint)
  root.style.setProperty('--g5', tintBorder)
  root.style.setProperty('--g1b', palette.g1b)
  root.style.setProperty('--g2b', palette.g2b)

  // Map the semantic variables to the selected color palette (no extra greens or ambers).
  // --danger is left alone: errors stay red (globals.css) whatever the accent is.
  root.style.setProperty('--success', palette.g1)
  root.style.setProperty('--success-bg', tint)
  root.style.setProperty('--warning', accentText)
  root.style.setProperty('--warning-bg', tint)
  root.style.setProperty('--info', palette.g1)
  root.style.setProperty('--info-bg', tint)
  root.style.setProperty('--amber-bg', tint)
  root.style.setProperty('--highlight-bg', tint)
  root.style.setProperty('--highlight-border', tintBorder)
  root.style.setProperty('--highlight-text', accentText)
  root.style.setProperty('--highlight-icon', palette.g1)

  // 3. Compute and apply gradient & glassmorphism tokens
  const canvasGradient = computeCanvasGradient(accentHex, theme, gradientCfg)
  const glass = computeGlassmorphismTokens(theme, gradientCfg)

  root.style.setProperty('--bg-canvas-gradient', canvasGradient)
  root.style.setProperty('--bg-canvas-color', glass.canvasColor)
  root.style.setProperty('--card-glass-bg', glass.cardBg)
  root.style.setProperty('--card-glass-blur', glass.cardBlur)
  root.style.setProperty('--card-glass-border', glass.cardBorder)
  root.style.setProperty('--card-glass-shadow', glass.cardShadow)
  root.style.setProperty('--sidebar-glass-bg', glass.sidebarGlassBg)
  root.style.setProperty('--topbar-glass-bg', glass.topbarGlassBg)

  // Map to core card and panel tokens so all components get glassmorphism immediately
  root.style.setProperty('--card', glass.cardBg)
  root.style.setProperty('--panel', glass.cardBg)
  root.style.setProperty('--card-border', glass.cardBorder)
  root.style.setProperty('--shadow-card', glass.cardShadow)
  root.style.setProperty('--canvas', 'transparent')

  // Clean modern radius tokens (no ballooned/tablet round edges)
  root.style.setProperty('--radius-shell', '0px')
  root.style.setProperty('--radius-panel', '12px')
  root.style.setProperty('--radius-card', '12px')
  root.style.setProperty('--radius', '10px')
  root.style.setProperty('--radius-lg', '12px')
  root.style.setProperty('--radius-xl', '14px')

  // Immediate persistence on explicit theme apply
  saveStorageImmediately(theme, accentHex, gradientCfg)
}
