import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

describe('app/dark.css', () => {
  it('matches what scripts/generate-dark-css.mjs produces', () => {
    // Throws (exit 1) when the file is stale: run `node scripts/generate-dark-css.mjs`.
    expect(() =>
      execFileSync(process.execPath, ['scripts/generate-dark-css.mjs', '--check'], { stdio: 'pipe' }),
    ).not.toThrow()
  })
})
