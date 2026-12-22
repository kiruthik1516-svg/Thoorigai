'use client'

import { useCallback, useEffect, useState, useMemo, useRef } from 'react'
import { useDialog } from '@/lib/hooks/useDialog'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CategoryBadge } from '@/components/CategoryBadge'
import { knownPhone, money } from '@/lib/formatters'
import { PAYMENT_TYPES, type Course } from '@/lib/types'
import { calculateGstForRupees, differenceRupees, percentageOfRupees } from '@/lib/money'
import { useRecordPaymentMutation } from '@/lib/query/mutations'
import { formatIndiaDate, indiaToday } from '@/lib/dates'
import { balanceLast, splitParts, splitSummary, startSplit, type SplitRow } from '@/lib/payment-split'
import { PaymentWaysSwitch, SplitPaymentRows } from './SplitPaymentRows'
import { PAYMENT_METHOD_OPTIONS, paymentMethodOption } from '../payment-method-options'
import { EARLIEST_PAYMENT_DATE } from '@/lib/validation'

export interface StudentPaymentCandidate {
  id: string
  registerId: number
  name: string
  course: string
  batch: string
  total: number
  paid: number
  phone: string
  email?: string
}

interface RecordPaymentFormProps {
  initialStudent?: StudentPaymentCandidate | null
  students: StudentPaymentCandidate[]
  courses: Course[]
  gstRate?: number
}

export function RecordPaymentForm({ initialStudent = null, students, courses, gstRate = 18 }: RecordPaymentFormProps) {
  const router = useRouter()

  const [selectedStudent, setSelectedStudent] = useState<StudentPaymentCandidate | null>(initialStudent)
  const [studentSearch, setStudentSearch] = useState('')
  const [filterDueOnly, setFilterDueOnly] = useState(true)
  const [isPickerOpen, setIsPickerOpen] = useState(!initialStudent)

  const [amount, setAmount] = useState<string>(() => {
    if (initialStudent) {
      const bal = differenceRupees(initialStudent.total, initialStudent.paid)
      return bal > 0 ? String(bal) : ''
    }
    return ''
  })
  const [method, setMethod] = useState<string>('UPI')
  // Set when the money was paid in more than one way (3,000 cash + 3,000 UPI): one payment, one invoice.
  const [splitRows, setSplitRows] = useState<SplitRow[] | null>(null)
  const [date, setDate] = useState<string>(() => indiaToday())
  const [transactionId, setTransactionId] = useState<string>('')
  const [customNote, setCustomNote] = useState<string>('')
  const [paymentType, setPaymentType] = useState<string>('')
  // The GST breakdown is derived from the amount, so it stays folded away until someone wants it.
  const [showGst, setShowGst] = useState(false)
  // Picking a student moves the cursor to the amount, the next thing to fill in.
  const amountRef = useRef<HTMLInputElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const focusAmountNext = useRef(false)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const recordPayment = useRecordPaymentMutation(selectedStudent?.registerId)
  const [formError, setFormError] = useState<string | null>(null)
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const confirmRef = useRef<HTMLDivElement>(null)
  const closeConfirm = useCallback(() => setShowConfirmModal(false), [])
  useDialog(showConfirmModal && Boolean(selectedStudent), closeConfirm, confirmRef)
  // F-19: one idempotency key per payment, reused on every retry of the same details until the
  // server confirms it. Changing the details starts a new payment with a new key.
  const idempotencyRef = useRef<{ key: string; signature: string } | null>(null)

  // Current balance of selected student
  const balance = selectedStudent ? Math.max(0, differenceRupees(selectedStudent.total, selectedStudent.paid)) : 0

  // Matched course details
  const matchedCourse = useMemo(() => {
    if (!selectedStudent?.course) return undefined
    return courses.find((c) => c.name.toLowerCase().trim() === selectedStudent.course.toLowerCase().trim())
  }, [selectedStudent, courses])

  // Filtered students for search
  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase()
    return students.filter((s) => {
      const studentBalance = differenceRupees(s.total, s.paid)
      if (filterDueOnly && studentBalance <= 0) return false

      if (!q) return true
      const idMatch = String(s.registerId).includes(q) || `tai-${s.registerId}`.includes(q)
      const nameMatch = s.name.toLowerCase().includes(q)
      const phoneMatch = s.phone.includes(q)
      const courseMatch = s.course.toLowerCase().includes(q)
      return idMatch || nameMatch || phoneMatch || courseMatch
    })
  }, [students, studentSearch, filterDueOnly])

  // Every way of changing the amount (typing, presets, picking a student) keeps a split adding up:
  // the last method takes what the others leave.
  const changeAmount = (text: string) => {
    setAmount(text)
    setSplitRows((rows) => (rows ? balanceLast(rows, Number(text) || 0) : rows))
  }

  // Review is pressed in the sidebar; a problem found there is shown under the form, so bring it into view.
  useEffect(() => {
    if (formError && !showConfirmModal) errorRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [formError, showConfirmModal])

  useEffect(() => {
    if (!focusAmountNext.current || !selectedStudent || isPickerOpen) return
    focusAmountNext.current = false
    amountRef.current?.focus()
  }, [selectedStudent, isPickerOpen])

  const handleSelectStudent = (student: StudentPaymentCandidate) => {
    focusAmountNext.current = true
    setSelectedStudent(student)
    setIsPickerOpen(false)
    setStudentSearch('')
    setFormError(null)

    const bal = differenceRupees(student.total, student.paid)
    setAmount(bal > 0 ? String(bal) : '')
    setSplitRows(null)

    // Empty = automatic: the server labels it with the next instalment number (F-16).
    setPaymentType('')
  }

  // Live tax breakdown. The balance already includes GST, so GST is taken out of the amount
  // collected (as the server does), never added on top: collecting a 1,000 balance is a 1,000 invoice.
  const numAmount = Number(amount) || 0
  const gstBreakdown = useMemo(() => {
    if (numAmount <= 0) {
      return { taxableAmount: 0, cgstAmount: 0, sgstAmount: 0, totalAmount: 0 }
    }
    return calculateGstForRupees(numAmount, gstRate, true)
  }, [numAmount, gstRate])

  const remainingAfterPayment = Math.max(0, balance - numAmount)
  const methodLabel = splitRows ? [...new Set(splitRows.map((row) => row.method))].join(' + ') : method
  const overBalance = balance > 0 && numAmount > balance
  // The ways of paying with an amount typed, for the sidebar and the confirmation.
  const waysOfPaying = splitRows
    ? splitRows.map((row) => ({ key: row.key, method: row.method, amount: Number(row.amount) || 0 }))
    : [{ key: method, method, amount: numAmount }]

  const handleValidateAndReview = () => {
    setFormError(null)
    if (!selectedStudent) {
      setFormError('Please select a student from the directory first.')
      return
    }
    if (!numAmount || numAmount <= 0) {
      setFormError('Please enter a payment amount greater than ₹0.')
      return
    }
    if (numAmount > balance && balance > 0) {
      setFormError(`Payment of ${money(numAmount)} exceeds outstanding dues of ${money(balance)}.`)
      return
    }
    if (!method) {
      setFormError('Please select a payment method.')
      return
    }
    const split = splitRows ? splitSummary(splitRows, numAmount) : null
    if (split?.error) {
      setFormError(split.error)
      return
    }
    if (date && date < EARLIEST_PAYMENT_DATE) {
      setFormError('The payment date cannot be before 2020. Check the year.')
      return
    }

    setShowConfirmModal(true)
  }

  const handleCommitPayment = async () => {
    if (!selectedStudent) return
    setIsSubmitting(true)
    setFormError(null)

    try {
      // GST is computed by the server from the GST settings and the course (F-08); the
      // breakdown shown on this page is a preview only.
      const common = {
        studentId: selectedStudent.registerId,
        amount: numAmount,
        date: date || indiaToday(),
        paymentType: paymentType || undefined,
        customNote: customNote.trim() || undefined,
      }
      // Paid in more than one way: each way carries its own reference, so none goes on the payment itself.
      const payload = splitRows
        ? { ...common, parts: splitParts(splitRows) }
        : { ...common, method, transactionId: transactionId.trim() || undefined }
      const signature = JSON.stringify(payload)
      if (idempotencyRef.current?.signature !== signature) {
        idempotencyRef.current = { key: crypto.randomUUID(), signature }
      }
      const idempotencyKey = idempotencyRef.current.key

      // F-43: one payment path for the whole app (shared mutation + API client).
      const result = await recordPayment.mutateAsync({ body: payload, idempotencyKey })

      idempotencyRef.current = null
      const invoiceNum = result.data?.invoice || ''

      // Seamless redirect directly to the student profile
      router.push(
        `/students/${selectedStudent.registerId}?paymentSuccess=true${invoiceNum ? `&invoice=${encodeURIComponent(invoiceNum)}` : ''}`,
      )
      router.refresh()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to commit payment to ledger. Please try again.')
      setShowConfirmModal(false)
      setIsSubmitting(false)
    }
  }

  return (
    <div className="w-full space-y-6 pb-16">
      {/* Executive Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/90 pb-5">
        <div>
          <nav className="flex items-center gap-2 mb-1.5" aria-label="Breadcrumb">
            <Link
              href="/invoices"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Invoices</span>
            </Link>
          </nav>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span>Record a payment</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Choose a student, then enter the amount and how they paid. The tax invoice is created for you.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedStudent && (
            <Link
              href={`/students/${selectedStudent.registerId}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs transition-colors"
            >
              <User size={14} className="text-slate-500" />
              <span>Student profile</span>
            </Link>
          )}
        </div>
      </div>

      {/* ─── STUDENT RECIPIENT CARD OR INTERACTIVE SELECTOR ─── */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
              <User size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Student Account</h2>
              <p className="text-xs text-slate-500">Selected enrollee receiving this fee credit</p>
            </div>
          </div>

          {selectedStudent && !isPickerOpen && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsPickerOpen(true)}
              className="text-xs font-semibold"
            >
              Change Student
            </Button>
          )}
        </div>

        {selectedStudent && !isPickerOpen ? (
          /* Active Selected Student Overview */
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-slate-50/70 p-4 rounded-xl border border-slate-200/80">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white font-extrabold text-lg flex items-center justify-center shrink-0 shadow-xs">
                {selectedStudent.name
                  .split(' ')
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>

              <div>
                <div className="flex items-center flex-wrap gap-2 mb-1">
                  <h3 className="text-base font-bold text-slate-900 leading-tight">{selectedStudent.name}</h3>
                  <span className="font-mono text-xs font-bold text-slate-700">TAI-{selectedStudent.registerId}</span>
                  {matchedCourse?.categoryName && (
                    <CategoryBadge
                      categoryName={matchedCourse.categoryName}
                      duration={matchedCourse.duration}
                      className="text-[11px] px-2 py-0.5"
                    />
                  )}
                </div>

                <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span className="font-semibold text-slate-800">{selectedStudent.course}</span>
                  <span>•</span>
                  <span>Batch: {selectedStudent.batch}</span>
                  <span>•</span>
                  <span>Phone: {knownPhone(selectedStudent.phone) ? `+91 ${selectedStudent.phone}` : 'Not added'}</span>
                </div>
              </div>
            </div>

            {/* Financial Ledger Widget */}
            <div className="flex items-center gap-5 bg-white p-3.5 rounded-xl border border-slate-200/90 shadow-2xs shrink-0">
              <div className="text-right">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Outstanding Dues
                </span>
                <span
                  className={`text-xl font-extrabold leading-tight block ${
                    balance > 0 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  {balance === 0 ? '₹0 · Fully Cleared' : money(balance)}
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  {money(selectedStudent.paid)} of {money(selectedStudent.total)} collected
                </span>
              </div>

              <div className="h-9 w-px bg-slate-200" />

              <div className="w-24">
                <div className="flex justify-between text-[11px] text-slate-500 font-bold mb-1">
                  <span>Progress</span>
                  <span>{percentageOfRupees(selectedStudent.paid, selectedStudent.total)}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                    style={{
                      width: `${percentageOfRupees(selectedStudent.paid, selectedStudent.total)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Interactive Student Search & Selection Grid */
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  aria-label="Search by student name, ID (e.g. 1050 or TAI-1050), phone, or course"
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search by student name, ID (e.g. 1050 or TAI-1050), phone, or course..."
                  className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-white"
                  autoFocus
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setFilterDueOnly(true)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    filterDueOnly
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  With dues
                </button>
                <button
                  type="button"
                  onClick={() => setFilterDueOnly(false)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    !filterDueOnly
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All students
                </button>
                {selectedStudent && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsPickerOpen(false)}
                    className="text-xs text-slate-500 ml-1"
                  >
                    <X size={14} className="mr-1" />
                    Cancel
                  </Button>
                )}
              </div>
            </div>

            {/* Student Search Results Responsive Grid */}
            <div className="border border-slate-200/80 rounded-xl p-3 bg-slate-50/50">
              {filteredStudents.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {filteredStudents.map((s) => {
                    const sBalance = differenceRupees(s.total, s.paid)
                    const isCurrent = selectedStudent?.registerId === s.registerId
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSelectStudent(s)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-3 group cursor-pointer ${
                          isCurrent
                            ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-500/20 shadow-xs'
                            : 'bg-white border-slate-200/90 hover:border-emerald-300 hover:bg-emerald-50/30 hover:shadow-xs'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 group-hover:bg-emerald-100 group-hover:text-emerald-700 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 transition-colors">
                              {s.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <strong className="text-xs font-bold text-slate-900 group-hover:text-emerald-950 truncate block">
                                {s.name}
                              </strong>
                              <span className="font-mono text-[11px] text-slate-500 font-semibold block">
                                TAI-{s.registerId}
                              </span>
                            </div>
                          </div>

                          <span
                            className={`text-[11px] font-bold shrink-0 ${
                              sBalance > 0 ? 'text-amber-800' : 'text-emerald-800'
                            }`}
                          >
                            {sBalance > 0 ? `Due: ${money(sBalance)}` : 'Fully Paid'}
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-500 space-y-0.5">
                          <p className="truncate font-medium text-slate-700">{s.course}</p>
                          <div className="flex items-center justify-between text-[11px]">
                            <span>Batch: {s.batch}</span>
                            <span className="font-semibold text-slate-700">
                              Collected {money(s.paid)} / {money(s.total)}
                            </span>
                          </div>
                        </div>

                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              sBalance > 0 ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${percentageOfRupees(s.paid, s.total)}%` }}
                          />
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="text-center py-8 text-slate-400 text-xs">
                  No students found matching &ldquo;{studentSearch}&rdquo;.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ─── TRANSACTION DETAILS & DIGITAL INVOICE PREVIEW ─── */}
      {selectedStudent && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Transaction Form (7 cols on lg, 8 cols on xl) */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
                    <Banknote size={18} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Payment Details</h2>
                    <p className="text-xs text-slate-500">Amount, instalment milestone, and how it was paid</p>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 font-medium">All amounts in INR (₹)</span>
              </div>

              {/* Amount Input with Hero Typography */}
              <div>
                <label htmlFor="payment-amount" className="block text-xs font-bold text-slate-800 mb-1.5">
                  Payment Amount<span aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-extrabold text-xl">
                    ₹
                  </span>
                  <input
                    id="payment-amount"
                    ref={amountRef}
                    type="number"
                    min="1"
                    max={balance > 0 ? balance : undefined}
                    value={amount}
                    onChange={(e) => changeAmount(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleValidateAndReview()
                      }
                    }}
                    aria-invalid={overBalance}
                    aria-describedby="payment-amount-note"
                    placeholder="Enter amount (e.g. 10000)"
                    className={`w-full pl-9 pr-4 py-3 rounded-xl border text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 shadow-2xs ${
                      overBalance
                        ? 'border-rose-400 focus:ring-rose-500 focus:border-rose-500'
                        : 'border-slate-300 focus:ring-emerald-500 focus:border-emerald-500'
                    }`}
                  />
                </div>
                {/* What this payment does to the balance, where the amount is typed. */}
                <p
                  id="payment-amount-note"
                  className={`mt-2 text-xs font-medium ${
                    overBalance
                      ? 'text-rose-700'
                      : remainingAfterPayment === 0 && numAmount > 0
                        ? 'text-emerald-700'
                        : 'text-slate-600'
                  }`}
                >
                  {numAmount <= 0
                    ? balance > 0
                      ? `${money(balance)} is due.`
                      : 'Nothing is due on this account.'
                    : overBalance
                      ? `That is more than the ${money(balance)} due.`
                      : remainingAfterPayment === 0
                        ? 'This clears the balance in full.'
                        : `${money(remainingAfterPayment)} will be left to pay after this.`}
                </p>

                {/* Quick Fill Settlement Chips */}
                <div className="flex items-center flex-wrap gap-2 mt-3">
                  <span className="text-[11px] text-slate-500 font-medium mr-1 flex items-center gap-1">
                    <Sparkles size={13} className="text-amber-500" />
                    Quick Presets:
                  </span>
                  {balance > 0 && (
                    <button
                      type="button"
                      onClick={() => changeAmount(String(balance))}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 transition-colors cursor-pointer"
                    >
                      Full Balance ({money(balance)})
                    </button>
                  )}
                  {balance > 2000 && (
                    <button
                      type="button"
                      onClick={() => changeAmount(String(Math.round(balance / 2)))}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      50% Balance ({money(Math.round(balance / 2))})
                    </button>
                  )}
                  {[5000, 10000, 15000, 20000].map((preset) => {
                    if (preset > balance && balance > 0) return null
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => changeAmount(String(preset))}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                      >
                        {money(preset)}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Payment Milestone / Tier */}
              <div>
                <label htmlFor="payment-type" className="block text-xs font-bold text-slate-800 mb-1.5">
                  Instalment milestone <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <select
                    id="payment-type"
                    value={paymentType}
                    onChange={(e) => setPaymentType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 appearance-none shadow-2xs"
                  >
                    <option value="">Automatic (next instalment)</option>
                    {PAYMENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={14}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Prints on the official GST invoice and determines milestone progress in reports.
                </p>
              </div>

              {/* How it was paid: one method, or a split across several */}
              <div role="group" aria-labelledby="payment-method-heading">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <div>
                    <span id="payment-method-heading" className="block text-xs font-bold text-slate-800">
                      Payment method
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      {splitRows
                        ? 'Add each way the money came in; they must add up to the amount.'
                        : 'Part cash, part UPI? Switch to Split.'}
                    </span>
                  </div>
                  <PaymentWaysSwitch
                    split={splitRows !== null}
                    onChange={(on) => setSplitRows(on ? startSplit(numAmount, method) : null)}
                  />
                </div>
                {splitRows ? (
                  <SplitPaymentRows
                    rows={splitRows}
                    total={numAmount}
                    onChange={setSplitRows}
                    idPrefix="payment-split"
                  />
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5">
                    {PAYMENT_METHOD_OPTIONS.map((item) => {
                      const Icon = item.icon
                      const isSelected = method === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setMethod(item.id)}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                            isSelected
                              ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <Icon size={18} className={isSelected ? 'text-emerald-700' : 'text-slate-500'} />
                            {isSelected && <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />}
                          </div>
                          <div>
                            <strong
                              className={`text-xs block font-bold ${isSelected ? 'text-emerald-950' : 'text-slate-900'}`}
                            >
                              {item.label}
                            </strong>
                            <span className="text-[11px] text-slate-500 block mt-0.5">{item.desc}</span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Two Column Grid: Date & Reference */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="payment-date" className="block text-xs font-bold text-slate-800 mb-1.5">
                    Payment date
                  </label>
                  <div className="relative">
                    <input
                      id="payment-date"
                      type="date"
                      min={EARLIEST_PAYMENT_DATE}
                      max={indiaToday()}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 shadow-2xs"
                    />
                  </div>
                </div>

                {!splitRows && (
                  <div>
                    <label htmlFor="transaction-id" className="block text-xs font-bold text-slate-800 mb-1.5">
                      UTR / Reference Number <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      id="transaction-id"
                      type="text"
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      placeholder="e.g. UPI Ref / UTR / Cheque No."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 shadow-2xs"
                    />
                  </div>
                )}
              </div>

              {/* Internal Notes */}
              <div>
                <label htmlFor="custom-note" className="block text-xs font-bold text-slate-800 mb-1.5">
                  Internal Notes / Ledger Memo <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="custom-note"
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Additional audit or ledger remarks for this instalment..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 shadow-2xs"
                />
              </div>

              {formError && (
                <div
                  ref={errorRef}
                  className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5"
                >
                  <AlertCircle size={16} className="text-rose-600 shrink-0" />
                  <span className="font-semibold">{formError}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Digital Tax Invoice Summary (5 cols on lg, 4 cols on xl) */}
          <div className="lg:col-span-5 xl:col-span-4 space-y-6 lg:sticky lg:top-6">
            <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs space-y-5">
              <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                <Receipt size={18} className="text-emerald-600" />
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Invoice preview</h3>
                  <p className="text-[11px] text-slate-500">Updates as you type</p>
                </div>
              </div>

              {/* What is about to be recorded, before the tax detail */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Total invoice
                    </span>
                    <strong className="block text-2xl font-extrabold leading-tight text-emerald-700">
                      {money(gstBreakdown.totalAmount)}
                    </strong>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                    {gstRate > 0 ? `GST ${gstRate}% included` : 'No GST'}
                  </span>
                </div>

                <div className="mt-3 border-t border-slate-200/80 pt-3">
                  <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Paid by
                  </span>
                  <ul className="space-y-1.5">
                    {waysOfPaying.map((way) => {
                      const Icon = paymentMethodOption(way.method).icon
                      return (
                        <li key={way.key} className="flex items-center justify-between gap-3 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                            <Icon size={14} className="text-slate-500" aria-hidden="true" />
                            {way.method}
                          </span>
                          {splitRows && <span className="font-bold text-slate-900">{money(way.amount)}</span>}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Student</dt>
                  <dd className="min-w-0 truncate text-right font-semibold text-slate-900">
                    {selectedStudent.name}{' '}
                    <span className="font-mono text-slate-500">TAI-{selectedStudent.registerId}</span>
                  </dd>
                </div>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Course</dt>
                  <dd className="min-w-0 truncate text-right font-semibold text-slate-900">{selectedStudent.course}</dd>
                </div>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Instalment</dt>
                  <dd className="text-right font-semibold text-emerald-700">{paymentType || 'Next one (automatic)'}</dd>
                </div>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Date</dt>
                  <dd className="text-right font-semibold text-slate-900">{formatIndiaDate(date || indiaToday())}</dd>
                </div>
                <div className="flex justify-between gap-4 text-slate-600">
                  <dt>Balance</dt>
                  <dd className="text-right font-semibold text-slate-900">
                    {overBalance ? (
                      <span className="text-rose-700">Over by {money(differenceRupees(numAmount, balance))}</span>
                    ) : (
                      <>
                        <span className="mr-1.5 text-slate-400 line-through">{money(balance)}</span>
                        {remainingAfterPayment === 0 ? 'Cleared' : money(remainingAfterPayment)}
                      </>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="rounded-xl border border-slate-200/80">
                <button
                  type="button"
                  aria-expanded={showGst}
                  aria-controls="gst-details"
                  onClick={() => setShowGst((open) => !open)}
                  className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-slate-700"
                >
                  GST details
                  <ChevronDown
                    size={14}
                    className={`text-slate-400 transition-transform ${showGst ? 'rotate-180' : ''}`}
                  />
                </button>
                {showGst && (
                  <div id="gst-details" className="space-y-2 border-t border-slate-200/80 px-3.5 py-3 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Taxable base value</span>
                      <span className="font-medium text-slate-900">{money(gstBreakdown.taxableAmount)}</span>
                    </div>
                    {gstRate > 0 && (
                      <>
                        <div className="flex justify-between text-slate-600">
                          <span>CGST ({gstRate / 2}%)</span>
                          <span className="font-medium text-slate-900">{money(gstBreakdown.cgstAmount)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>SGST ({gstRate / 2}%)</span>
                          <span className="font-medium text-slate-900">{money(gstBreakdown.sgstAmount)}</span>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Compliance Callout */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-500 flex items-start gap-2">
                <ShieldCheck size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                <p>
                  Committing updates student balances, issues an immutable GST invoice, and redirects directly to their
                  profile.
                </p>
              </div>

              {/* Primary Actions */}
              <div className="space-y-2 pt-1">
                <Button
                  type="button"
                  onClick={handleValidateAndReview}
                  disabled={isSubmitting || numAmount <= 0}
                  className="w-full py-2.5 text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CircleDollarSign size={16} />
                  <span>Review & Record Payment</span>
                  <ArrowRight size={14} />
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.back()}
                  disabled={isSubmitting}
                  className="w-full text-xs font-semibold text-slate-600"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION REVIEW MODAL */}
      {showConfirmModal && selectedStudent && (
        <div
          ref={confirmRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header Strip */}
            <div className="h-1.5 w-full bg-emerald-600" />

            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 rounded-xl bg-emerald-50 text-emerald-700 shrink-0 border border-emerald-200">
                  <CircleDollarSign size={22} />
                </div>
                <div>
                  <h3 id="confirm-modal-title" className="text-base font-bold text-slate-900">
                    Confirm Fee Payment Recording
                  </h3>
                  <p className="text-xs text-slate-500">Check the details below before you record this payment.</p>
                </div>
              </div>

              {/* Summary Card */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs mb-4">
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500">Student</span>
                  <span className="font-semibold text-slate-900">
                    {selectedStudent.name}{' '}
                    <span className="font-mono text-slate-500">(TAI-{selectedStudent.registerId})</span>
                  </span>
                </div>

                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500">Course</span>
                  <span className="font-medium text-slate-800">{selectedStudent.course}</span>
                </div>

                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500">Instalment</span>
                  <span className="font-bold text-emerald-700">{paymentType || 'Next instalment (automatic)'}</span>
                </div>

                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500">Payment Amount</span>
                  <span className="text-base font-extrabold text-emerald-700">{money(numAmount)}</span>
                </div>

                {splitRows ? (
                  <div className="pb-2 border-b border-slate-200">
                    <span className="text-slate-500 block mb-1">Paid by</span>
                    <ul className="space-y-1">
                      {splitRows.map((row) => (
                        <li key={row.key} className="flex justify-between items-baseline gap-3">
                          <span className="font-semibold text-slate-800">
                            {row.method}
                            {row.reference.trim() && (
                              <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-500">
                                {row.reference.trim()}
                              </span>
                            )}
                          </span>
                          <span className="font-bold text-slate-900">{money(Number(row.amount))}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                    <span className="text-slate-500">Payment Method</span>
                    <span className="font-semibold text-slate-800">{method}</span>
                  </div>
                )}

                <div className="flex justify-between items-center pt-1 text-slate-600">
                  <span>Balance Impact</span>
                  <span>
                    <span className="line-through text-slate-400 mr-1.5">{money(balance)}</span>
                    <strong className="text-slate-900 font-bold">{money(remainingAfterPayment)}</strong>
                  </span>
                </div>
              </div>

              {formError && (
                <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  {formError}
                </div>
              )}

              {/* Modal Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setShowConfirmModal(false)}
                  className="text-xs font-semibold"
                >
                  Back to Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={handleCommitPayment}
                  className="text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Recording...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} />
                      <span>Confirm & Record {money(numAmount)}</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
