'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Briefcase,
  Building,
  CheckCircle2,
  Clock,
  Code2,
  Globe,
  IdCard,
  Mail,
  MapPin,
  Palette,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react'
import type { Role, UserContactDetails, UserMetadata } from '@/lib/types'
import { Card } from '@/components/ui/Card'
import { PillButton } from '@/components/ui/PillButton'
import { Tag } from '@/components/ui/Tag'
import { apiErrorMessage } from '@/lib/api/error-message'
import { SignOutEverywhere } from '@/components/SignOutEverywhere'
import { ChangePasswordCard } from './ChangePasswordCard'
import { NamedSignatures } from './NamedSignatures'
import { SignatureApprovals } from './SignatureApprovals'
import { SignatureCard } from './SignatureCard'
import {
  COMMON_TIMEZONES,
  type ContactKey,
  type CustomField,
  type DetailKey,
  type FormErrors,
  type SettingsForm,
  formFromProfile,
  hasChanges,
  newFieldId,
  payloadFromForm,
  validateForm,
} from '../user-settings-form'
import { can, roleLabels } from '@/lib/auth/permissions'
import { useTheme } from '@/lib/ThemeContext'
import { formatIndiaDate } from '@/lib/dates'

type SavedProfile = {
  fullName: string
  contactDetails?: UserContactDetails
  metadata?: UserMetadata
}

type UserSettingsViewProps = {
  initialProfile: SavedProfile & {
    id: string
    role: Role
    createdAt: string | null
    /** The address used to sign in; not editable here. */
    signInEmail: string | null
  }
}

const inputBase =
  'w-full py-2.5 text-xs rounded-full border bg-[var(--panel)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)] transition-colors'

function inputClass(hasError: boolean, withIcon = false) {
  return `${inputBase} ${withIcon ? 'pl-9 pr-3.5' : 'px-3.5'} ${hasError ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`
}

/** Validation responses carry the useful message in error.details[0]. */
function saveErrorMessage(body: unknown): string {
  const details = (body as { error?: { details?: { message?: string }[] } } | null)?.error?.details
  return details?.[0]?.message || apiErrorMessage(body, 'Could not save your settings.')
}

function roleLabel(role: Role) {
  return roleLabels[role]
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="mt-1 pl-3 text-[11px] font-medium text-[var(--danger)]">
      {message}
    </p>
  )
}

const SECTIONS = [
  { id: 'account', label: 'Account' },
  { id: 'contact', label: 'Contact' },
  { id: 'work', label: 'Work details' },
  { id: 'signature', label: 'Signature' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'security', label: 'Security' },
] as const

/**
 * Jump links that stay on screen while the page scrolls: a pill bar pinned to the top on small screens and a rail
 * beside the content on wide ones. The section in view is highlighted.
 */
function SectionNav({ pinnedHeight }: { pinnedHeight: number }) {
  const [active, setActive] = useState<string>(SECTIONS[0].id)

  useEffect(() => {
    const targets = SECTIONS.map((section) => document.getElementById(section.id)).filter(
      (el): el is HTMLElement => el !== null,
    )
    if (targets.length === 0 || typeof IntersectionObserver === 'undefined') return
    // With the card pinned, the reading band starts below what covers the top of the screen.
    const covered = pinnedHeight && pinnedHeight + (window.matchMedia('(min-width: 1280px)').matches ? 112 : 168)
    const visible = new Set<string>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id)
          else visible.delete(entry.target.id)
        }
        // The first section (in page order) that is in the reading band wins.
        const current = SECTIONS.find((section) => visible.has(section.id))
        if (current) setActive(current.id)
      },
      { rootMargin: covered ? `-${covered}px 0px -40% 0px` : '-15% 0px -65% 0px' },
    )
    targets.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [pinnedHeight])

  return (
    <nav
      aria-label="Settings sections"
      className="pinned-solid flex gap-1.5 overflow-x-auto rounded-full border border-[var(--border)] bg-[var(--card)]/95 p-1.5 shadow-xs backdrop-blur xl:flex-col xl:overflow-visible xl:rounded-[22px] xl:p-2"
    >
      {SECTIONS.map((section) => (
        <a
          key={section.id}
          href={`#${section.id}`}
          aria-current={active === section.id ? 'true' : undefined}
          onClick={() => setActive(section.id)}
          className={`inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 text-xs font-semibold transition-colors xl:rounded-2xl ${
            active === section.id
              ? 'bg-[var(--g4)] text-[var(--g1b)]'
              : 'text-[var(--mute)] hover:bg-[var(--panel)] hover:text-[var(--ink)]'
          }`}
        >
          {section.label}
        </a>
      ))}
    </nav>
  )
}

/** Keeps a section jumped to clear of the pinned card, and below xl of the pill bar under it. */
const JUMP_OFFSET = 'scroll-mt-[calc(var(--pinned-h,0px)+6rem)] xl:scroll-mt-[calc(var(--pinned-h,0px)+2.5rem)]'

/** The pinned card's height, or 0 where the screen is too short for it to be pinned. */
function usePinnedHeight() {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)

  useEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const measure = () => setHeight(getComputedStyle(element).position === 'sticky' ? element.offsetHeight : 0)
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  return [ref, height] as const
}

function SectionHeader({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="w-8 h-8 rounded-full bg-[var(--panel)] text-[var(--g1)] border border-[var(--border)] flex items-center justify-center">
        {icon}
      </div>
      <div>
        <h3 className="text-sm font-bold text-[var(--ink)]">{title}</h3>
        <p className="text-xs text-[var(--mute)]">{description}</p>
      </div>
    </div>
  )
}

/** Theme and accent live in the theme panel; this is the way in from here. */
function AppearanceCard() {
  const { theme, openSettings } = useTheme()
  return (
    <Card id="appearance" className={`${JUMP_OFFSET} p-6 sm:p-7`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <SectionHeader
          icon={<Palette size={16} />}
          title="Appearance"
          description={`Light or dark, accent colour and background. Right now: ${theme === 'dark' ? 'dark' : 'light'}.`}
        />
        <PillButton type="button" variant="secondary" size="sm" onClick={openSettings} icon={<Palette size={13} />}>
          Open theme settings
        </PillButton>
      </div>
    </Card>
  )
}

export function UserSettingsView({ initialProfile }: UserSettingsViewProps) {
  const router = useRouter()
  const [saved, setSaved] = useState<SettingsForm>(() => formFromProfile(initialProfile))
  const [form, setForm] = useState<SettingsForm>(saved)
  const [showJson, setShowJson] = useState(false)
  const [saving, setSaving] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [pinnedRef, pinnedHeight] = usePinnedHeight()

  const dirty = useMemo(() => hasChanges(form, saved), [form, saved])
  const errors: FormErrors = useMemo(() => validateForm(form), [form])
  const errorCount = Object.keys(errors).length
  // Required/format messages appear after the first save attempt; custom-field clashes show at once.
  const shownError = (id: string) => (submitted || id.startsWith('custom') ? errors[id] : undefined)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const setName = (fullName: string) => setForm((f) => ({ ...f, fullName }))
  const setContact = (key: ContactKey, value: string) =>
    setForm((f) => ({ ...f, contact: { ...f.contact, [key]: value } }))
  const setDetail = (key: DetailKey, value: string) =>
    setForm((f) => ({ ...f, details: { ...f.details, [key]: value } }))
  const setCustom = (custom: (fields: CustomField[]) => CustomField[]) =>
    setForm((f) => ({ ...f, custom: custom(f.custom) }))

  const handleReset = () => {
    setForm(saved)
    setSubmitted(false)
    setErrorMsg('')
    setSuccessMsg('')
  }

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setErrorMsg('')
    setSuccessMsg('')
    if (errorCount > 0) {
      setErrorMsg(
        errorCount === 1 ? 'Fix the highlighted field to save.' : `Fix the ${errorCount} highlighted fields to save.`,
      )
      return
    }

    setSaving(true)
    try {
      const res = await fetch('/api/user/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadFromForm(form)),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(saveErrorMessage(data))

      const profile = (data as { profile?: SavedProfile } | null)?.profile
      const next = profile ? formFromProfile(profile) : form
      setSaved(next)
      setForm(next)
      setSubmitted(false)
      setSuccessMsg('Your settings were saved.')
      setTimeout(() => setSuccessMsg(''), 5000)
      // The header shows the name from the server; refresh it.
      router.refresh()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save your settings.')
    } finally {
      setSaving(false)
    }
  }

  const textField = (
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: {
      icon?: React.ReactNode
      type?: string
      placeholder?: string
      maxLength?: number
      autoComplete?: string
      required?: boolean
      wide?: boolean
      mono?: boolean
    } = {},
  ) => {
    const error = shownError(id)
    return (
      <div className={options.wide ? 'sm:col-span-2' : undefined}>
        <label htmlFor={`settings-${id}`} className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
          {label}
          {options.required && <span className="text-[var(--danger)]"> *</span>}
        </label>
        <div className="relative">
          {options.icon && (
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--mute)]">{options.icon}</span>
          )}
          <input
            id={`settings-${id}`}
            type={options.type ?? 'text'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={options.placeholder}
            maxLength={options.maxLength ?? 200}
            autoComplete={options.autoComplete ?? 'off'}
            required={options.required}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `settings-${id}-error` : undefined}
            className={`${inputClass(Boolean(error), Boolean(options.icon))}${options.mono ? ' font-mono' : ''}`}
          />
        </div>
        <FieldError id={`settings-${id}-error`} message={error} />
      </div>
    )
  }

  const timezoneOptions: string[] = (COMMON_TIMEZONES as readonly string[]).includes(form.details.timezone)
    ? [...COMMON_TIMEZONES]
    : [form.details.timezone, ...COMMON_TIMEZONES]

  return (
    <div
      className="max-w-[1400px] space-y-6 pb-16"
      style={{ '--pinned-h': `${pinnedHeight}px` } as React.CSSProperties}
    >
      {/* Profile summary: stays on screen with the section links while the page scrolls. */}
      <div ref={pinnedRef} className="pinned-header z-[31] rounded-[26px]">
        <div
          className="relative overflow-hidden rounded-[26px] p-4 sm:p-8 text-white shadow-md"
          style={{ background: 'var(--g-hero)' }}
        >
          <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-11 h-11 text-lg sm:w-16 sm:h-16 sm:text-2xl shrink-0 rounded-2xl bg-white/20 flex items-center justify-center text-white font-extrabold shadow-inner border border-white/30 backdrop-blur-xs">
                {(form.fullName.trim() || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white truncate">
                    {form.fullName.trim() || 'Your profile'}
                  </h2>
                  <Tag variant="accent">
                    <Shield size={11} className="inline mr-1" />
                    {roleLabel(initialProfile.role)}
                  </Tag>
                </div>
                {initialProfile.signInEmail && (
                  <p className="text-xs text-white/85 mt-1 truncate">{initialProfile.signInEmail}</p>
                )}
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-2 text-xs text-white/90 font-medium">
              <Clock size={14} />
              <span>Member since {formatIndiaDate(initialProfile.createdAt)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[200px_minmax(0,1fr)]">
        <div
          className="pinned-cover sticky top-0 z-30 xl:top-4"
          style={pinnedHeight ? { top: pinnedHeight + 8 } : undefined}
        >
          <SectionNav pinnedHeight={pinnedHeight} />
        </div>

        <div className="min-w-0 space-y-6">
          <form onSubmit={handleSave} noValidate className="space-y-6">
            {/* Account */}
            <Card id="account" className={`${JUMP_OFFSET} p-6 sm:p-7 space-y-6`}>
              <div className="border-b border-[var(--border)] pb-4">
                <SectionHeader
                  icon={<User size={16} />}
                  title="Account"
                  description="Your name as it appears across the app, in the audit log and on documents."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {textField('fullName', 'Full name', form.fullName, setName, {
                  placeholder: 'e.g. Priya Raman',
                  autoComplete: 'name',
                  required: true,
                })}
              </div>
              {/* Read-only facts, with how each one changes. */}
              <dl className="grid grid-cols-1 gap-5 border-t border-[var(--border)] pt-5 text-xs sm:grid-cols-2">
                <div>
                  <dt className="font-semibold text-[var(--ink)]">Role</dt>
                  <dd className="mt-1 text-[var(--mute)]">
                    <span className="font-semibold text-[var(--ink)]">{roleLabel(initialProfile.role)}</span>
                    <br />
                    Your role is set by an admin.{' '}
                    {can(initialProfile.role, 'users', 'read') ? (
                      <Link href="/settings/users" className="font-semibold text-[var(--g1)] hover:underline">
                        Manage roles
                      </Link>
                    ) : (
                      'Ask an admin if it needs to change.'
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--ink)]">Sign-in email</dt>
                  <dd className="mt-1 text-[var(--mute)]">
                    The address shown above. It is used to sign in and for password resets, and can&apos;t be changed
                    here.
                  </dd>
                </div>
              </dl>
            </Card>

            {/* Contact details */}
            <Card id="contact" className={`${JUMP_OFFSET} p-6 sm:p-7 space-y-6`}>
              <div className="border-b border-[var(--border)] pb-4">
                <SectionHeader
                  icon={<Phone size={16} />}
                  title="Contact details"
                  description="How the academy can reach you. Visible to admins."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {textField('phone', 'Phone', form.contact.phone, (v) => setContact('phone', v), {
                  icon: <Phone size={14} />,
                  type: 'tel',
                  placeholder: '+91 98765 43210',
                  autoComplete: 'tel',
                  maxLength: 25,
                })}
                {textField('altPhone', 'Alternate phone', form.contact.altPhone, (v) => setContact('altPhone', v), {
                  icon: <Phone size={14} />,
                  type: 'tel',
                  placeholder: '+91 91234 56789',
                  maxLength: 25,
                })}
                {textField('email', 'Contact email', form.contact.email, (v) => setContact('email', v), {
                  icon: <Mail size={14} />,
                  type: 'email',
                  placeholder: 'If different from your sign-in email',
                  autoComplete: 'email',
                  maxLength: 254,
                })}
                {textField('city', 'City', form.contact.city, (v) => setContact('city', v), {
                  icon: <MapPin size={14} />,
                  placeholder: 'e.g. Madurai, Tamil Nadu',
                  autoComplete: 'address-level2',
                })}
                {textField('address', 'Work address', form.contact.address, (v) => setContact('address', v), {
                  placeholder: 'Branch or office address',
                  maxLength: 500,
                  wide: true,
                })}
                {textField(
                  'emergencyContact',
                  'Emergency contact',
                  form.contact.emergencyContact,
                  (v) => setContact('emergencyContact', v),
                  { placeholder: 'Name and phone number', wide: true },
                )}
                {/* Notes are only set by older versions; shown so they can still be edited or cleared. */}
                {(form.contact.notes || saved.contact.notes) && (
                  <div className="sm:col-span-2">
                    <label htmlFor="settings-notes" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                      Notes
                    </label>
                    <textarea
                      id="settings-notes"
                      rows={2}
                      maxLength={1000}
                      value={form.contact.notes}
                      onChange={(e) => setContact('notes', e.target.value)}
                      className="w-full px-4 py-3 text-xs rounded-2xl border border-[var(--border)] bg-[var(--panel)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)] transition-colors"
                    />
                  </div>
                )}
              </div>
            </Card>

            {/* Work details and custom fields */}
            <Card id="work" className={`${JUMP_OFFSET} p-6 sm:p-7 space-y-6`}>
              <div className="border-b border-[var(--border)] pb-4">
                <SectionHeader
                  icon={<Sparkles size={16} />}
                  title="Work details"
                  description="Your department, title and staff ID, plus any extra fields you want on record."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {textField('department', 'Department', form.details.department, (v) => setDetail('department', v), {
                  icon: <Building size={14} />,
                  placeholder: 'e.g. Training, Accounts, Admissions',
                })}
                {textField('designation', 'Job title', form.details.designation, (v) => setDetail('designation', v), {
                  icon: <Briefcase size={14} />,
                  placeholder: 'e.g. Lead Instructor',
                  autoComplete: 'organization-title',
                })}
                {textField('employeeId', 'Staff ID', form.details.employeeId, (v) => setDetail('employeeId', v), {
                  icon: <IdCard size={14} />,
                  placeholder: 'e.g. EMP-2026-088',
                  maxLength: 50,
                  mono: true,
                })}

                <div>
                  <label htmlFor="settings-timezone" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                    Time zone
                  </label>
                  <div className="relative">
                    <Globe
                      size={14}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--mute)] pointer-events-none"
                    />
                    <select
                      id="settings-timezone"
                      value={form.details.timezone}
                      onChange={(e) => setDetail('timezone', e.target.value)}
                      className={`${inputClass(false, true)} appearance-none cursor-pointer`}
                    >
                      {timezoneOptions.map((zone) => (
                        <option key={zone} value={zone}>
                          {zone.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="settings-bio" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                    Bio
                  </label>
                  <textarea
                    id="settings-bio"
                    rows={3}
                    maxLength={1000}
                    value={form.details.bio}
                    onChange={(e) => setDetail('bio', e.target.value)}
                    placeholder="A short description of your role and responsibilities"
                    className="w-full px-4 py-3 text-xs rounded-2xl border border-[var(--border)] bg-[var(--panel)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)] transition-colors"
                  />
                  <p className="mt-1 pr-2 text-right text-[11px] text-[var(--mute)]">{form.details.bio.length}/1000</p>
                </div>
              </div>

              {/* Custom fields */}
              <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h4 className="text-xs font-bold text-[var(--ink)]">Custom fields</h4>
                    <p className="text-[11px] text-[var(--mute)]">
                      Extra details as name and value, e.g. qualification or blood_group.
                    </p>
                  </div>
                  <PillButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setCustom((fields) => [...fields, { id: newFieldId(), key: '', value: '' }])}
                    icon={<Plus size={13} />}
                    disabled={form.custom.length >= 30}
                  >
                    Add field
                  </PillButton>
                </div>

                {form.custom.length === 0 ? (
                  <p className="p-4 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--panel)] text-center text-xs text-[var(--mute)]">
                    No custom fields.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {form.custom.map((field, index) => {
                      const error = shownError(`custom:${field.id}`)
                      const update = (patch: Partial<CustomField>) =>
                        setCustom((fields) =>
                          fields.map((item) => (item.id === field.id ? { ...item, ...patch } : item)),
                        )
                      return (
                        <li key={field.id}>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <input
                              type="text"
                              aria-label={`Custom field ${index + 1} name`}
                              placeholder="Name"
                              value={field.key}
                              maxLength={50}
                              onChange={(e) => update({ key: e.target.value })}
                              aria-invalid={error ? true : undefined}
                              className={`sm:w-1/3 font-mono ${inputClass(Boolean(error))}`}
                            />
                            <div className="flex items-center gap-2 flex-1">
                              <input
                                type="text"
                                aria-label={`Custom field ${index + 1} value`}
                                placeholder="Value"
                                value={field.value}
                                maxLength={1000}
                                onChange={(e) => update({ value: e.target.value })}
                                className={inputClass(false)}
                              />
                              <button
                                type="button"
                                onClick={() => setCustom((fields) => fields.filter((item) => item.id !== field.id))}
                                className="p-2 text-[var(--mute)] hover:text-[var(--danger)] hover:bg-[var(--panel)] rounded-full transition-colors cursor-pointer"
                                aria-label={`Remove ${field.key.trim() || `custom field ${index + 1}`}`}
                                title="Remove field"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                          <FieldError id={`custom-${field.id}-error`} message={error} />
                        </li>
                      )
                    })}
                  </ul>
                )}
                <FieldError id="custom-error" message={errors.custom} />

                <button
                  type="button"
                  onClick={() => setShowJson((value) => !value)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--mute)] hover:text-[var(--ink)] cursor-pointer"
                  aria-expanded={showJson}
                >
                  <Code2 size={12} />
                  {showJson ? 'Hide stored data' : 'Show stored data'}
                </button>
                {showJson && (
                  <pre className="p-4 bg-[var(--panel)] text-[var(--ink)] rounded-2xl text-xs font-mono overflow-x-auto max-h-48 border border-[var(--border)]">
                    {JSON.stringify(
                      {
                        contactDetails: payloadFromForm(form).contactDetails,
                        metadata: payloadFromForm(form).metadata,
                      },
                      null,
                      2,
                    )}
                  </pre>
                )}
              </div>
            </Card>

            {/* Save bar: sticks to the bottom of the screen while there are unsaved changes. */}
            <div
              className={`${dirty || errorMsg ? 'pinned-solid sticky bottom-4 z-20 shadow-lg' : ''} panel flex flex-wrap items-center justify-between gap-3 px-5 py-3`}
            >
              <div className="text-xs min-w-0" aria-live="polite">
                {errorMsg ? (
                  <p role="alert" className="flex items-center gap-2 font-medium text-[var(--danger)]">
                    <AlertCircle size={15} className="shrink-0" />
                    {errorMsg}
                  </p>
                ) : successMsg ? (
                  <p role="status" className="flex items-center gap-2 font-medium text-[var(--g1b)]">
                    <CheckCircle2 size={15} className="shrink-0" />
                    {successMsg}
                  </p>
                ) : dirty ? (
                  <p className="font-medium text-[var(--ink)]">You have unsaved changes.</p>
                ) : (
                  <p className="text-[var(--mute)]">All changes saved.</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <PillButton
                  type="button"
                  variant="ghost"
                  onClick={handleReset}
                  disabled={saving || !dirty}
                  icon={<RotateCcw size={13} />}
                >
                  Discard
                </PillButton>
                <PillButton type="submit" variant="primary" disabled={saving || !dirty} icon={<Save size={14} />}>
                  {saving ? 'Saving…' : 'Save changes'}
                </PillButton>
              </div>
            </div>
          </form>

          <section id="signature" aria-labelledby="signature-heading" className={`${JUMP_OFFSET} space-y-3`}>
            <div>
              <h2 id="signature-heading" className="text-base font-bold text-[var(--ink)]">
                Signature
              </h2>
              <p className="text-xs text-[var(--mute)]">
                {initialProfile.role === 'admin'
                  ? 'Yours, the ones your team saved, and the ones kept by name.'
                  : 'Used on the documents an admin allows it on.'}
              </p>
            </div>
            <SignatureCard isAdmin={initialProfile.role === 'admin'} />
            {initialProfile.role === 'admin' && <SignatureApprovals />}
            {initialProfile.role === 'admin' && <NamedSignatures />}
          </section>

          <AppearanceCard />

          <section id="security" aria-labelledby="security-heading" className={`${JUMP_OFFSET} space-y-3`}>
            <div>
              <h2 id="security-heading" className="text-base font-bold text-[var(--ink)]">
                Security
              </h2>
              <p className="text-xs text-[var(--mute)]">Your password and where you are signed in.</p>
            </div>
            <ChangePasswordCard />
            <SignOutEverywhere />
          </section>
        </div>
      </div>
    </div>
  )
}
