import { describe, expect, it } from 'vitest'
import { formatBytes, googleOutcome } from './outcomes'

describe('googleOutcome', () => {
  it('maps known outcomes and ignores unknown ones', () => {
    expect(googleOutcome('connected')?.tone).toBe('success')
    expect(googleOutcome(['denied', 'x'])?.tone).toBe('error')
    expect(googleOutcome('hacked<script>')).toBeNull()
    expect(googleOutcome(undefined)).toBeNull()
  })
})

describe('formatBytes', () => {
  it('reads like a person would say it', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(15 * 1024 ** 3)).toBe('15.0 GB')
    expect(formatBytes(320 * 1024 ** 2)).toBe('320 MB')
    expect(formatBytes(-1)).toBe('—')
  })
})
