import { apiResult, withApi } from '@/lib/http/handler'
import { activeRoles, rolesFor } from '@/lib/auth/permissions'
import { brandSchema } from '@/modules/brand/schema'
import { getBrandSettings, updateBrandSettings } from '@/modules/brand/service'
import { forgetCachedCredentials } from '@/lib/verification/invalidate'

export const GET = withApi({ roles: activeRoles }, async () => apiResult(await getBrandSettings()))

/** Credential pages name the issuer from these settings, so cached lookups are dropped after a change. */
export const POST = withApi(
  { roles: rolesFor('brand', 'update'), body: brandSchema, recentMfa: true },
  async ({ body }) => {
    const settings = await updateBrandSettings(body)
    forgetCachedCredentials()
    return apiResult(settings)
  },
)
