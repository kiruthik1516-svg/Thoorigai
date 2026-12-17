// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DEFAULT_GRADIENT_CONFIG } from '@/lib/theme'

const state = vi.hoisted(() => ({ accent: '#1f7d52', theme: 'light' as 'light' | 'dark' }))

vi.mock('@/lib/ThemeContext', () => ({
  useTheme: () => ({
    theme: state.theme,
    accent: state.accent,
    gradientConfig: DEFAULT_GRADIENT_CONFIG,
    setTheme: vi.fn(),
    setAccent: vi.fn(),
    setGradientConfig: vi.fn(),
    resetToDefault: vi.fn(),
    isSettingsOpen: true,
    openSettings: vi.fn(),
    closeSettings: vi.fn(),
    toggleSettings: vi.fn(),
  }),
}))
vi.mock('@/lib/hooks/useDialog', () => ({ useDialog: vi.fn() }))

import { SettingsDrawer } from '@/components/ui/SettingsDrawer'

describe('SettingsDrawer accent note', () => {
  it('says nothing for a colour that already reads well', () => {
    state.accent = '#d97706'
    render(<SettingsDrawer />)
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('explains when a pale colour is darkened so button text stays readable', () => {
    state.accent = '#fde047'
    render(<SettingsDrawer />)
    const note = screen.getByRole('note')
    expect(note.textContent).toContain('#FDE047')
    expect(note.textContent).toMatch(/too pale for button text/)
  })
})
