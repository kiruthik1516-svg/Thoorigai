// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { StudentPrintDossier, type StudentPrintDossierProps } from '@/modules/students/components/StudentPrintDossier'
import type { Payment, Student } from '@/lib/types'

vi.mock('@/lib/brand', () => ({
  brand: { legalName: 'Test Academy LLP', displayName: 'Test Academy', verifyBaseUrl: 'https://verify.example.test' },
}))

afterEach(cleanup)

const student: Student = {
  registerId: 1046,
  name: 'JOHN SAMUEL.J',
  course: 'Professional Course',
  batch: 'Full Stack - Python',
  batchStartDate: '2026-07-01',
  total: 30000,
  paid: 30000,
  phone: '9876543210',
  status: 'Fully Paid',
  comments: 'Imported from the sheet. Phone missing.',
  knowledgeTags: ['Full Stack - Python'],
}

const payment = (n: number): Payment => ({
  id: `p${n}`,
  student: student.name,
  method: 'UPI',
  date: '2026-07-0' + (n % 9 || 1),
  amount: 1000,
  invoice: `INV${String(n).padStart(8, '0')}`,
  studentId: 1046,
  paymentType: '1st Part Fees Payment',
})

const base: StudentPrintDossierProps = {
  student,
  payments: [payment(1)],
  attendance: [],
  assessments: [],
  categoryName: 'Elite',
  courseDuration: '6 Months',
}

const pages = (container: HTMLElement) => container.querySelectorAll('article.dossier-page')

describe('StudentPrintDossier', () => {
  it('prints only what the student has: no invented placeholders', () => {
    const { container } = render(<StudentPrintDossier {...base} />)
    const text = container.textContent ?? ''
    for (const invented of [
      'Tamil Nadu, India',
      '6 weeks',
      'Essential',
      'Web Technologies',
      'Subramanian',
      'Ravichandran',
      'Certificate of Completion',
      'Government Recognized',
      'PROV-REF',
      'Verified',
      'Practical competencies',
    ]) {
      expect(text).not.toContain(invented)
    }
    // Internal counsellor notes stay in the app.
    expect(text).not.toContain('Imported from the sheet')
    // A tag that only repeats the course name is dropped.
    expect(text).not.toContain('Skills')
    expect(text).toContain('JOHN SAMUEL.J')
    expect(text).toContain('Elite')
    expect(text).toContain('Fees paid in full')
  })

  it('has a record page and a fees page, and no academics page when nothing is recorded', () => {
    const { container } = render(<StudentPrintDossier {...base} />)
    expect(pages(container)).toHaveLength(2)
    expect(container.textContent).toContain('Page 1 of 2')
    expect(container.textContent).toContain('Page 2 of 2')
  })

  it('leaves the fee pages out for staff, who never receive fee data', () => {
    const { container } = render(<StudentPrintDossier {...base} student={{ ...student, moneyHidden: true }} />)
    expect(pages(container)).toHaveLength(1)
    expect(container.textContent).not.toMatch(/Course fee|Balance|Fees paid in full/)
  })

  it('continues a long payment list on further pages instead of clipping it', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ ...payment(i + 1), id: `m${i}` }))
    const { container } = render(<StudentPrintDossier {...base} payments={many} />)
    expect(pages(container).length).toBeGreaterThanOrEqual(3)
    // Every invoice appears exactly once across the pages.
    for (const p of many) expect(container.textContent?.split(p.invoice).length).toBe(2)
    expect(container.textContent).toContain('Total paid (40 payments)')
  })

  it('adds an academics page once attendance or assessments exist', () => {
    const { container } = render(
      <StudentPrintDossier
        {...base}
        attendance={[
          { id: 'a1', sessionDate: '2026-07-02', status: 'Present' },
          { id: 'a2', sessionDate: '2026-07-03', status: 'Absent' },
        ]}
        assessments={[{ id: 's1', title: 'Unit test 1', date: '2026-07-10', score: 40, maxScore: 50 }]}
      />,
    )
    expect(pages(container)).toHaveLength(3)
    expect(container.textContent).toContain('Unit test 1')
    expect(container.textContent).toContain('50%')
  })
})
