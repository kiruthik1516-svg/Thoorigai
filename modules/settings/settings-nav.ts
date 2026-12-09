import { Building2, Layers, Plug, Settings, Tags, UserCog, Users, type LucideIcon } from 'lucide-react'
import { can } from '@/lib/auth/permissions'
import type { Role } from '@/lib/types'

export type SettingsLink = { label: string; href: string; Icon: LucideIcon }
export type SettingsGroup = { label: string; links: SettingsLink[] }

/**
 * Every settings page this role can open, in groups. Each link checks its own permission, so a role never sees
 * a page that would turn it away. Groups with nothing in them are left out.
 */
export function settingsGroups(role: Role): SettingsGroup[] {
  const groups: { label: string; links: (SettingsLink | false)[] }[] = [
    { label: 'Personal', links: [{ label: 'User settings', href: '/settings/user', Icon: UserCog }] },
    {
      label: 'Academy',
      links: [
        can(role, 'brand', 'update') && { label: 'Brand information', href: '/settings/brand', Icon: Building2 },
        can(role, 'gst', 'read') && { label: 'GST settings', href: '/settings/gst', Icon: Settings },
        can(role, 'integrations', 'manage') && { label: 'Google account', href: '/settings/integrations', Icon: Plug },
      ],
    },
    {
      label: 'Team',
      links: [
        can(role, 'users', 'read') && { label: 'Users and roles', href: '/settings/users', Icon: Users },
        can(role, 'catalog', 'update') && {
          label: 'Instructor assignments',
          href: '/settings/trainers',
          Icon: Users,
        },
      ],
    },
    {
      label: 'Catalog',
      links: [
        can(role, 'catalog', 'update') && {
          label: 'Course categories',
          href: '/settings/course-categories',
          Icon: Layers,
        },
        can(role, 'catalog', 'update') && { label: 'Skill tags', href: '/settings/skills', Icon: Tags },
      ],
    },
  ]
  return groups
    .map((group) => ({ label: group.label, links: group.links.filter((link): link is SettingsLink => link !== false) }))
    .filter((group) => group.links.length > 0)
}

/** True when `pathname` is this settings page or one below it. */
export function isSettingsLinkActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}
