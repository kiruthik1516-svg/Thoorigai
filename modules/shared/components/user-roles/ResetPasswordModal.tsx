'use client'

import { useRef, useState } from 'react'
import { useDialog } from '@/lib/hooks/useDialog'
import { apiErrorMessage } from '@/lib/api/error-message'
import { redirectIfMfaAsked } from '@/lib/auth/mfa-redirect'
import { Check, Copy, KeyRound, Link2, Mail, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { UserProfile } from './model'
import { useCopyFeedback } from './useCopyFeedback'

type Outcome =
  { mode: 'email'; email: string } | { mode: 'link'; email: string; link: string; expiresInMinutes: number }

/** Lets an admin help someone who forgot their password: email the link, or create one to hand over. */
export function ResetPasswordModal({ user, onClose }: { user: UserProfile; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialog(true, onClose, dialogRef)
  const [busy, setBusy] = useState<'email' | 'link' | null>(null)
  const [error, setError] = useState('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const { copy, copiedLinkId } = useCopyFeedback()

  const run = async (mode: 'email' | 'link') => {
    setBusy(mode)
    setError('')
    try {
      const res = await fetch('/api/admin/users/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, mode }),
      })
      const result = await res.json().catch(() => null)
      if (!res.ok) {
        redirectIfMfaAsked(result)
        throw new Error(apiErrorMessage(result, 'Could not reset the password.'))
      }
      setOutcome(result.data as Outcome)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset the password.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Reset password"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in"
    >
      <div className="bg-[var(--card)] rounded-2xl shadow-xl border border-[var(--border)] max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--panel)]"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <div className="w-9 h-9 rounded-xl bg-[var(--g4)] border border-[var(--g5)] text-[var(--g1)] flex items-center justify-center">
            <KeyRound size={18} />
          </div>
          <div>
            <h3 className="text-base font-bold text-[var(--text-heading)]">Reset password</h3>
            <p className="text-xs text-[var(--mute)]">{user.full_name || user.id}</p>
          </div>
        </div>

        {outcome?.mode === 'link' ? (
          <div className="space-y-3">
            <p className="text-xs text-[var(--ink)]">
              Send this one-time link to <strong>{user.full_name || 'the user'}</strong> yourself. They open it, choose
              a new password and sign in. It works once and expires in {outcome.expiresInMinutes} minutes.
            </p>
            <input
              readOnly
              aria-label="Password reset link"
              value={outcome.link}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-2 text-xs font-mono text-[var(--text-heading)]"
            />
            <Button
              type="button"
              onClick={() => copy(outcome.link, 'reset-link', 'link')}
              className="w-full text-xs font-semibold bg-[var(--g1)] hover:bg-[var(--g1b)] text-white"
            >
              {copiedLinkId === 'reset-link' ? (
                <>
                  <Check size={14} className="mr-1 text-emerald-200" /> Copied
                </>
              ) : (
                <>
                  <Copy size={14} className="mr-1" /> Copy link
                </>
              )}
            </Button>
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
              Anyone with this link can set the password for this account, so send it only to them. Creating another
              link cancels this one. This action is recorded in the audit log.
            </p>
          </div>
        ) : outcome?.mode === 'email' ? (
          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3" role="status">
            A reset link was emailed to {outcome.email}. It works once and expires in an hour. If it does not arrive,
            create a link instead.
          </p>
        ) : (
          <div className="space-y-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() => run('email')}
              className="w-full justify-start text-xs font-semibold"
            >
              <Mail size={14} className="mr-2 text-[var(--mute)]" />
              {busy === 'email' ? 'Sending...' : 'Email them a reset link'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() => run('link')}
              className="w-full justify-start text-xs font-semibold"
            >
              <Link2 size={14} className="mr-2 text-[var(--mute)]" />
              {busy === 'link' ? 'Creating...' : 'Create a link instead (if email fails)'}
            </Button>
          </div>
        )}

        {error && (
          <p
            className="mt-3 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg p-2.5"
            role="alert"
          >
            {error}
          </p>
        )}

        <Button type="button" variant="ghost" onClick={onClose} className="w-full mt-3 text-xs text-[var(--ink)]">
          {outcome ? 'Done' : 'Cancel'}
        </Button>
      </div>
    </div>
  )
}
