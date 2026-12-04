import { requirePermission } from '@/lib/auth/current-profile'
import { getBrandSettings } from '@/modules/brand/service'
import { BrandSettingsClient } from '@/modules/brand/components/BrandSettingsClient'

export const dynamic = 'force-dynamic'

export default async function BrandSettingsPage() {
  await requirePermission('brand', 'update')
  const settings = await getBrandSettings()

  return <BrandSettingsClient settings={settings} editable={true} />
}
