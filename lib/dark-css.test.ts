import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('app/dark.css', () => {
  it('matches what scripts/generate-dark-css.mjs produces', () => {
    // Throws (exit 1) when the file is stale: run `node scripts/generate-dark-css.mjs`.
    expect(() =>
      execFileSync(process.execPath, ['scripts/generate-dark-css.mjs', '--check'], { stdio: 'pipe' }),
    ).not.toThrow()
  })

  it('escapes Tailwind variant and opacity class names, or browsers drop the selector', () => {
    const css = readFileSync('app/dark.css', 'utf8')
    // `.hover:bg-white` and `.bg-white/60` are invalid selectors; `.hover\:bg-white` and `.bg-white\/60` are right.
    expect(css).not.toMatch(/\.(hover|focus|group-hover):[a-z]/)
    expect(css).not.toMatch(/\.bg-white\/\d/)
    expect(css).toContain('.hover\\:bg-white:hover')
    expect(css).toContain('.bg-white\\/60')
  })
})
