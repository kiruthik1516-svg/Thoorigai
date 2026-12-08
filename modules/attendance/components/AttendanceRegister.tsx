'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Printer } from 'lucide-react'
import { csvCell } from '@/lib/csv'
import { formatIndiaDate, indiaToday } from '@/lib/dates'
import { brand } from '@/lib/brand'
import { registerLetter, type MonthlyRegister } from '@/modules/attendance/insights'

function monthLabel(month: string): string {
  return formatIndiaDate(`${month}-01`).replace(/^\d+\s/, '')
}

const CELL_TONE: Record<string, string> = {
  P: 'text-emerald-700',
  L: 'text-amber-700',
  A: 'font-bold text-rose-700',
  E: 'text-slate-500',
}

/** One course's month as a register: students down, class days across. Prints on a landscape A4 or exports to CSV. */
export function AttendanceRegister({
  courseName,
  register,
  onMonthChange,
}: {
  courseName: string
  register: MonthlyRegister
  onMonthChange: (month: string) => void
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  useEffect(() => {
    const done = () => document.body.classList.remove('printing-attendance-register')
    window.addEventListener('afterprint', done)
    return () => window.removeEventListener('afterprint', done)
  }, [])

  const days = register.dates.map((d) => ({ date: d, label: String(Number(d.slice(8, 10))) }))
  const empty = register.dates.length === 0

  const exportCsv = () => {
    const header = ['Register ID', 'Student', ...register.dates, 'Attended', 'Counted sessions', 'Attendance %']
    const lines = [header.map(csvCell).join(',')]
    for (const row of register.rows) {
      lines.push(
        [
          row.registerId,
          csvCell(row.name),
          ...register.dates.map((d) => registerLetter(row.cells[d])),
          row.attended,
          row.counted,
          row.percent === null ? '' : row.percent,
        ].join(','),
      )
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `attendance-register-${courseName.replace(/[^\w]+/g, '-').toLowerCase()}-${register.month}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const print = () => {
    document.body.classList.add('printing-attendance-register')
    window.print()
  }

  const table = (printing: boolean) => (
    <table className={`w-full border-collapse ${printing ? 'text-[9px]' : 'text-xs'}`}>
      <thead>
        <tr className={printing ? 'border-b-2 border-slate-800' : 'border-b border-slate-200 bg-slate-50/80'}>
          <th scope="col" className="py-2 px-2 text-left font-bold uppercase tracking-wide">
            Student
          </th>
          {days.map((d) => (
            <th key={d.date} scope="col" className="py-2 px-1 text-center font-bold" title={formatIndiaDate(d.date)}>
              {d.label}
            </th>
          ))}
          <th scope="col" className="py-2 px-2 text-right font-bold">
            %
          </th>
        </tr>
      </thead>
      <tbody className={printing ? 'divide-y divide-slate-300' : 'divide-y divide-slate-100'}>
        {register.rows.map((row) => (
          <tr key={row.registerId}>
            <td className="py-1.5 px-2 text-left font-semibold text-slate-900 whitespace-nowrap">{row.name}</td>
            {register.dates.map((d) => {
              const letter = registerLetter(row.cells[d])
              return (
                <td key={d} className={`py-1.5 px-1 text-center ${printing ? '' : (CELL_TONE[letter] ?? '')}`}>
                  {letter}
                </td>
              )
            })}
            <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900">
              {row.percent === null ? '—' : `${row.percent}%`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )

  return (
    <section className="panel shadow-xs border border-slate-200/90 overflow-hidden" aria-labelledby="register-heading">
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 id="register-heading" className="text-base font-bold text-slate-900">
            Monthly register
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {courseName} · P present, A absent, E exempt, L late. Print it or export it for your records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
            Month
            <input
              type="month"
              value={register.month}
              max={indiaToday().slice(0, 7)}
              onChange={(e) => e.target.value && onMonthChange(e.target.value)}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={exportCsv}
            disabled={empty}
            className="btn-secondary min-h-10 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={13} aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={print}
            disabled={empty}
            className="btn-secondary min-h-10 px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer size={13} aria-hidden="true" />
            Print
          </button>
        </div>
      </div>

      {empty ? (
        <p className="p-6 text-sm text-slate-500">No attendance was marked for {monthLabel(register.month)}.</p>
      ) : (
        <div className="overflow-x-auto" role="region" aria-label="Monthly register" tabIndex={0}>
          {table(false)}
        </div>
      )}

      {mounted &&
        !empty &&
        createPortal(
          <div className="attendance-register-print-portal">
            <div className="attendance-register-print">
              <header className="flex items-end justify-between border-b-2 border-slate-900 pb-2 mb-3">
                <div>
                  <p className="text-sm font-extrabold uppercase tracking-wide text-slate-950">{brand.legalName}</p>
                  <p className="text-[11px] text-slate-600">
                    Attendance register · {courseName} · {monthLabel(register.month)}
                  </p>
                </div>
                <p className="text-[10px] text-slate-600">P present · A absent · E exempt · L late</p>
              </header>
              {table(true)}
            </div>
          </div>,
          document.body,
        )}
    </section>
  )
}
