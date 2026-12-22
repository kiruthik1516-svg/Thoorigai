import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CreateStudentInput } from './schema'
import { rupeesToPaise } from '@/lib/money'

export async function createStudentWithPaymentAtomic(
  client: SupabaseClient,
  student: CreateStudentInput,
  initialPaymentPaise: number,
  paymentDate: string,
  verificationCode: string,
  idempotency: { key: string; hash: string } | null = null,
) {
  // F-19: with a key, replaying the same request returns the original student instead of
  // enrolling them twice.
  const rpcName = idempotency ? 'create_student_with_payment_idempotent' : 'create_student_with_payment'
  const { data, error } = await client.rpc(rpcName, {
    ...(idempotency ? { p_idempotency_key: idempotency.key, p_request_hash: idempotency.hash } : {}),
    p_student: {
      name: student.name,
      phone: student.phone,
      course: student.course,
      batch: student.batch,
      batch_start_date: student.batchStartDate ?? null,
      batch_end_date: student.batchEndDate ?? null,
      // An empty list means Monday to Friday. A JSON null here makes the database function fail.
      class_days: student.classDays ?? [],
      total: rupeesToPaise(student.total),
      gender: student.gender ?? null,
      dob: student.dob ?? null,
      alt_phone: student.altPhone ?? null,
      marital_status: student.maritalStatus ?? null,
      email: student.email ?? null,
      country: student.country ?? null,
      state: student.state ?? null,
      city: student.city ?? null,
      area: student.area ?? null,
      lead_source: student.studentSource ?? null,
      comments: student.comments ?? null,
      knowledge_tags: student.knowledgeTags ?? [],
      payment_method: student.paymentMethod ?? null,
      // Only when the first payment was made in more than one way (amounts in paise); the database
      // then ignores payment_method and checks that the parts add up to the amount.
      ...(student.paymentParts?.length
        ? {
            payment_parts: student.paymentParts.map((part) => ({
              method: part.method,
              amount: rupeesToPaise(part.amount),
              transaction_id: part.transactionId?.trim() || null,
            })),
          }
        : {}),
    },
    p_initial_payment_amount: initialPaymentPaise,
    p_initial_payment_date: paymentDate,
    p_verification_code: verificationCode,
  })
  if (error) throw error
  return data as {
    student: Record<string, unknown>
    initial_payment: {
      payment: Record<string, unknown>
      student: Record<string, unknown>
      verification_code: string
    } | null
  }
}
