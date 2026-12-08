'use client'

import { useRef, useState } from 'react'
import { useDialog } from '@/lib/hooks/useDialog'
import { Check, Copy, ExternalLink, KeyRound, Shield, ShieldHalf, Sparkles, UserCheck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { assignableRoles, roleLabels } from '@/lib/auth/permissions'
import type { Role } from '@/lib/types'
import { inviteSignupUrl, type GeneratedInvite } from './model'
import { useCopyFeedback } from './useCopyFeedback'
import type { GenerateInviteInput } from './useInviteCodes'
import { formatIndiaDateTime } from '@/lib/dates'

type InviteRole = GenerateInviteInput['role']

const INVITE_ROLES: Array<{
  role: InviteRole
  title: string
  code: string
  Icon: typeof Shield
  on: string
  iconOn: string
  textOn: string
  button: string
}> = [
  {
    role: 'staff',
    title: 'Staff access',
    code: 'STAFF-XXXX',
    Icon: UserCheck,
    on: 'bg-[var(--g4)]/80 border-[var(--g5)] ring-2 ring-[var(--g1)]/20 shadow-xs',
    iconOn: 'text-[var(--g1)]',
    textOn: 'text-[var(--text-heading)]',
    button: 'bg-[var(--g1)] hover:bg-[var(--g1b)]',
  },
  {
    role: 'moderator',
    title: 'Moderator access',
    code: 'MOD-XXXX',
    Icon: ShieldHalf,
    on: 'bg-[var(--g4)]/90 border-[var(--g5)] ring-2 ring-[var(--g1)]/20 shadow-xs',
    iconOn: 'text-[var(--g1)]',
    textOn: 'text-[var(--text-heading)]',
    button: 'bg-[var(--g1)] hover:bg-[var(--g1b)]',
  },
  {
    role: 'admin',
    title: 'Admin access',
    code: 'ADMIN-XXXX',
    Icon: Shield,
    on: 'bg-[var(--g4)]/90 border-[var(--g5)] ring-2 ring-[var(--g1)]/20 shadow-xs',
    iconOn: 'text-[var(--g1)]',
    textOn: 'text-[var(--text-heading)]',
    button: 'bg-[var(--g1)] hover:bg-[var(--g1b)]',
  },
]

const GRID_COLUMNS = ['grid-cols-1', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3']

const ROLE_DESCRIPTIONS: Record<InviteRole, string> = {
  staff: 'Staff (their assigned courses)',
  moderator: 'Moderator (every course, staff accounts; no deleting or cancelling)',
  admin: 'Admin (Full System Privilege)',
}

export function GenerateInviteModal({
  actorRole,
  onGenerate,
  onClose,
}: {
  /** The signed-in user's role: only the roles it may give are offered (moderators: staff). */
  actorRole: Role
  /** Creates the invite; resolves to null when it failed (the error is shown by the page). */
  onGenerate: (input: GenerateInviteInput) => Promise<GeneratedInvite | null>
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialog(true, onClose, dialogRef)
  const options = INVITE_ROLES.filter((option) => assignableRoles(actorRole).includes(option.role))
  const [role, setRole] = useState<InviteRole>('staff')
  const selected = INVITE_ROLES.find((option) => option.role === role) ?? INVITE_ROLES[0]
  const [expiresInHours, setExpiresInHours] = useState(24)
  const [recipientEmail, setRecipientEmail] = useState('')
  const [generating, setGenerating] = useState(false)
  const [generatedInvite, setGeneratedInvite] = useState<GeneratedInvite | null>(null)
  const { copy, copiedCodeId, copiedLinkId } = useCopyFeedback()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setGenerating(true)
    try {
      const invite = await onGenerate({ role, expiresInHours, recipientEmail })
      if (invite) setGeneratedInvite(invite)
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Invite code"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in"
    >
      <div className="bg-[var(--card)] rounded-2xl shadow-xl border border-[var(--border)] max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--panel)]"
        >
          <X size={18} />
        </button>

        {generatedInvite ? (
          <div className="space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
              <Sparkles size={24} />
            </div>

            <div>
              <h3 className="text-base font-bold text-[var(--text-heading)]">Invite Code Created</h3>
              <p className="text-xs text-[var(--mute)] mt-1">
                Share this one-time code or direct link with your new{' '}
                <strong className="text-[var(--text-heading)] uppercase">{generatedInvite.role}</strong>. It expires
                automatically.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--panel)] border border-[var(--border)]">
              <span className="text-[11px] uppercase font-bold text-[var(--mute)] tracking-wider block mb-1">
                One-Time Code
              </span>
              <p className="font-mono text-xl font-extrabold text-[var(--g1)] tracking-wider select-all">
                {generatedInvite.code}
              </p>
              <span className="text-[11px] text-[var(--mute)] block mt-1">
                Expires {formatIndiaDateTime(generatedInvite.expiresAt)} · Single use only
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => copy(generatedInvite.code, 'modal', 'code')}
                className="text-xs font-semibold"
              >
                {copiedCodeId === 'modal' ? (
                  <>
                    <Check size={14} className="mr-1 text-emerald-600" /> Copied Code
                  </>
                ) : (
                  <>
                    <Copy size={14} className="mr-1" /> Copy Code
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="default"
                onClick={() => copy(inviteSignupUrl(generatedInvite.code), 'modal-link', 'link')}
                className="text-xs font-semibold bg-[var(--g1)] hover:bg-[var(--g1b)] text-white"
              >
                {copiedLinkId === 'modal-link' ? (
                  <>
                    <Check size={14} className="mr-1 text-emerald-200" /> Copied Link
                  </>
                ) : (
                  <>
                    <ExternalLink size={14} className="mr-1" /> Copy Link
                  </>
                )}
              </Button>
            </div>

            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="w-full text-xs text-[var(--ink)] hover:text-[var(--text-heading)]"
            >
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-[var(--g4)] border border-[var(--g5)] text-[var(--g1)] flex items-center justify-center">
                <KeyRound size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--text-heading)]">New invite code</h3>
                <p className="text-xs text-[var(--mute)]">Create an expiring, one-time invitation code.</p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <div>
                <label htmlFor="invite-role-select" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                  Role
                </label>
                <div className={`grid ${GRID_COLUMNS[options.length]} gap-2 mb-2`}>
                  {options.map(({ role: value, title, code, Icon, on, iconOn, textOn }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRole(value)}
                      className={`flex items-start gap-2 p-2.5 rounded-xl border text-left transition-all ${
                        role === value ? on : 'bg-[var(--card)] border-[var(--border)] hover:bg-[var(--panel)]'
                      }`}
                    >
                      <Icon size={16} className={`mt-0.5 shrink-0 ${role === value ? iconOn : 'text-[var(--mute)]'}`} />
                      <div>
                        <span className={`block text-xs font-bold ${role === value ? textOn : 'text-[var(--ink)]'}`}>
                          {title}
                        </span>
                        <span className="block text-[11px] text-[var(--mute)] font-mono mt-0.5">Code: {code}</span>
                      </div>
                    </button>
                  ))}
                </div>

                <select
                  id="invite-role-select"
                  aria-label="Role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as InviteRole)}
                  className="sr-only"
                >
                  {options.map((option) => (
                    <option key={option.role} value={option.role}>
                      {ROLE_DESCRIPTIONS[option.role]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="invite-expiry-select" className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Expiration
                </label>
                <select
                  id="invite-expiry-select"
                  aria-label="Expiration"
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-xs font-medium text-[var(--text-heading)] bg-[var(--card)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)]/20 focus:border-[var(--g1)]"
                >
                  <option value={24}>24 Hours (Recommended)</option>
                  <option value={72}>3 Days (72 Hours)</option>
                  <option value={168}>7 Days (1 Week)</option>
                  <option value={1}>1 Hour (Express Access)</option>
                </select>
              </div>

              <div>
                <label htmlFor="invite-recipient-email" className="block text-xs font-semibold text-[var(--ink)] mb-1">
                  Restrict to an email <span className="font-normal text-[var(--mute)]">(Optional)</span>
                </label>
                <input
                  id="invite-recipient-email"
                  type="email"
                  placeholder="e.g. rajesh@thoorigai.local (leave blank for any email)"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-[var(--border)] rounded-lg text-xs text-[var(--text-heading)] placeholder:text-[var(--mute)] bg-[var(--card)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)]/20 focus:border-[var(--g1)]"
                />
                <span className="text-[11px] text-[var(--mute)] mt-1 block">
                  If set, only a user registering with this exact email can redeem this code.
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
              <Button type="button" variant="ghost" size="sm" onClick={onClose} className="text-xs text-[var(--ink)]">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={generating}
                size="sm"
                className={`text-xs font-semibold text-white shadow-xs ${selected.button}`}
              >
                {generating ? 'Generating...' : `Generate ${roleLabels[role]} Code`}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
