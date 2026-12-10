import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requirePermission } from '@/lib/auth/current-profile'
import { can } from '@/lib/auth/permissions'
import { getPaymentByInvoice } from '@/modules/payments/service'
import { getGstSettings } from '@/modules/gst/service'
import { InvoicePrintDynamic } from '@/modules/payments/components/InvoicePrintDynamic'
import { getCachedCourseOptions } from '@/modules/courses/service'

export const metadata: Metadata = { title: 'Invoice' }

export default async function InvoicePage({ params }: PageProps<'/invoices/[invoice]'>) {
  const profile = await requirePermission('payments', 'read')
  const { invoice } = await params
  const decodedInvoice = decodeURIComponent(invoice)
  const [result, gst, courses] = await Promise.all([
    getPaymentByInvoice(decodedInvoice),
    getGstSettings(),
    getCachedCourseOptions(),
  ])
  if (!result?.student) notFound()
  return (
    <InvoicePrintDynamic
      canCancel={can(profile.role, 'payments', 'update')}
      payment={result.payment}
      student={result.student}
      balanceAfter={result.balanceAfter}
      gstRate={gst?.enabled ? gst.rate : 0}
      gstin={gst?.gstin ?? null}
      courses={courses}
    />
  )
}
