import { useEffect, useState } from 'react'
import { X, AlertCircle } from 'lucide-react'
import type { Course, Student, Role } from '@/lib/types'
import { money } from '@/lib/formatters'
import { calculateGstForRupees, rupeesToPaise } from '@/lib/money'
import { CategoryBadge } from '@/components/CategoryBadge'
import { DEFAULT_SKILL_TAGS } from '@/modules/skills/types'
import type { StudentFormValues } from '@/lib/validation'
import { indiaToday, formatIndiaDate } from '@/lib/dates'
import { can } from '@/lib/auth/permissions'
import { PAYMENT_METHODS } from '@/lib/payment-methods'
import { allInCourseFee } from '@/lib/course-fee'
import { batchEndDate, customBatchEnd, type CustomLengthUnit } from '@/lib/batch-schedule'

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

export function AddStudent({
  courses,
  onClose,
  onSave,
  gstRate = 18,
  role = 'admin',
}: {
  courses?: Course[]
  onClose: () => void
  onSave: (student: StudentFormValues) => void
  gstRate?: number
  role?: Role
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
  // A batch of a different length from its course (same fee): a length from the start date, or an end date.
  const [customEndOn, setCustomEndOn] = useState(false)
  const [endBy, setEndBy] = useState<'length' | 'date'>('length')
  const [lengthAmount, setLengthAmount] = useState('')
  const [lengthUnit, setLengthUnit] = useState<CustomLengthUnit>('days')
  const [endDateInput, setEndDateInput] = useState('')
  const customEnd = !customEndOn
    ? null
    : endBy === 'length'
      ? customBatchEnd(batch, Number(lengthAmount), lengthUnit)
      : endDateInput || null
  const [total, setTotal] = useState(initialFee ? String(initialFee) : '')
  const [paid, setPaid] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<(typeof PAYMENT_METHODS)[number]>('UPI')
  const [error, setError] = useState('')

  // Student demographic and enrollment fields matching reference design
  const [gender, setGender] = useState<'Male' | 'Female' | 'Others'>('Male')
  const [dob, setDob] = useState('')
  const [altPhone, setAltPhone] = useState('')
  const [maritalStatus, setMaritalStatus] = useState('Single')
  const [email, setEmail] = useState('')
  const [country, setCountry] = useState('India')
  const [state, setState] = useState('Tamil Nadu')
  const [city, setCity] = useState('Tuticorin')
  const [area, setArea] = useState('')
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

    onSave({
      name: name.trim(),
      phone: phone.trim(),
      course,
      batch,
      batchStartDate: batch,
      ...(customEnd ? { batchEndDate: customEnd } : {}),
      total: totalNum,
      ...(paidNum > 0 ? { paymentMethod } : {}),
      paid: paidNum,
      gender,
      dob: dob || undefined,
      altPhone: altPhone.trim() || undefined,
      maritalStatus,
      email: email.trim() || undefined,
      country,
      state,
      city,
      area: area.trim() || undefined,
      studentSource,
      comments: comments.trim() || undefined,
      knowledgeTags: selectedTags,
    })
  }

  const selectedCourseObj = courses?.find((c) => c.name === course)
  const isGstInclusive = Boolean(selectedCourseObj?.gstInclusive)

  const enteredTotal = Number(total) || 0
  // The entered fee already includes GST, so the summary takes GST out of it.
  const feeBreakdown = calculateGstForRupees(enteredTotal, gstRate, true)
  const baseFeeNum = feeBreakdown.taxableAmount
  const gstAmount = feeBreakdown.gstAmount
  const grandTotal = feeBreakdown.totalAmount

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-gray-100 w-full max-w-3xl my-6 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0 bg-slate-50/50">
          <div>
            <h2 className="text-xl font-bold text-gray-900 tracking-tight">Register Student</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Fill in student profile, communication channels, location details, and tuition fees.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg transition-colors"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 rounded-md bg-red-50 border border-red-200 text-sm text-red-600 flex items-center gap-2 shrink-0">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form onSubmit={handleSave} className="p-6 space-y-5 overflow-y-auto max-h-[78vh]">
          {/* Row 1: Student Name, Gender, DOB */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="student-name" className="block text-xs font-semibold text-gray-700 mb-1">
                Student Name <span className="text-red-500">*</span>
              </label>
              <input
                id="student-name"
                type="text"
                required
                placeholder="Enter Student Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-2">
                Gender <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-4 pt-1">
                {(['Male', 'Female', 'Others'] as const).map((g) => (
                  <label key={g} className="flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="radio"
                      name="gender"
                      value={g}
                      checked={gender === g}
                      onChange={() => setGender(g)}
                      className="text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                    />
                    <span>{g}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="student-dob" className="block text-xs font-semibold text-gray-700 mb-1">
                Date of Birth
              </label>
              <input
                id="student-dob"
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          {/* Row 2: Mobile Number, Alternate Mobile, Marital Status */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="student-mobile" className="block text-xs font-semibold text-gray-700 mb-1">
                Mobile Number <span className="text-red-500">*</span>
              </label>
              <div className="flex">
                <span className="inline-flex items-center px-2.5 py-2 rounded-l-md border border-r-0 border-gray-300 bg-gray-50 text-gray-500 text-xs font-medium">
                  IN - +91
                </span>
                <input
                  id="student-mobile"
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="Enter Mobile Number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-r-md text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label htmlFor="student-alt-mobile" className="block text-xs font-semibold text-gray-700 mb-1">
                Alternate Mobile Number
              </label>
              <input
                id="student-alt-mobile"
                type="tel"
                maxLength={10}
                placeholder="Enter Alternate Mobile Number"
                value={altPhone}
                onChange={(e) => setAltPhone(e.target.value.replace(/\D/g, ''))}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="student-marital" className="block text-xs font-semibold text-gray-700 mb-1">
                Marital Status
              </label>
              <select
                id="student-marital"
                value={maritalStatus}
                onChange={(e) => setMaritalStatus(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              >
                <option value="Single">Single</option>
                <option value="Married">Married</option>
                <option value="Unspecified">Unspecified</option>
              </select>
            </div>
          </div>

          {/* Row 3: Email, Country, State */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="student-email" className="block text-xs font-semibold text-gray-700 mb-1">
                Email ID
              </label>
              <input
                id="student-email"
                type="email"
                placeholder="Enter E-Mail ID"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="student-country" className="block text-xs font-semibold text-gray-700 mb-1">
                Country
              </label>
              <select
                id="student-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              >
                <option value="India">India</option>
                <option value="Singapore">Singapore</option>
                <option value="Malaysia">Malaysia</option>
                <option value="UAE">UAE</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="student-state" className="block text-xs font-semibold text-gray-700 mb-1">
                State
              </label>
              <select
                id="student-state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              >
                <option value="Tamil Nadu">Tamil Nadu</option>
                <option value="Kerala">Kerala</option>
                <option value="Karnataka">Karnataka</option>
                <option value="Andhra Pradesh">Andhra Pradesh</option>
                <option value="Telangana">Telangana</option>
                <option value="Maharashtra">Maharashtra</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          {/* Row 4: City, Area / Street, Student Source */}
          <div className={`grid grid-cols-1 ${!setsFees ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-4`}>
            <div>
              <label htmlFor="student-city" className="block text-xs font-semibold text-gray-700 mb-1">
                City
              </label>
              <select
                id="student-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="student-area" className="block text-xs font-semibold text-gray-700 mb-1">
                Area / Street
              </label>
              <input
                id="student-area"
                type="text"
                placeholder="Enter Area / Street"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              />
            </div>

            {setsFees && (
              <div>
                <label htmlFor="student-source" className="block text-xs font-semibold text-gray-700 mb-1">
                  Student Source <span className="text-red-500">*</span>
                </label>
                <select
                  id="student-source"
                  value={studentSource}
                  onChange={(e) => setStudentSource(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                >
                  {STUDENT_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Row 5: Counselor Comments / Remarks */}
          <div>
            <label htmlFor="student-comments" className="block text-xs font-semibold text-gray-700 mb-1">
              Comments / Remarks
            </label>
            <textarea
              id="student-comments"
              rows={2}
              placeholder="Enter counselor notes, special requirements, or student background..."
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors resize-none"
            />
          </div>

          {/* Row 6: Course & Batch */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
            <div>
              <label htmlFor="student-course" className="block text-xs font-semibold text-gray-700 mb-1">
                Course <span className="text-red-500">*</span>
              </label>
              <select
                id="student-course"
                value={course}
                onChange={(e) => handleCourseChange(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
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
              {(() => {
                const selectedObj = courses?.find((c) => c.name === course)
                if (!selectedObj) return null
                return (
                  <div className="mt-2 p-2 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      {selectedObj.categoryName && <CategoryBadge categoryName={selectedObj.categoryName} />}
                      <span className="text-slate-600">
                        Duration: <strong className="text-slate-800">{selectedObj.duration}</strong>
                      </span>
                    </div>
                    {setsFees && (
                      <div className="text-slate-600">
                        Standard Fee: <strong className="text-slate-900">{money(selectedObj.fee)}</strong>
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            <div>
              <label htmlFor="student-batch" className="block text-xs font-semibold text-gray-700 mb-1">
                Batch Start Date <span className="text-red-500">*</span>
              </label>
              <input
                id="student-batch"
                type="date"
                required
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              />
              {(() => {
                const duration = selectedCourseObj?.duration
                const standardEnd = batchEndDate(batch, duration)
                return (
                  <div className="mt-2 space-y-2 text-xs" data-testid="batch-end-section">
                    {!customEndOn ? (
                      <p className="text-slate-600" data-testid="estimated-batch-end">
                        {standardEnd ? (
                          <>
                            Estimated end date:{' '}
                            <strong className="text-slate-800">{formatIndiaDate(standardEnd)}</strong>{' '}
                            <span className="text-slate-500">({duration} from the start date)</span>
                          </>
                        ) : (
                          <span className="text-slate-500">
                            The end date is worked out from the start date once the course length is known.
                          </span>
                        )}{' '}
                        <button
                          type="button"
                          onClick={() => setCustomEndOn(true)}
                          className="font-semibold text-blue-700 hover:underline cursor-pointer"
                        >
                          Custom end date
                        </button>
                      </p>
                    ) : (
                      <div
                        className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2"
                        data-testid="custom-batch-end"
                      >
                        <p className="font-semibold text-slate-700">Custom end date</p>
                        <p className="text-slate-500">
                          For a batch that runs shorter or longer than the course. The fee stays the course fee.
                        </p>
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
                            className="w-20 px-2 py-1.5 border border-gray-300 rounded-md text-sm bg-white"
                          />
                          <select
                            aria-label="Length unit"
                            value={lengthUnit}
                            onChange={(e) => {
                              setEndBy('length')
                              setLengthUnit(e.target.value as CustomLengthUnit)
                            }}
                            className="px-2 py-1.5 border border-gray-300 rounded-md text-sm bg-white"
                          >
                            <option value="days">days</option>
                            <option value="weeks">weeks</option>
                            <option value="months">months</option>
                          </select>
                          <span className="text-slate-500">or ends on</span>
                          <input
                            type="date"
                            aria-label="Custom end date"
                            min={batch}
                            value={endBy === 'date' ? endDateInput : (customEnd ?? '')}
                            onChange={(e) => {
                              setEndBy('date')
                              setEndDateInput(e.target.value)
                            }}
                            className="px-2 py-1.5 border border-gray-300 rounded-md text-sm bg-white"
                          />
                        </div>
                        <p className="text-slate-600" data-testid="custom-end-result">
                          {customEnd ? (
                            <>
                              Ends <strong className="text-slate-800">{formatIndiaDate(customEnd)}</strong>
                              {standardEnd && customEnd !== standardEnd && (
                                <span className="text-slate-500">
                                  {' '}
                                  (the course would end {formatIndiaDate(standardEnd)})
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-500">Enter a length or pick a date.</span>
                          )}{' '}
                          <button
                            type="button"
                            onClick={() => setCustomEndOn(false)}
                            className="font-semibold text-blue-700 hover:underline cursor-pointer"
                          >
                            Use the course length
                          </button>
                        </p>
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>
          </div>

          {/* Row 7: Student Knowledge Tags */}
          <div>
            <div className="mb-2">
              <label className="block text-xs font-semibold text-gray-700">Knowledge / Skill Tags</label>
            </div>

            {/* Split neatly into 2 lines with even count per line */}
            {(() => {
              const half = Math.max(1, Math.ceil(availableSkills.length / 2))
              const line1 = availableSkills.slice(0, half)
              const line2 = availableSkills.slice(half)

              const renderTag = (tag: string) => {
                const active = selectedTags.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`flex-1 min-w-[70px] text-xs px-2.5 py-1.5 rounded-lg transition-all border text-center flex items-center justify-center font-medium ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-semibold'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50 hover:border-gray-300'
                    }`}
                  >
                    <span className="truncate">{tag}</span>
                    {active && <span className="ml-1 text-white font-bold">✓</span>}
                  </button>
                )
              }

              return (
                <div className="space-y-2">
                  <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">{line1.map(renderTag)}</div>
                  <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">{line2.map(renderTag)}</div>
                </div>
              )
            })()}
          </div>

          {/* Row 8: Tuition Fee & Initial Payment (Admin Only) */}
          {setsFees && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="student-total" className="block text-xs font-semibold text-gray-700">
                      Tuition Fee (₹) <span className="text-red-500">*</span>
                    </label>
                    {selectedCourseObj && (
                      <span
                        className={`text-[11px] font-medium px-1.5 py-0.5 rounded ${
                          isGstInclusive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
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
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  />
                  <span className="text-[11px] text-gray-400 mt-0.5 block">
                    {isGstInclusive || !selectedCourseObj
                      ? 'Total fee, GST included'
                      : `Course fee ${money(selectedCourseObj.fee)} + ${gstRate}% GST`}
                  </span>
                </div>

                <div>
                  <label htmlFor="student-paid" className="block text-xs font-semibold text-gray-700 mb-1">
                    Initial Payment (₹)
                  </label>
                  <input
                    id="student-paid"
                    type="number"
                    min="0"
                    placeholder="e.g. 20000"
                    value={paid}
                    onChange={(e) => setPaid(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  />
                  <span className="text-[11px] text-gray-400 mt-0.5 block">Generates invoice immediately</span>
                  {Number(paid) > 0 && (
                    <label className="block mt-2 text-xs font-semibold text-gray-700">
                      Paid by
                      <select
                        id="student-payment-method"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as (typeof PAYMENT_METHODS)[number])}
                        className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>

              {/* Fee Breakdown Preview */}
              {enteredTotal > 0 && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5 text-gray-700">
                  <div className="font-semibold text-gray-900 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      Fee Summary
                      <span className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-emerald-100 text-emerald-800">
                        GST included
                      </span>
                    </span>
                    <span className="text-slate-500 font-normal">
                      {gstRate > 0 ? `GST @ ${gstRate}% (${gstRate / 2}% CGST + ${gstRate / 2}% SGST)` : 'GST Disabled'}
                    </span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>Base Course Fee (Taxable):</span>
                    <span className="font-medium text-gray-900">{money(baseFeeNum)}</span>
                  </div>
                  {gstRate > 0 && (
                    <div className="flex justify-between text-gray-600">
                      <span>{`Included GST (${gstRate}%):`}</span>
                      <span className="font-medium text-gray-900">{money(gstAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-bold text-gray-900">
                    <span>Total Payable:</span>
                    <span className={isGstInclusive ? 'text-emerald-700 font-bold' : 'text-blue-600 font-bold'}>
                      {money(grandTotal)}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 px-5 py-2 rounded-md font-medium text-sm transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="bg-slate-900 text-white hover:bg-slate-800 px-6 py-2 rounded-md font-medium text-sm transition-colors shadow-sm"
            >
              Register Student
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
