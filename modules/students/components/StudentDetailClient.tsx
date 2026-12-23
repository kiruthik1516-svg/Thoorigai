'use client'

import { useRouter } from 'next/navigation'
import type { Course, Payment, Student, Role } from '@/lib/types'
import type { Receipt } from '@/lib/types'
import { StudentDetail } from '@/modules/students/components/StudentDetail'
import { useRef } from 'react'
import { useRecordPaymentMutation } from '@/lib/query/mutations'
import { indiaToday } from '@/lib/dates'
import { invoiceHref } from '@/components/shared/InvoiceLink'

export function StudentDetailClient({
  student,
  payments,
  courses,
  gstRate,
  canRecordPayment,
  role = 'admin',
  attendance = [],
  assessments = [],
  certificateVerificationCode = null,
  hasCertificate = false,
  courseCertificateId = null,
  closedDays = [],
}: {
  student: Student
  payments: Payment[]
  courses: Course[]
  gstRate: number
  canRecordPayment: boolean
  role?: Role
  attendance?: { id: string; sessionDate: string; status: 'Present' | 'Absent' | 'Exempt' | 'Late' | 'Excused' }[]
  assessments?: {
    id: string
    title: string
    date: string
    score: number
    maxScore: number
    remarks?: string | null
    gradedAt?: string | null
  }[]
  /** Active verification code of the student's latest certificate (admin only). */
  certificateVerificationCode?: string | null
  /** The student holds a certificate that has not been revoked. */
  hasCertificate?: boolean
  courseCertificateId?: string | null
  /** The days the calendar closes student classes (YYYY-MM-DD). */
  closedDays?: string[]
}) {
  const router = useRouter()
  const recordPayment = useRecordPaymentMutation(student.registerId)
  const paymentKey = useRef<string | null>(null)
  return (
    <StudentDetail
      student={student}
      payments={payments}
      courses={courses}
      gstRate={gstRate}
      canRecordPayment={canRecordPayment}
      role={role}
      attendance={attendance}
      assessments={assessments}
      certificateVerificationCode={certificateVerificationCode}
      hasCertificate={hasCertificate}
      courseCertificateId={courseCertificateId}
      closedDays={closedDays}
      onBack={() => router.back()}
      onCertificate={() => router.push(`/students/${student.registerId}/certificate`)}
      onPayment={async (amount, method, paymentType): Promise<Receipt | string> => {
        paymentKey.current ??= crypto.randomUUID()
        let result
        try {
          result = await recordPayment.mutateAsync({
            body: {
              studentId: student.registerId,
              amount,
              method,
              paymentType,
              date: indiaToday(),
            },
            idempotencyKey: paymentKey.current,
          })
        } catch (error) {
          return error instanceof Error ? error.message : 'Unable to record payment.'
        }
        paymentKey.current = null
        router.refresh()
        const receipt = result.data as Receipt
        if (receipt?.invoice) {
          router.push(invoiceHref(receipt.invoice))
        }
        return receipt
      }}
    />
  )
}
