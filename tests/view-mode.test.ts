import { describe, expect, it } from 'vitest'
import { MATERIALS_VIEW_COOKIE, parseViewMode, serializeViewMode } from '@/lib/view-mode'

describe('view mode cookie', () => {
  it('reads only the values it writes', () => {
    expect(parseViewMode('table')).toBe('table')
    expect(parseViewMode('grid')).toBe('grid')
    expect(parseViewMode('cards')).toBeNull()
    expect(parseViewMode(undefined)).toBeNull()
  })
  it('writes a year-long lax cookie, secure only on https', () => {
    const plain = serializeViewMode(MATERIALS_VIEW_COOKIE, 'table', false)
    expect(plain).toContain('materials-view=table')
    expect(plain).toContain('max-age=31536000')
    expect(plain).not.toContain('secure')
    expect(serializeViewMode(MATERIALS_VIEW_COOKIE, 'grid', true)).toContain('; secure')
  })
})
