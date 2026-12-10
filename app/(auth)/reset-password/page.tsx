'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabaseBrowser } from '@/lib/supabase/browser'
import { AuthShell } from '@/components/auth/AuthShell'
import { redirectIfMfaAsked } from '@/lib/auth/mfa-redirect'
import { AlertCircle, Eye, EyeOff, Lock } from 'lucide-react'

const LINK_PROBLEM = 'This reset link is invalid, expired, or already used. Request a new one.'

type Stage = 'checking' | 'ready' | 'invalid'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [stage, setStage] = useState<Stage>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const handled = useRef(false)

  // Two link shapes lead here: the emailed one carries a one-time session in the URL fragment
  // (#access_token=...), and an admin-created one carries a token (?token_hash=...) that is
  // exchanged for a session here. Either way the URL is cleaned straight away.
  useEffect(() => {
    if (handled.current) return
    handled.current = true
    const fragment = new URLSearchParams(window.location.hash.slice(1))
    const query = new URLSearchParams(window.location.search)
    const tokenHash = query.get('token_hash')
    const accessToken = fragment.get('access_token')
    const refreshToken = fragment.get('refresh_token')
    window.history.replaceState(null, '', window.location.pathname)

    const invalid = () => {
      setError(LINK_PROBLEM)
      setStage('invalid')
    }
    // Back from entering the sign-in code: the link was already used, and its session is still here.
    if (query.get('verified') === '1') {
      void supabaseBrowser.auth
        .getSession()
        .then(({ data }) => (data.session ? setStage('ready') : invalid()))
        .catch(invalid)
      return
    }
    if (tokenHash && query.get('type') === 'recovery') {
      void supabaseBrowser.auth
        .verifyOtp({ token_hash: tokenHash, type: 'recovery' })
        .then(({ data, error: verifyError }) => (verifyError || !data.session ? invalid() : setStage('ready')))
        .catch(invalid)
      return
    }
    if (fragment.get('error') || fragment.get('error_code') || !accessToken || !refreshToken) {
      invalid()
      return
    }
    void supabaseBrowser.auth
      .setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ data, error: sessionError }) => (sessionError || !data.session ? invalid() : setStage('ready')))
      .catch(invalid)
  }, [])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }
    setLoading(true)
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        // An account with an authenticator app confirms its code before the password can change.
        if (redirectIfMfaAsked(body, '/reset-password?verified=1')) return
        const issue = body?.error?.details?.[0]?.message
        throw new Error(issue || body?.error?.message || 'Unable to reset the password. Try again.')
      }
      await supabaseBrowser.auth.signOut({ scope: 'local' }).catch(() => {})
      router.push('/login?reset=1')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset the password. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell>
      <div className="w-full max-w-md mx-auto">
        <div className="mb-6 text-center">
          <h1 id="reset-title" className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Choose a new password
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
            At least 8 characters, with a letter and a number.
          </p>
        </div>

        {stage === 'checking' && <p className="text-center text-sm text-slate-600">Checking your link...</p>}

        {stage === 'ready' && (
          <form onSubmit={handleSubmit} className="space-y-4" aria-labelledby="reset-title">
            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1.5"
              >
                New password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                  <Lock size={16} aria-hidden="true" />
                </div>
                <input
                  id="new-password"
                  name="new-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/60 pl-10 pr-11 py-2.5 sm:py-3 text-sm text-slate-900 transition-all focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10 shadow-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 w-11 justify-center flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <div>
              <label
                htmlFor="confirm-password"
                className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1.5"
              >
                Confirm password
              </label>
              <input
                id="confirm-password"
                name="confirm-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/60 px-4 py-2.5 sm:py-3 text-sm text-slate-900 transition-all focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10 shadow-xs"
              />
            </div>

            {error && (
              <div
                className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900 flex items-start gap-2.5"
                role="alert"
              >
                <AlertCircle size={16} className="text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="w-full rounded-xl py-3 px-6 text-sm font-bold text-white transition-all duration-200 shadow-md hover:brightness-110 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #1f7d52 0%, #134e35 100%)' }}
            >
              {loading ? 'Saving...' : 'Set new password'}
            </button>
          </form>
        )}

        {stage === 'invalid' && (
          <div
            className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900 flex items-start gap-2.5"
            role="alert"
          >
            <AlertCircle size={16} className="text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        <div className="mt-8 pt-6 border-t border-slate-200/80 text-center space-x-4">
          {stage === 'invalid' && (
            <Link
              href="/forgot-password"
              className="text-xs font-bold text-emerald-800 hover:text-emerald-950 hover:underline"
            >
              Request a new link
            </Link>
          )}
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center text-xs font-bold text-emerald-800 hover:text-emerald-950 hover:underline"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  )
}
