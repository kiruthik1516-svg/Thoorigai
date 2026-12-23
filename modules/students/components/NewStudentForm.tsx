'use client'

import { useRef } from 'react'
import { useRouter } from 'next/navigation'
import type { Course, Role, Student } from '@/lib/types'
import { apiClient } from '@/lib/api/client'
import { AddStudent } from '@/modules/students/components/AddStudent'
import { useCreateStudentMutation } from '@/lib/query/mutations'

const lastTenDigits = (phone: string) => phone.replace(/\D/g, '').slice(-10)

/** A student already on record with this phone number. The warning is a help, so a failed lookup never blocks saving. */
async function studentWithPhone(phone: string): Promise<Student | null> {
  const digits = lastTenDigits(phone)
  try {
    const { data } = await apiClient.get<Student[]>(`/api/students?search=${digits}&page=1&pageSize=10`)
    return data.find((student) => lastTenDigits(student.phone) === digits) ?? null
  } catch {
    return null
  }
}

export function NewStudentForm({
  courses,
  gstRate,
  role = 'admin',
  closedDays,
}: {
  courses: Course[]
  gstRate: number
  role?: Role
  /** The days the calendar closes student classes (YYYY-MM-DD). */
  closedDays?: string[]
}) {
  const router = useRouter()
  const createStudent = useCreateStudentMutation()
  // F-19: retries of the same details reuse one key, so a timeout never enrols a student twice.
  const idempotencyRef = useRef<{ key: string; signature: string } | null>(null)
  const busyRef = useRef(false)
  return (
    <AddStudent
      courses={courses}
      gstRate={gstRate}
      role={role}
      closedDays={closedDays}
      onClose={() => router.back()}
      onSave={async (student) => {
        if (busyRef.current) return
        busyRef.current = true
        try {
          const signature = JSON.stringify(student)
          if (idempotencyRef.current?.signature !== signature) {
            // Asked only on the first try: a retry may find the student that the first try saved.
            const match = await studentWithPhone(student.phone)
            if (
              match &&
              !window.confirm(
                `${match.name} (TAI-${match.registerId}, ${match.course}) already has this phone number.\n\nAdd ${student.name} anyway? Choose OK for a different person, such as a brother or sister.`,
              )
            ) {
              return
            }
            idempotencyRef.current = { key: crypto.randomUUID(), signature }
          }
          const result = await createStudent.mutateAsync({ student, idempotencyKey: idempotencyRef.current.key })
          idempotencyRef.current = null
          router.push(result.data.data.registerId ? `/students/${result.data.data.registerId}` : '/students')
        } finally {
          busyRef.current = false
        }
      }}
    />
  )
}
