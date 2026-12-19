import { describe, expect, it } from 'vitest'
import { authorizedSigners, toTeam } from '@/lib/team'

const rows = [
  { id: 'a', full_name: 'Wilson Jebaseelan', role: 'admin' },
  { id: 'b', full_name: '  priya   raman ', role: 'staff' },
  { id: 'c', full_name: 'Pravin Kumar', role: 'moderator' },
  { id: 'd', full_name: 'Pravin Kumar', role: 'staff' },
  { id: 'e', full_name: 'Waiting', role: 'pending' },
  { id: 'f', full_name: null, role: 'staff' },
  { id: 'g', full_name: '   ', role: 'admin' },
  { id: null, full_name: 'No Id', role: 'staff' },
  { id: 'h', full_name: 'Odd Role', role: 'owner' },
]

describe('toTeam', () => {
  it('keeps the people who can sign in and have a name, in name order', () => {
    expect(toTeam(rows).map((m) => [m.id, m.name, m.role])).toEqual([
      ['c', 'Pravin Kumar', 'moderator'],
      ['d', 'Pravin Kumar', 'staff'],
      ['b', 'priya raman', 'staff'],
      ['a', 'Wilson Jebaseelan', 'admin'],
    ])
  })

  it('is empty for no rows', () => {
    expect(toTeam([])).toEqual([])
  })
})

describe('authorizedSigners', () => {
  it('lists admins only: moderators and staff can be mentors but not authorize', () => {
    expect(authorizedSigners(toTeam(rows)).map((m) => m.name)).toEqual(['Wilson Jebaseelan'])
  })
})
