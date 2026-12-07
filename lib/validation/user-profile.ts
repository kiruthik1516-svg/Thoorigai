import { z } from 'zod'

/**
 * Limits for the free-form profile columns (profiles.contact_details and profiles.metadata).
 * Shared by the API schemas and the settings form so both reject the same input.
 */
export const PROFILE_LIMITS = {
  fullName: 200,
  shortText: 200,
  bio: 1000,
  notes: 1000,
  customKeys: 30,
  customKeyLength: 50,
  /** Size of the whole metadata object as JSON, in characters. */
  metadataJson: 8000,
} as const

/** Digits, spaces and ( ) - . with an optional leading +; 7 to 15 digits in all. */
export function isValidPhone(value: string): boolean {
  if (!/^\+?[\d\s().-]+$/.test(value)) return false
  const digits = value.replace(/\D/g, '')
  // All zeros is a placeholder, not a number.
  return digits.length >= 7 && digits.length <= 15 && !/^0+$/.test(digits)
}

export const CUSTOM_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_.-]*$/

const shortText = z.string().trim().max(PROFILE_LIMITS.shortText)
const phone = shortText.refine((value) => value === '' || isValidPhone(value), {
  message: 'Enter a phone number with 7 to 15 digits.',
})

export const fullNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter your full name.')
  .max(PROFILE_LIMITS.fullName, `Keep the name under ${PROFILE_LIMITS.fullName} characters.`)

/** Known contact fields are checked; other keys (set by older versions) are kept as they are. */
export const contactDetailsSchema = z
  .object({
    phone: phone.optional(),
    altPhone: phone.optional(),
    email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address.').max(254)]).optional(),
    address: z.string().trim().max(500).optional(),
    city: shortText.optional(),
    emergencyContact: shortText.optional(),
    notes: z.string().trim().max(PROFILE_LIMITS.notes).optional(),
  })
  .catchall(z.unknown())
  .refine((value) => JSON.stringify(value).length <= 4000, { message: 'Contact details are too long.' })

export const userMetadataSchema = z
  .object({
    department: shortText.optional(),
    designation: shortText.optional(),
    employeeId: z.string().trim().max(50).optional(),
    bio: z.string().trim().max(PROFILE_LIMITS.bio).optional(),
    timezone: z.string().trim().max(64).optional(),
  })
  .catchall(z.unknown())
  .superRefine((value, ctx) => {
    const keys = Object.keys(value)
    if (keys.length > PROFILE_LIMITS.customKeys + 5) {
      ctx.addIssue({ code: 'custom', message: `Use at most ${PROFILE_LIMITS.customKeys} custom fields.` })
    }
    const badKey = keys.find((key) => key.length > PROFILE_LIMITS.customKeyLength || !CUSTOM_KEY_PATTERN.test(key))
    if (badKey !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Field names must start with a letter and use only letters, digits, _ . or -.',
      })
    }
    if (JSON.stringify(value).length > PROFILE_LIMITS.metadataJson) {
      ctx.addIssue({ code: 'custom', message: 'Work details and custom fields are too long.' })
    }
  })
