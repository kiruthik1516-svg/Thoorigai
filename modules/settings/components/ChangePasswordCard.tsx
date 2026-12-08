'use client'

import { useState } from 'react'
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { PillButton } from '@/components/ui/PillButton'

const inputClass =
  'w-full px-3.5 py-2.5 text-xs rounded-full border border-[var(--border)] bg-[var(--panel)] text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)] transition-colors'

type Problem = { error?: { message?: string; details?: { message?: string }[] } }

function problemMessage(body: Problem | null) {
  return body?.error?.details?.[0]?.message || body?.error?.message || 'Could not change the password.'
}

/** Lets the signed-in person change their own password (needs the current one). */
export function ChangePasswordCard() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setDone(false)
    if (next !== confirm) {
      setError('The new password and its confirmation do not match.')
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      })
      if (!response.ok) throw new Error(problemMessage(await response.json().catch(() => null)))
      setCurrent('')
      setNext('')
      setConfirm('')
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-6 sm:p-7 space-y-5">
      <div className="border-b border-[var(--border)] pb-4 flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-[var(--panel)] text-[var(--g1)] border border-[var(--border)] flex items-center justify-center">
          <KeyRound size={16} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[var(--ink)]">Change password</h3>
          <p className="text-xs text-[var(--mute)]">
            Other devices are signed out when you change it. Forgot it? Sign out and use &quot;Forgot password?&quot;.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" aria-label="Change password">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="current-password" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Current password
            </label>
            <input
              id="current-password"
              type={show ? 'text' : 'password'}
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="new-password" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              New password
            </label>
            <input
              id="new-password"
              type={show ? 'text' : 'password'}
              required
              minLength={8}
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="confirm-new-password" className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
              Confirm new password
            </label>
            <input
              id="confirm-new-password"
              type={show ? 'text' : 'password'}
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              className={inputClass}
            />
          </div>
        </div>
        <p className="text-[11px] text-[var(--mute)]">At least 8 characters, with a letter and a number.</p>

        {error && (
          <div role="alert" className="flex items-center gap-2 text-xs font-medium text-[var(--danger)]">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {done && (
          <div role="status" className="flex items-center gap-2 text-xs font-medium text-[var(--g1b)]">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>Password changed. Your other sessions were signed out.</span>
          </div>
        )}

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShow((value) => !value)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mute)] hover:text-[var(--ink)] cursor-pointer"
          >
            {show ? <EyeOff size={14} /> : <Eye size={14} />}
            {show ? 'Hide passwords' : 'Show passwords'}
          </button>
          <PillButton type="submit" variant="primary" disabled={busy} icon={<KeyRound size={14} />}>
            {busy ? 'Changing...' : 'Change password'}
          </PillButton>
        </div>
      </form>
    </Card>
  )
}
