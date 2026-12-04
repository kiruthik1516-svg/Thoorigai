import { apiResult, withApi } from '@/lib/http/handler'
import { brandSchema } from '@/modules/brand/schema'
import { getBrandSettings, updateBrandSettings } from '@/modules/brand/service'
import { forgetCachedCredentials } from '@/lib/verification/invalidate'

export const GET = withApi({ roles: ['admin', 'staff'] as const }, async () => apiResult(await getBrandSettings()))

/** Credential pages name the issuer from these settings, so cached lookups are dropped after a change. */
export const POST = withApi({ roles: ['admin'] as const, body: brandSchema }, async ({ body }) => {
  const settings = await updateBrandSettings(body)
  forgetCachedCredentials()
  return apiResult(settings)
})
