import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requirePermission } from '@/lib/auth/current-profile'
import { getStudentDetail } from '@/modules/students/service'
import { CertificatePrintDynamic } from '@/modules/certificates/components/CertificatePrintDynamic'

export const metadata: Metadata = { title: 'Student certificate' }

export default async function NewCertificatePage({ params }: PageProps<'/students/[registerId]/certificate'>) {
  // The same permission the certificates API checks: admins and moderators issue certificates.
  await requirePermission('certificates', 'create')
  const { registerId: rawId } = await params
  const registerId = Number(rawId)
  if (!Number.isSafeInteger(registerId) || registerId <= 0) notFound()
  const result = await getStudentDetail(registerId)
  if (!result) notFound()
  return <CertificatePrintDynamic student={result.student} />
}
