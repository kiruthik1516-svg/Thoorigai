export type Role = 'admin' | 'moderator' | 'staff' | 'pending'

export type GstSettings = {
  rate: number
  gstin: string | null
  enabled: boolean
}

export type BrandSettings = {
  displayName: string
  legalName: string
  shortName: string
  tagline: string
  supportEmail: string
  websiteUrl: string
  verifyBaseUrl: string
  invoicePrefix: string
}

export type CourseCategory = {
  id: string
  name: string
  duration: string
  createdAt?: string
  updatedAt?: string
  courseCount?: number
}

export type Course = {
  id: string
  name: string
  /** Rupees at the API/UI boundary; the database stores integer paise. */
  fee: number
  duration: string
  description?: string
  gstInclusive?: boolean
  categoryId?: string | null
  categoryName?: string | null
  createdAt?: string
  updatedAt?: string
}

export type StudentStatus = 'Fully Paid' | 'Pending'

export type Student = {
  /** Internal UUID-style row id from the database */
  id?: string
  /** Business-facing student register id (human-usable number) */
  registerId: number
  name: string
  course: string
  /** The batch or track the student is on (free text, e.g. "Full Stack - Python"). */
  batch: string
  /** The day the batch starts, YYYY-MM-DD. */
  batchStartDate?: string
  /** When the batch ends: from the start date and course length, or set by hand. Absent when the length is unknown. */
  batchEndDate?: string
  /** The weekdays the student attends, 1 = Monday … 7 = Sunday (Monday–Friday unless set at enrolment). */
  classDays?: number[]
  /** Rupees at the API/UI boundary; the database stores integer paise. */
  total: number
  /** Rupees at the API/UI boundary; the database stores integer paise. */
  paid: number
  phone: string
  status: StudentStatus
  gender?: 'Male' | 'Female' | 'Others'
  dob?: string
  altPhone?: string
  maritalStatus?: string
  email?: string
  country?: string
  state?: string
  city?: string
  area?: string
  /** How the student was sourced / referred */
  studentSource?: string
  /** Free-form admin comments */
  comments?: string
  /** Tags (Python, Java, Marketing, etc.) */
  knowledgeTags?: string[]
  createdAt?: string
  updatedAt?: string
  /** True when the viewer may not see fees (staff): total, paid and status are blanked server-side. */
  moneyHidden?: boolean
}

export const PAYMENT_TYPES = [
  '1st Part Fees Payment',
  '2nd Part Fees Payment',
  '3rd Part Fees Payment',
  '4th Part Fees Payment',
  'Full Course Fees Payment',
  'Registration Fees',
] as const

export type PaymentType = (typeof PAYMENT_TYPES)[number] | (string & {})

export type PaymentMethod = 'UPI' | 'Bank Transfer' | 'Cash' | 'Card' | 'Cheque' | 'Other' | (string & {})

/** One way a payment was made. A payment made in two ways has two of these. */
export type PaymentPart = {
  method: PaymentMethod
  /** Rupees at the API/UI boundary; the database stores integer paise. */
  amount: number
  /** UTR, UPI reference or cheque number for this part, if any. */
  transactionId?: string
}

export type Payment = {
  id: string
  /** Student full name (for display) */
  student: string
  /** How the payment was made: one method, or 'Split' when `parts` has more than one */
  method: PaymentMethod
  /** The ways it was made, in order; they add up to `amount`. Set once the payment is read with its parts. */
  parts?: PaymentPart[]
  /** UI date string — 'DD Mmm YYYY' (format preserved for display) */
  date: string
  /** Rupees at the API/UI boundary; the database stores integer paise. */
  amount: number
  /** Invoice reference in the configured brand format */
  invoice: string
  /** Matches Student.registerId */
  studentId: number
  /** Student enrolled course */
  course?: string
  /** Internal student row id (Supabase only, optional) */
  studentRowId?: string
  /** Optional bank / UPI transaction reference */
  transactionId?: string
  /** Optional custom note shown on invoice */
  customNote?: string
  /** Payment type / Installment milestone */
  paymentType?: string
  /** Sequence instance number for student payments (1, 2, 3...) */
  instanceNumber?: number
  instance?: number | string
  /** GST percent applied (from gst_settings at time of payment) */
  gstRate?: number
  /** CGST in rupees at the API/UI boundary; the database stores integer paise. */
  cgst?: number
  /** SGST in rupees at the API/UI boundary; the database stores integer paise. */
  sgst?: number
  /** Whether the course fee included GST when the payment was recorded (stored per payment). */
  gstInclusive?: boolean
  /** Taxable value in rupees: amount minus GST when inclusive, otherwise the amount. */
  taxableValue?: number
  /** Invoice total in rupees: the amount when inclusive, otherwise amount plus GST. */
  grandTotal?: number
  /** ISO date (YYYY-MM-DD) — used when read from storage; same info as .date */
  paymentDate?: string
  /** Verification code for public verification */
  verification_code?: string
  createdAt?: string
  /** Set when an admin cancelled the payment; the invoice stays on record but no longer counts. */
  cancelledAt?: string
  cancelReason?: string
}

export type Receipt = Payment & {
  cgst: number
  sgst: number
}

export type CertificateRecord = {
  id?: string
  certificateId: string
  studentRowId?: string
  studentRegisterId: number
  courseName: string
  studentName: string
  startDate?: string
  endDate?: string
  issueDate: string
  verificationCode?: string
  skills?: string[]
  directorName?: string
  trainerName?: string
  customNote?: string
  issuedAt?: string
  /** Set when an admin revoked the certificate; its QR code no longer verifies. */
  revokedAt?: string
  revokeReason?: string
}

export type InviteCode = {
  id: string
  code: string
  role: 'staff' | 'moderator' | 'admin'
  createdBy?: string | null
  createdByName?: string | null
  recipientEmail?: string | null
  expiresAt: string
  isUsed: boolean
  usedByUserId?: string | null
  usedByUserName?: string | null
  usedAt?: string | null
  createdAt: string
}

export type UserContactDetails = {
  phone?: string
  altPhone?: string
  email?: string
  address?: string
  city?: string
  emergencyContact?: string
  notes?: string
  [key: string]: unknown
}

export type UserMetadata = {
  department?: string
  designation?: string
  employeeId?: string
  bio?: string
  timezone?: string
  [key: string]: unknown
}

export type UserProfile = {
  id: string
  full_name: string | null
  role: Role
  created_at: string | null
  contact_details?: UserContactDetails
  metadata?: UserMetadata
}
