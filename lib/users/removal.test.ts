import { describe, expect, it } from 'vitest'
import { findIncompleteRemovals, isReleasedEmail, removedEmailFor } from './removal'

const id = (n: number) => `00000000-0000-4000-8000-00000000010${n}`

describe('removal helpers', () => {
  it('builds and recognises a released email', () => {
    expect(removedEmailFor(id(2))).toBe(`removed-${id(2)}@removed.invalid`)
    expect(isReleasedEmail(removedEmailFor(id(2)))).toBe(true)
    expect(isReleasedEmail('trainer@thoorigai.test')).toBe(false)
    expect(isReleasedEmail(null)).toBe(false)
  })

  it('lists removed profiles whose email is still held, or whose sign-in could not be read', async () => {
    const emails: Record<string, string> = {
      [id(1)]: removedEmailFor(id(1)), // finished
      [id(2)]: 'deepa.m@demo.thoorigai.test', // stuck: email still held
    }
    const result = await findIncompleteRemovals(
      [
        { id: id(1), removed_at: '2026-12-02T12:10:58Z' },
        { id: id(2), removed_at: '2026-12-02T12:10:43Z' },
        { id: id(3), removed_at: '2026-12-02T12:12:05Z' }, // Auth lookup fails
      ],
      async (userId) => {
        if (userId === id(3)) throw new Error('Database error loading user')
        return emails[userId]
      },
    )
    expect(result).toEqual([
      { id: id(2), removedAt: '2026-12-02T12:10:43Z' },
      { id: id(3), removedAt: '2026-12-02T12:12:05Z' },
    ])
  })

  it('returns nothing when every removal finished', async () => {
    const result = await findIncompleteRemovals([{ id: id(1), removed_at: null }], async (userId) =>
      removedEmailFor(userId),
    )
    expect(result).toEqual([])
  })
})
