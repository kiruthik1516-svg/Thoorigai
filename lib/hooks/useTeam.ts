import { useEffect, useState } from 'react'
import type { TeamMember } from '@/lib/team'

export type Team = {
  people: TeamMember[]
  /** The signed-in person's id. */
  me: string | null
}

const NOBODY: Team = { people: [], me: null }

/** The team, for naming a mentor or an authorized signatory. Empty while loading, or if it cannot be loaded. */
export function useTeam(): Team {
  const [team, setTeam] = useState<Team>(NOBODY)

  useEffect(() => {
    let current = true
    fetch('/api/team')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: { people?: TeamMember[]; me?: string } } | null) => {
        if (current && Array.isArray(json?.data?.people))
          setTeam({ people: json.data.people, me: json.data.me ?? null })
      })
      .catch(() => {})
    return () => {
      current = false
    }
  }, [])

  return team
}
