'use client'

import { money } from '@/lib/formatters'
import { differenceRupees } from '@/lib/money'
import type { StudentPaymentCandidate } from './RecordPaymentForm'

type StudentPickerTableProps = {
  students: StudentPaymentCandidate[]
  selectedRegisterId?: number
  onSelect: (student: StudentPaymentCandidate) => void
}

/**
 * The Record payment student list as a table: one row per student, a lot more of them on screen than the cards.
 * The whole row picks the student; the name is a real button inside it, so the keyboard works too.
 */
export function StudentPickerTable({ students, selectedRegisterId, onSelect }: StudentPickerTableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white">
      <table className="w-full text-left text-xs">
        <caption className="sr-only">Students. Choose one to record a payment for.</caption>
        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-2.5">
              Student
            </th>
            <th scope="col" className="hidden px-4 py-2.5 md:table-cell">
              Course
            </th>
            <th scope="col" className="hidden px-4 py-2.5 lg:table-cell">
              Batch
            </th>
            <th scope="col" className="hidden px-4 py-2.5 text-right sm:table-cell">
              Collected
            </th>
            <th scope="col" className="px-4 py-2.5 text-right">
              Due
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {students.map((student) => {
            const due = differenceRupees(student.total, student.paid)
            const isCurrent = selectedRegisterId === student.registerId
            return (
              <tr
                key={student.id}
                onClick={() => onSelect(student)}
                className={`cursor-pointer transition-colors ${isCurrent ? 'bg-emerald-50' : 'hover:bg-emerald-50/40'}`}
              >
                {/* The global table style never wraps text; this cell may, so a long name or course can't push Due off a phone. */}
                <td className="whitespace-normal px-4 py-2.5">
                  <button
                    type="button"
                    aria-current={isCurrent ? 'true' : undefined}
                    className="block min-h-[28px] cursor-pointer text-left"
                  >
                    <strong className="block font-bold text-slate-900">{student.name}</strong>
                    <span className="font-mono text-[11px] font-semibold text-slate-500">TAI-{student.registerId}</span>
                  </button>
                  {/* Phones and tablets: the course and amounts columns are hidden, so they show here. */}
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-500 md:hidden">
                    {student.course}
                    <span className="sm:hidden">
                      {' '}
                      · {money(student.paid)} of {money(student.total)}
                    </span>
                  </div>
                </td>
                <td className="hidden px-4 py-2.5 font-medium text-slate-700 md:table-cell">{student.course}</td>
                <td className="hidden px-4 py-2.5 text-slate-500 lg:table-cell">{student.batch}</td>
                <td className="hidden px-4 py-2.5 text-right tabular-nums text-slate-700 sm:table-cell">
                  {money(student.paid)} / {money(student.total)}
                </td>
                <td
                  className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                    due > 0 ? 'text-amber-800' : 'text-emerald-800'
                  }`}
                >
                  {due > 0 ? money(due) : 'Fully paid'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
