'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiErrorMessage } from '@/lib/api/error-message'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

/** F-45: ends every session for this account (other browsers and devices included). */
export function SignOutEverywhere() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)

  async function signOutEverywhere() {
    setConfirming(false)
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/logout?scope=global', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      if (!response.ok) {
        setError(apiErrorMessage(await response.json().catch(() => null), 'Could not sign out of other devices.'))
        return
      }
      router.replace('/login')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-labelledby="sign-out-everywhere"
      className="panel p-5 flex flex-wrap items-center justify-between gap-3"
    >
      <div>
        <h3 id="sign-out-everywhere" className="text-sm font-bold text-[var(--ink)]">
          Sessions
        </h3>
        <p className="text-xs text-[var(--mute)]">Sign out of this account on every browser and device.</p>
        {error && (
          <p role="alert" className="text-xs text-[var(--danger)] mt-1">
            {error}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        disabled={busy}
        className="px-4 py-2 rounded-full text-xs font-semibold border border-[var(--danger-border)] text-[var(--danger)] bg-[var(--danger-bg)] hover:opacity-80 disabled:opacity-50"
      >
        {busy ? 'Signing out…' : 'Sign out everywhere'}
      </button>
      <ConfirmDialog
        isOpen={confirming}
        title="Sign out everywhere?"
        description="This ends every session for your account, on every browser and device, including this one. You will need to sign in again."
        confirmText="Sign out everywhere"
        destructive
        onConfirm={() => void signOutEverywhere()}
        onCancel={() => setConfirming(false)}
      />
    </section>
  )
}
