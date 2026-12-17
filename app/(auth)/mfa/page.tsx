'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { AuthShell } from '@/components/auth/AuthShell'
import { safeNextPath } from '@/lib/auth/next-path'
import { apiErrorMessage } from '@/lib/api/error-message'

type Setup = { factorId: string; qrCode?: string; secret?: string }

const START_PROBLEM = 'Could not load the sign-in check. Reload the page to try again.'

/** Second sign-in step: set up an authenticator app the first time, enter its code after that. */
export default function MfaPage() {
  const [setup, setSetup] = useState<Setup | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const started = useRef(false)
  // One check at a time: the code submits itself on the sixth digit, and Enter or the button can also fire.
  const checking = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      const status = await fetch('/api/auth/mfa')
      if (status.status === 401) {
        window.location.replace('/login')
        return
      }
      const body = await status.json()
      if (!status.ok) throw new Error(apiErrorMessage(body, START_PROBLEM))
      if (body.data.factorId) {
        setSetup({ factorId: body.data.factorId })
        return
      }
      const enrol = await fetch('/api/auth/mfa', { method: 'POST', headers: { 'content-type': 'application/json' } })
      const enrolment = await enrol.json()
      if (!enrol.ok) throw new Error(apiErrorMessage(enrolment, START_PROBLEM))
      setSetup(enrolment.data)
    })().catch((err) => setError(err instanceof Error ? err.message : START_PROBLEM))
  }, [])

  const verify = async (value: string) => {
    if (!setup || checking.current) return
    checking.current = true
    setError(null)
    setLoading(true)
    try {
      const response = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ factorId: setup.factorId, code: value }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(apiErrorMessage(body, 'That code did not work. Try again.'))
      const next = safeNextPath(new URLSearchParams(window.location.search).get('next'))
      window.location.replace(next.startsWith('/mfa') ? '/' : next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That code did not work. Try again.')
      setCode('')
      setLoading(false)
      checking.current = false
    }
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    void verify(code)
  }

  // Typing, pasting or auto-filling the sixth digit signs in without another click.
  const handleCodeChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 6)
    setCode(digits)
    if (digits.length === 6) void verify(digits)
  }

  const signOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' } }).catch(() => {})
    window.location.replace('/login')
  }

  return (
    <AuthShell>
      <div className="w-full max-w-md mx-auto">
        <div className="mb-6 text-center">
          <h1 id="mfa-title" className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {setup?.qrCode ? 'Set up your sign-in code' : 'Enter your sign-in code'}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
            {setup?.qrCode
              ? 'Install Google Authenticator or Microsoft Authenticator on your phone, scan this code with it, then type the 6 digits it shows.'
              : 'Open your authenticator app and type the 6 digits it shows for this account.'}
          </p>
        </div>

        {!setup && !error && <p className="text-center text-sm text-slate-600">Loading...</p>}

        {setup?.qrCode && (
          <div className="mb-5 flex flex-col items-center gap-3">
            {/* A data: URL made on our server; next/image adds nothing for it. */}
            <img
              src={setup.qrCode}
              alt="QR code to scan with your authenticator app"
              width={220}
              height={220}
              className="rounded-2xl border border-slate-200 bg-white p-2"
            />
            <p className="text-xs text-slate-600 text-center">
              Can&apos;t scan it? Type this key into the app:
              <span className="mt-1 block font-mono text-sm font-bold text-slate-900 break-all">{setup.secret}</span>
            </p>
          </div>
        )}

        {setup && (
          <form onSubmit={handleSubmit} className="space-y-4" aria-labelledby="mfa-title">
            <div>
              <label
                htmlFor="mfa-code"
                className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1.5"
              >
                6-digit code
              </label>
              <input
                id="mfa-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                required
                value={code}
                readOnly={loading}
                onChange={(e) => handleCodeChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-4 py-3 text-center font-mono text-xl tracking-[0.4em] text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10 shadow-xs"
              />
            </div>
            <button
              type="submit"
              disabled={loading || code.length !== 6}
              aria-busy={loading}
              className="w-full rounded-xl py-3 px-6 text-sm font-bold text-white transition-all duration-200 shadow-md hover:brightness-110 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #1f7d52 0%, #134e35 100%)' }}
            >
              {loading ? 'Checking...' : 'Continue'}
            </button>
          </form>
        )}

        {error && (
          <div
            className="mt-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900 flex items-start gap-2.5"
            role="alert"
          >
            <AlertCircle size={16} className="text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        <div className="mt-8 pt-6 border-t border-slate-200/80 text-center">
          <p className="text-xs text-slate-600">Lost your phone? Ask an administrator to reset your sign-in code.</p>
          <button
            type="button"
            onClick={signOut}
            className="inline-flex min-h-11 items-center text-xs font-bold text-emerald-800 hover:text-emerald-950 hover:underline cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </div>
    </AuthShell>
  )
}
