'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AuthShell } from '@/components/auth/AuthShell'
import { AlertCircle, CheckCircle2, Mail } from 'lucide-react'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(typeof body?.error === 'string' ? body.error : 'Unable to send the reset link. Try again.')
      }
      setSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send the reset link. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell>
      <div className="w-full max-w-md mx-auto">
        <div className="mb-6 text-center">
          <h1 id="forgot-title" className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Reset your password
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-700 leading-relaxed">
            Enter your account email and we will send you a link to choose a new password.
          </p>
        </div>

        {sent ? (
          <div
            className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-2"
            role="status"
          >
            <div className="font-bold flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-700 shrink-0" aria-hidden="true" />
              <span>Check your email</span>
            </div>
            <p className="leading-relaxed">
              If an account exists for <strong>{email}</strong>, a reset link is on its way. The link works once and
              expires after an hour. If nothing arrives in a few minutes, check spam or ask your administrator.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" aria-labelledby="forgot-title">
            <div>
              <label htmlFor="email" className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1.5">
                Email address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                  <Mail size={16} aria-hidden="true" />
                </div>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="name@thoorigai.in"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/60 pl-10 pr-4 py-2.5 sm:py-3 text-sm text-slate-900 placeholder:text-slate-500 transition-all focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10 shadow-xs"
                />
              </div>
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
              {loading ? 'Sending...' : 'Send reset link'}
            </button>
          </form>
        )}

        <div className="mt-8 pt-6 border-t border-slate-200/80 text-center">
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
