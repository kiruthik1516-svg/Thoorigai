import type { Metadata } from 'next'
import { requirePermission } from '@/lib/auth/current-profile'
import { listSkillTags } from '@/modules/skills/service'
import { SkillTagsManager } from '@/modules/skills/components/SkillTagsManager'

export const metadata: Metadata = { title: 'Skills' }

export default async function SkillsSettingsPage() {
  await requirePermission('catalog', 'update')

  const skills = await listSkillTags()

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)] mb-1">SETTINGS</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-heading)]">Skill tags</h1>
          <p className="text-sm text-[var(--mute)] mt-1">Skills students can be tagged with on their profile.</p>
        </div>
      </div>
      <SkillTagsManager initialSkills={skills} />
    </div>
  )
}
