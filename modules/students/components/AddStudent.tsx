import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AlertCircle, CalendarDays, Check } from 'lucide-react'
import type { Course, Role } from '@/lib/types'
import { money } from '@/lib/formatters'
import { calculateGstForRupees, rupeesToPaise } from '@/lib/money'
import { CategoryBadge } from '@/components/CategoryBadge'
import { DEFAULT_SKILL_TAGS } from '@/modules/skills/types'
import { latestBatchStartDate, type StudentFormValues } from '@/lib/validation'
import { indiaToday, formatIndiaDate } from '@/lib/dates'
import { can } from '@/lib/auth/permissions'
import { PAYMENT_METHODS } from '@/lib/payment-methods'
import { balanceLast, splitParts, splitSummary, startSplit, type SplitRow } from '@/lib/payment-split'
import { PaymentWaysSwitch, SplitPaymentRows } from '@/modules/payments/components/SplitPaymentRows'
import { allInCourseFee } from '@/lib/course-fee'
import {
  DEFAULT_CLASS_DAYS,
  batchEndDate,
  closedDaysOf,
  customBatchEnd,
  formatClassDays,
  isClassDay,
  weekdayName,
  type CustomLengthUnit,
} from '@/lib/batch-schedule'
import { ClassDaysPicker } from './ClassDaysPicker'

const DEFAULT_COURSE_OPTIONS = [
  'Professional Course',
  'ThoorigAI Course - Internship',
  'Crash Course (1.5 Months)',
  'Slash Course (1 Month)',
  'Full Stack Development',
  'Data Science & AI',
  'UI/UX Design Masterclass',
]

const STUDENT_SOURCES = [
  'Walk-in',
  'Website',
  'Social Media',
  'Reference',
  'Call / WhatsApp',
  'Campus Drive',
  'Google Search',
  'Poster / Banner',
  'Other',
]

const CITIES = ['Tuticorin', 'Tirunelveli', 'Madurai', 'Chennai', 'Coimbatore', 'Trichy', 'Salem', 'Nagercoil', 'Other']

const CONTROL =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-[var(--g1)] focus:outline-none focus:ring-4 focus:ring-[color-mix(in_srgb,var(--g1)_14%,transparent)]'

const LINK_BUTTON = 'cursor-pointer font-semibold text-[var(--g1b)] hover:underline'

/** One labelled field. `htmlFor` ties the label to its control. */
function Field({
  label,
  htmlFor,
  required,
  hint,
  className = '',
  children,
}: {
  label: string
  htmlFor: string
  required?: boolean
  hint?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-semibold text-slate-700">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </div>
  )
}

/** A numbered card of the registration form. */
function Section({
  step,
  title,
  description,
  children,
}: {
  step: number
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--g1)] text-xs font-bold text-white"
        >
          {step}
        </span>
        <div>
          <h2 className="text-base font-bold leading-tight text-slate-900">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{description}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

/** The text box that opens when a list is set to "Other". */
function OtherInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <input
      type="text"
      aria-label={label}
      placeholder={label}
      maxLength={100}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${CONTROL} mt-2`}
    />
  )
}

/** The listed choice, or what was typed for "Other" ("Other" itself when the box is left blank). */
const chosen = (choice: string, typed: string) => (choice === 'Other' ? typed.trim() || choice : choice)

export function AddStudent({
  courses,
  onClose,
  onSave,
  gstRate = 18,
  role = 'admin',
  closedDays,
}: {
  courses?: Course[]
  onClose: () => void
  onSave: (student: StudentFormValues) => void
  gstRate?: number
  role?: Role
  /** The days the calendar closes student classes (YYYY-MM-DD): the end date skips them. */
  closedDays?: string[]
}) {
  // Admins and moderators set the fee and can take a first payment; staff enrol at the course fee.
  const setsFees = can(role, 'payments', 'create')
  const courseList = courses && courses.length > 0 ? courses.map((c) => c.name) : DEFAULT_COURSE_OPTIONS
  const initialCourse = courseList[0]
  // A student's fee is what they pay, GST included: a course priced before GST adds it here, so a
  // later payment of the remaining balance never has GST added on top of it.
  const allInFee = (match?: Course) => (match ? allInCourseFee(match, gstRate) : undefined)
  const initialFee = allInFee(courses?.find((c) => c.name === initialCourse))

  // Core fields
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [course, setCourse] = useState(initialCourse)
  const [batch, setBatch] = useState(indiaToday())
  // The weekdays the student attends: the end date counts back to the last of them.
  const [classDays, setClassDays] = useState<number[]>([...DEFAULT_CLASS_DAYS])
  const closed = useMemo(() => closedDaysOf(closedDays), [closedDays])
  // A batch of a different length from its course (same fee): a length from the start date, or an end date.
  const [customEndOn, setCustomEndOn] = useState(false)
  const [endBy, setEndBy] = useState<'length' | 'date'>('length')
  const [lengthAmount, setLengthAmount] = useState('')
  const [lengthUnit, setLengthUnit] = useState<CustomLengthUnit>('days')
  const [endDateInput, setEndDateInput] = useState('')
  const customEnd = !customEndOn
    ? null
    : endBy === 'length'
      ? customBatchEnd(batch, Number(lengthAmount), lengthUnit, classDays, closed)
      : endDateInput || null
  const [total, setTotal] = useState(initialFee ? String(initialFee) : '')
  const [paid, setPaid] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<(typeof PAYMENT_METHODS)[number]>('UPI')
  // Set when the first payment was made in more than one way (part cash, part UPI): still one invoice.
  const [splitRows, setSplitRows] = useState<SplitRow[] | null>(null)
  const changePaid = (text: string) => {
    setPaid(text)
    setSplitRows((rows) => (rows ? balanceLast(rows, Number(text) || 0) : rows))
  }
  const [error, setError] = useState('')

  // Student demographic and enrollment fields
  const [gender, setGender] = useState<'Male' | 'Female' | 'Others'>('Male')
  const [dob, setDob] = useState('')
  const [altPhone, setAltPhone] = useState('')
  const [maritalStatus, setMaritalStatus] = useState('Single')
  const [email, setEmail] = useState('')
  const [country, setCountry] = useState('India')
  const [state, setState] = useState('Tamil Nadu')
  const [city, setCity] = useState('Tuticorin')
  const [area, setArea] = useState('')
  const [otherCountry, setOtherCountry] = useState('')
  const [otherState, setOtherState] = useState('')
  const [otherCity, setOtherCity] = useState('')
  const [studentSource, setStudentSource] = useState('Walk-in')
  const [comments, setComments] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [availableSkills, setAvailableSkills] = useState<string[]>(DEFAULT_SKILL_TAGS)

  useEffect(() => {
    fetch('/api/skills')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { data?: Array<{ name?: unknown }> } | null) => {
        if (json?.data && Array.isArray(json.data) && json.data.length > 0) {
          setAvailableSkills(json.data.map((s) => String(s.name)))
        }
      })
      .catch(() => {})
  }, [])

  const handleCourseChange = (selectedCourseName: string) => {
    setCourse(selectedCourseName)
    const match = courses?.find((c) => c.name === selectedCourseName)
    const fee = allInFee(match)
    if (fee) {
      setTotal(String(fee))
    }
  }

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))
  }

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!name.trim()) {
      setError('Please enter the student name.')
      return
    }
    if (!phone.trim() || phone.trim().length < 10) {
      setError('Please enter a valid 10-digit mobile number.')
      return
    }
    if (/^0+$/.test(phone.trim())) {
      setError('Please enter a real mobile number, not all zeros.')
      return
    }
    if (batch > latestBatchStartDate()) {
      setError('The batch start date is more than a year ahead. Check the year.')
      return
    }
    if (customEndOn) {
      if (!customEnd) {
        setError('Enter how long this batch runs, or pick its end date.')
        return
      }
      if (customEnd < batch) {
        setError('The end date cannot be before the batch start date.')
        return
      }
    }
    const isStaff = !setsFees
    // Staff do not see or set fees: the database enrols at the course fee.
    const totalNum = isStaff ? 0 : Number(total)
    const paidNum = isStaff ? 0 : Number(paid || 0)

    if (!isStaff) {
      if (isNaN(totalNum) || totalNum <= 0) {
        setError('Please specify valid base course tuition fees.')
        return
      }
      if (!Number.isFinite(paidNum) || paidNum < 0) {
        setError('Initial payment cannot exceed base course tuition fees.')
        return
      }
      const totalPaise = rupeesToPaise(totalNum)
      const paidPaise = rupeesToPaise(paidNum)
      if (paidPaise > totalPaise) {
        setError('Initial payment cannot exceed base course tuition fees.')
        return
      }
    }
    // Several ways of paying only mean something with a payment to split.
    const split = paidNum > 0 ? splitRows : null
    const splitProblem = split ? splitSummary(split, paidNum).error : null
    if (splitProblem) {
      setError(splitProblem)
      return
    }

    setError('')
    onSave({
      name: name.trim(),
      phone: phone.trim(),
      course,
      batch,
      batchStartDate: batch,
      ...(customEnd ? { batchEndDate: customEnd } : {}),
      classDays,
      total: totalNum,
      ...(split ? { paymentParts: splitParts(split) } : paidNum > 0 ? { paymentMethod } : {}),
      paid: paidNum,
      gender,
      dob: dob || undefined,
      altPhone: altPhone.trim() || undefined,
      maritalStatus,
      email: email.trim() || undefined,
      country: chosen(country, otherCountry),
      state: chosen(state, otherState),
      city: chosen(city, otherCity),
      area: area.trim() || undefined,
      studentSource,
      comments: comments.trim() || undefined,
      knowledgeTags: selectedTags,
    })
  }

  const selectedCourseObj = courses?.find((c) => c.name === course)
  const isGstInclusive = Boolean(selectedCourseObj?.gstInclusive)
  const duration = selectedCourseObj?.duration
  // The end date counts back to the last class day; `calendarEnd` is where the course length lands before that.
  const standardEnd = batchEndDate(batch, duration, classDays, closed)
  const calendarEnd = batchEndDate(batch, duration)
  const finalEnd = customEndOn ? customEnd : standardEnd
  // Why the date moved back: the length lands on a day the student does not attend, or on a day classes are closed.
  const endMovedBecause =
    calendarEnd && standardEnd && calendarEnd !== standardEnd
      ? `${formatIndiaDate(calendarEnd)} is ${
          isClassDay(calendarEnd, classDays) ? 'a day classes are closed' : `a ${weekdayName(calendarEnd)}`
        }, so it moves back to the last class day${
          !isClassDay(calendarEnd, classDays) && [...closed].some((day) => day > standardEnd && day <= calendarEnd)
            ? ', skipping the days classes are closed'
            : ''
        }`
      : ''

  const enteredTotal = Number(total) || 0
  // The entered fee already includes GST, so the summary takes GST out of it.
  const feeBreakdown = calculateGstForRupees(enteredTotal, gstRate, true)
  const baseFeeNum = feeBreakdown.taxableAmount
  const gstAmount = feeBreakdown.gstAmount
  const grandTotal = feeBreakdown.totalAmount

  // Skill tags in rows of at most five, with the tags shared out evenly between the rows.
  const skillRowCount = Math.max(1, Math.ceil(availableSkills.length / 5))
  const skillRows: string[][] = []
  for (let i = 0, start = 0; i < skillRowCount; i += 1) {
    const size =
      Math.floor(availableSkills.length / skillRowCount) + (i < availableSkills.length % skillRowCount ? 1 : 0)
    skillRows.push(availableSkills.slice(start, start + size))
    start += size
  }

  const dateWithDay = (iso: string) => (
    <>
      <strong className="text-slate-800">{formatIndiaDate(iso)}</strong>{' '}
      <span className="text-slate-500">({weekdayName(iso)})</span>
    </>
  )

  return (
    <form onSubmit={handleSave} className="mx-auto w-full max-w-6xl">
      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-6">
          {/* 1. Student */}
          <Section step={1} title="Student" description="Who is joining, and how to reach them.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Student Name" htmlFor="student-name" required>
                <input
                  id="student-name"
                  type="text"
                  required
                  placeholder="Enter Student Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={CONTROL}
                />
              </Field>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Gender <span className="text-red-500">*</span>
                </span>
                <div role="radiogroup" aria-label="Gender" className="flex gap-2">
                  {(['Male', 'Female', 'Others'] as const).map((g) => (
                    <label
                      key={g}
                      className="flex min-w-0 flex-1 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 has-checked:border-[var(--g1)] has-checked:bg-[var(--g4)] has-checked:text-[var(--g1b)] dark:has-checked:text-emerald-300 has-focus-visible:ring-4 has-focus-visible:ring-[color-mix(in_srgb,var(--g1)_14%,transparent)]"
                    >
                      <input
                        type="radio"
                        name="gender"
                        value={g}
                        checked={gender === g}
                        onChange={() => setGender(g)}
                        className="sr-only"
                      />
                      {g}
                    </label>
                  ))}
                </div>
              </div>

              <Field label="Mobile Number" htmlFor="student-mobile" required>
                <div className="flex">
                  <span className="inline-flex items-center rounded-l-xl border border-r-0 border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-500">
                    +91
                  </span>
                  <input
                    id="student-mobile"
                    type="tel"
                    required
                    maxLength={10}
                    placeholder="10-digit mobile number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    className={`${CONTROL} rounded-l-none`}
                  />
                </div>
              </Field>

              <Field label="Alternate Mobile Number" htmlFor="student-alt-mobile">
                <input
                  id="student-alt-mobile"
                  type="tel"
                  maxLength={10}
                  placeholder="Optional"
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value.replace(/\D/g, ''))}
                  className={CONTROL}
                />
              </Field>

              <Field label="Email ID" htmlFor="student-email" className="md:col-span-2">
                <input
                  id="student-email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={CONTROL}
                />
              </Field>

              <Field label="Date of Birth" htmlFor="student-dob">
                <input
                  id="student-dob"
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className={CONTROL}
                />
              </Field>
              <Field label="Marital Status" htmlFor="student-marital">
                <select
                  id="student-marital"
                  value={maritalStatus}
                  onChange={(e) => setMaritalStatus(e.target.value)}
                  className={CONTROL}
                >
                  <option value="Unspecified">Unspecified</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Separated">Separated</option>
                  <option value="Divorced">Divorced</option>
                  <option value="Widowed">Widowed</option>
                </select>
              </Field>
            </div>
          </Section>

          {/* 2. Location */}
          <Section step={2} title="Location" description="Where the student lives and how they found the academy.">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Country" htmlFor="student-country">
                <select
                  id="student-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className={CONTROL}
                >
                  <option value="India">India</option>
                  <option value="Singapore">Singapore</option>
                  <option value="Malaysia">Malaysia</option>
                  <option value="UAE">UAE</option>
                  <option value="Other">Other</option>
                </select>
                {country === 'Other' && (
                  <OtherInput label="Country name" value={otherCountry} onChange={setOtherCountry} />
                )}
              </Field>

              <Field label="State" htmlFor="student-state">
                <select id="student-state" value={state} onChange={(e) => setState(e.target.value)} className={CONTROL}>
                  <option value="Tamil Nadu">Tamil Nadu</option>
                  <option value="Kerala">Kerala</option>
                  <option value="Karnataka">Karnataka</option>
                  <option value="Andhra Pradesh">Andhra Pradesh</option>
                  <option value="Telangana">Telangana</option>
                  <option value="Maharashtra">Maharashtra</option>
                  <option value="Other">Other</option>
                </select>
                {state === 'Other' && <OtherInput label="State name" value={otherState} onChange={setOtherState} />}
              </Field>

              <Field label="City" htmlFor="student-city">
                <select id="student-city" value={city} onChange={(e) => setCity(e.target.value)} className={CONTROL}>
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {city === 'Other' && <OtherInput label="City or town name" value={otherCity} onChange={setOtherCity} />}
              </Field>

              <Field label="Area / Street" htmlFor="student-area">
                <input
                  id="student-area"
                  type="text"
                  placeholder="Area or street"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className={CONTROL}
                />
              </Field>

              {setsFees && (
                <Field label="Student Source" htmlFor="student-source" required className="md:col-span-2">
                  <select
                    id="student-source"
                    value={studentSource}
                    onChange={(e) => setStudentSource(e.target.value)}
                    className={CONTROL}
                  >
                    {STUDENT_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>
          </Section>

          {/* 3. Course and schedule */}
          <Section
            step={3}
            title="Course & schedule"
            description="The course, when it starts, which days the student attends, and when it should end."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Course" htmlFor="student-course" required>
                <select
                  id="student-course"
                  value={course}
                  onChange={(e) => handleCourseChange(e.target.value)}
                  className={CONTROL}
                >
                  {courses && courses.some((c) => c.categoryName)
                    ? Object.entries(
                        courses.reduce<Record<string, Course[]>>((acc, c) => {
                          const group = c.categoryName || 'Other Courses'
                          if (!acc[group]) acc[group] = []
                          acc[group].push(c)
                          return acc
                        }, {}),
                      ).map(([groupName, groupCourses]) => (
                        <optgroup key={groupName} label={groupName}>
                          {groupCourses.map((c) => (
                            <option key={c.id || c.name} value={c.name}>
                              {c.name} {c.duration ? `(${c.duration})` : ''}
                            </option>
                          ))}
                        </optgroup>
                      ))
                    : courseList.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                </select>
                {selectedCourseObj && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    {selectedCourseObj.categoryName && <CategoryBadge categoryName={selectedCourseObj.categoryName} />}
                    <span>
                      Duration: <strong className="text-slate-800">{selectedCourseObj.duration}</strong>
                    </span>
                    {setsFees && (
                      <span>
                        Standard fee: <strong className="text-slate-800">{money(selectedCourseObj.fee)}</strong>
                      </span>
                    )}
                  </div>
                )}
              </Field>

              <Field label="Batch Start Date" htmlFor="student-batch" required>
                <input
                  id="student-batch"
                  type="date"
                  required
                  value={batch}
                  max={latestBatchStartDate()}
                  onChange={(e) => setBatch(e.target.value)}
                  className={CONTROL}
                />
              </Field>
            </div>

            <div className="mt-5">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Class days</span>
              <ClassDaysPicker value={classDays} onChange={setClassDays} />
              <p className="mt-2 text-[11px] text-slate-500">
                Courses run Monday to Friday. Choose Saturday as well for an internship that meets on Saturdays. The end
                date counts back to the last class day.
              </p>
            </div>

            <div
              className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm"
              data-testid="batch-end-section"
            >
              {!customEndOn ? (
                <div className="flex items-start gap-3">
                  <CalendarDays size={18} className="mt-0.5 shrink-0 text-[var(--g1)]" aria-hidden="true" />
                  <p className="text-slate-600" data-testid="estimated-batch-end">
                    {standardEnd ? (
                      <>
                        Estimated end date: {dateWithDay(standardEnd)}{' '}
                        <span className="text-slate-500">
                          ({duration} from the start date
                          {endMovedBecause ? `; ${endMovedBecause}` : ''})
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-500">
                        The end date is worked out from the start date once the course length is known.
                      </span>
                    )}{' '}
                    <button type="button" onClick={() => setCustomEndOn(true)} className={LINK_BUTTON}>
                      Custom end date
                    </button>
                  </p>
                </div>
              ) : (
                <div className="space-y-3" data-testid="custom-batch-end">
                  <div>
                    <p className="font-semibold text-slate-800">Custom end date</p>
                    <p className="text-xs text-slate-500">
                      For a batch that runs shorter or longer than the course. The fee stays the course fee.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      step={1}
                      inputMode="numeric"
                      aria-label="Custom length"
                      placeholder="e.g. 20"
                      value={lengthAmount}
                      onChange={(e) => {
                        setEndBy('length')
                        setLengthAmount(e.target.value)
                      }}
                      className={`${CONTROL} w-24`}
                    />
                    <select
                      aria-label="Length unit"
                      value={lengthUnit}
                      onChange={(e) => {
                        setEndBy('length')
                        setLengthUnit(e.target.value as CustomLengthUnit)
                      }}
                      className={`${CONTROL} w-28`}
                    >
                      <option value="days">days</option>
                      <option value="weeks">weeks</option>
                      <option value="months">months</option>
                    </select>
                    <span className="text-xs text-slate-500">or ends on</span>
                    <input
                      type="date"
                      aria-label="Custom end date"
                      min={batch}
                      value={endBy === 'date' ? endDateInput : (customEnd ?? '')}
                      onChange={(e) => {
                        setEndBy('date')
                        setEndDateInput(e.target.value)
                      }}
                      className={`${CONTROL} w-44`}
                    />
                  </div>
                  <p className="text-slate-600" data-testid="custom-end-result">
                    {customEnd ? (
                      <>
                        Ends <strong className="text-slate-800">{formatIndiaDate(customEnd)}</strong>{' '}
                        <span className="text-slate-500">({weekdayName(customEnd)})</span>
                        {standardEnd && customEnd !== standardEnd && (
                          <span className="text-slate-500"> — the course would end {formatIndiaDate(standardEnd)}</span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-500">Enter a length or pick a date.</span>
                    )}{' '}
                    <button type="button" onClick={() => setCustomEndOn(false)} className={LINK_BUTTON}>
                      Use the course length
                    </button>
                  </p>
                </div>
              )}
            </div>
          </Section>

          {/* 4. Skills and notes */}
          <Section
            step={4}
            title="Skills & notes"
            description="What the student already knows, and anything the team should remember."
          >
            <div>
              <span className="mb-2 block text-xs font-semibold text-slate-700">Knowledge / Skill Tags</span>
              {/* Balanced rows (13 tags show as 5 + 4 + 4, not 5 + 5 + 3) with every chip stretching to fill its row. */}
              <div className="space-y-2">
                {skillRows.map((row, rowIndex) => (
                  <div key={rowIndex} className="flex flex-wrap gap-2">
                    {row.map((tag) => {
                      const active = selectedTags.includes(tag)
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          aria-pressed={active}
                          className={`inline-flex min-w-[6.5rem] flex-1 items-center justify-center gap-1 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[var(--g1)] bg-[var(--g1)] text-white shadow-sm'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {tag}
                          {active && <Check size={12} aria-hidden="true" />}
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>

            <Field label="Comments / Remarks" htmlFor="student-comments" className="mt-5">
              <textarea
                id="student-comments"
                rows={3}
                placeholder="Counsellor notes, special requirements or background…"
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                className={`${CONTROL} resize-none`}
              />
            </Field>
          </Section>
        </div>

        {/* Summary, fees and the save buttons stay in view while the form scrolls */}
        <aside className="space-y-4 xl:sticky xl:top-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Enrolment</h2>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Course</dt>
                <dd className="text-right font-semibold text-slate-800">{course}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Starts</dt>
                <dd className="text-right font-semibold text-slate-800">{batch ? formatIndiaDate(batch) : '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Classes</dt>
                <dd className="text-right font-semibold text-slate-800">{formatClassDays(classDays)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Ends</dt>
                <dd className="text-right font-semibold text-slate-800">
                  {finalEnd ? `${formatIndiaDate(finalEnd)} (${weekdayName(finalEnd)})` : 'Not known yet'}
                </dd>
              </div>
            </dl>
          </div>

          {setsFees && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">Fees</h2>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="student-total" className="block text-xs font-semibold text-slate-700">
                    Tuition Fee (₹) <span className="text-red-500">*</span>
                  </label>
                  {selectedCourseObj && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                        isGstInclusive ? 'text-[var(--g1b)]' : 'text-amber-700'
                      }`}
                    >
                      {isGstInclusive ? 'GST Inclusive' : 'GST Exclusive'}
                    </span>
                  )}
                </div>
                <input
                  id="student-total"
                  type="number"
                  min="0"
                  required
                  placeholder="e.g. 42000"
                  value={total}
                  onChange={(e) => setTotal(e.target.value)}
                  className={CONTROL}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  {isGstInclusive || !selectedCourseObj
                    ? 'Total fee, GST included'
                    : `Course fee ${money(selectedCourseObj.fee)} + ${gstRate}% GST`}
                </p>
              </div>

              <div>
                <label htmlFor="student-paid" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Initial Payment (₹)
                </label>
                <input
                  id="student-paid"
                  type="number"
                  min="0"
                  placeholder="e.g. 20000"
                  value={paid}
                  onChange={(e) => changePaid(e.target.value)}
                  className={CONTROL}
                />
                <p className="mt-1 text-[11px] text-slate-500">Generates invoice immediately</p>
                {Number(paid) > 0 && (
                  <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                      <span className="text-xs font-semibold text-slate-700">Payment method</span>
                      <PaymentWaysSwitch
                        split={splitRows !== null}
                        onChange={(on) => setSplitRows(on ? startSplit(Number(paid), paymentMethod) : null)}
                      />
                    </div>
                    {splitRows ? (
                      <SplitPaymentRows
                        rows={splitRows}
                        total={Number(paid)}
                        onChange={setSplitRows}
                        idPrefix="student-split"
                      />
                    ) : (
                      <select
                        id="student-payment-method"
                        aria-label="Paid by"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as (typeof PAYMENT_METHODS)[number])}
                        className={`${CONTROL} font-normal`}
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </div>

              {enteredTotal > 0 && (
                <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <div className="flex items-center justify-between font-semibold text-slate-900">
                    <span className="flex items-center gap-1.5">
                      Fee Summary
                      <span className="text-[11px] font-medium text-[var(--g1b)]">GST included</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {gstRate > 0 ? `GST @ ${gstRate}% (${gstRate / 2}% CGST + ${gstRate / 2}% SGST)` : 'GST Disabled'}
                  </p>
                  <div className="flex justify-between text-slate-600">
                    <span>Base Course Fee (Taxable):</span>
                    <span className="font-medium text-slate-900">{money(baseFeeNum)}</span>
                  </div>
                  {gstRate > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>{`Included GST (${gstRate}%):`}</span>
                      <span className="font-medium text-slate-900">{money(gstAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
                    <span>Total Payable:</span>
                    <span className={isGstInclusive ? 'text-[var(--g1b)]' : 'text-slate-900'}>{money(grandTotal)}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <button type="submit" className="btn-primary w-full">
              Register Student
            </button>
            <button type="button" onClick={onClose} className="btn-secondary w-full">
              Cancel
            </button>
          </div>
        </aside>
      </div>
    </form>
  )
}
