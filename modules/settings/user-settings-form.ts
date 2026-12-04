import type { UserContactDetails, UserMetadata } from '@/lib/types'
import { CUSTOM_KEY_PATTERN, PROFILE_LIMITS, isValidPhone } from '@/lib/validation/user-profile'

/** Contact fields the form edits, in display order. */
export const CONTACT_KEYS = ['phone', 'altPhone', 'email', 'address', 'city', 'emergencyContact', 'notes'] as const
/** Work fields the form edits; every other metadata key is a custom field. */
export const DETAIL_KEYS = ['department', 'designation', 'employeeId', 'bio', 'timezone'] as const

export type ContactKey = (typeof CONTACT_KEYS)[number]
export type DetailKey = (typeof DETAIL_KEYS)[number]

export const DEFAULT_TIMEZONE = 'Asia/Kolkata'

export const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Colombo',
  'Asia/Dhaka',
  'Asia/Kathmandu',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Singapore',
  'Asia/Kuala_Lumpur',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'UTC',
] as const

export type CustomField = {
  id: string
  key: string
  value: string
  /** The stored value, kept so an untouched number, boolean or object is saved unchanged. */
  original?: unknown
}

export type SettingsForm = {
  fullName: string
  contact: Record<ContactKey, string>
  details: Record<DetailKey, string>
  custom: CustomField[]
  /** Contact keys this form does not edit; saved back unchanged. */
  extraContact: Record<string, unknown>
}

export type SettingsPayload = {
  fullName: string
  contactDetails: UserContactDetails
  metadata: UserMetadata
}

export type FormErrors = Partial<Record<string, string>>

function text(value: unknown): string {
  if (value === null || value === undefined) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

let nextId = 0
export function newFieldId(): string {
  nextId += 1
  return `custom-new-${nextId}`
}

export function formFromProfile(profile: {
  fullName: string
  contactDetails?: UserContactDetails | null
  metadata?: UserMetadata | null
}): SettingsForm {
  const contact = profile.contactDetails ?? {}
  const meta = profile.metadata ?? {}
  const contactKeys = new Set<string>(CONTACT_KEYS)
  const detailKeys = new Set<string>(DETAIL_KEYS)

  return {
    fullName: profile.fullName ?? '',
    contact: Object.fromEntries(CONTACT_KEYS.map((key) => [key, text(contact[key])])) as Record<ContactKey, string>,
    details: Object.fromEntries(
      DETAIL_KEYS.map((key) => [key, key === 'timezone' ? text(meta[key]) || DEFAULT_TIMEZONE : text(meta[key])]),
    ) as Record<DetailKey, string>,
    custom: Object.entries(meta)
      .filter(([key]) => !detailKeys.has(key))
      .map(([key, value], index) => ({ id: `custom-${index}`, key, value: text(value), original: value })),
    extraContact: Object.fromEntries(Object.entries(contact).filter(([key]) => !contactKeys.has(key))),
  }
}

/** A custom value as it will be stored: the original if untouched, parsed JSON if it is JSON, else text. */
function customValue(field: CustomField): unknown {
  if (field.original !== undefined && field.value === text(field.original)) return field.original
  const trimmed = field.value.trim()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed)
    } catch {
      return trimmed
    }
  }
  return trimmed
}

/** Trims every field and drops empty ones. */
export function payloadFromForm(form: SettingsForm): SettingsPayload {
  const contactDetails: Record<string, unknown> = { ...form.extraContact }
  for (const key of CONTACT_KEYS) {
    const value = form.contact[key].trim()
    if (value) contactDetails[key] = value
  }

  const metadata: Record<string, unknown> = {}
  for (const key of DETAIL_KEYS) {
    const value = form.details[key].trim()
    if (value) metadata[key] = value
  }
  for (const field of form.custom) {
    const key = field.key.trim()
    if (key) metadata[key] = customValue(field)
  }

  return { fullName: form.fullName.trim(), contactDetails, metadata }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Field id -> message, for every problem the server would also reject. Empty when the form is valid. */
export function validateForm(form: SettingsForm): FormErrors {
  const errors: FormErrors = {}
  const name = form.fullName.trim()
  if (!name) errors.fullName = 'Enter your full name.'
  else if (name.length > PROFILE_LIMITS.fullName) errors.fullName = 'This name is too long.'

  for (const key of ['phone', 'altPhone'] as const) {
    const value = form.contact[key].trim()
    if (value && !isValidPhone(value)) errors[key] = 'Enter a phone number with 7 to 15 digits.'
  }
  const email = form.contact.email.trim()
  if (email && !EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address.'
  if (form.details.bio.trim().length > PROFILE_LIMITS.bio) {
    errors.bio = `Keep the bio under ${PROFILE_LIMITS.bio} characters.`
  }

  const reserved = new Set<string>(DETAIL_KEYS)
  const seen = new Set<string>()
  for (const field of form.custom) {
    const key = field.key.trim()
    const id = `custom:${field.id}`
    if (!key) {
      if (field.value.trim()) errors[id] = 'Give this field a name, or remove it.'
      continue
    }
    if (key.length > PROFILE_LIMITS.customKeyLength || !CUSTOM_KEY_PATTERN.test(key)) {
      errors[id] = 'Start with a letter; use only letters, digits, _ . or -.'
    } else if (reserved.has(key)) {
      errors[id] = `"${key}" already has its own field above.`
    } else if (seen.has(key.toLowerCase())) {
      errors[id] = `There is already a field named "${key}".`
    }
    seen.add(key.toLowerCase())
  }
  if (form.custom.length > PROFILE_LIMITS.customKeys) {
    errors.custom = `Use at most ${PROFILE_LIMITS.customKeys} custom fields.`
  }
  return errors
}

/** True when saving the form would change what is stored. */
export function hasChanges(form: SettingsForm, saved: SettingsForm): boolean {
  return JSON.stringify(payloadFromForm(form)) !== JSON.stringify(payloadFromForm(saved))
}
