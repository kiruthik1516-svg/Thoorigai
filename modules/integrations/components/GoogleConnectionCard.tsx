'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, CheckCircle2, Link2, PlugZap, RefreshCw, Unplug } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { PillButton } from '@/components/ui/PillButton'
import { Tag } from '@/components/ui/Tag'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { apiClient } from '@/lib/api/client'
import { apiErrorMessage } from '@/lib/api/error-message'
import { formatIndiaDateTime } from '@/lib/dates'
import type { GoogleConnection } from '@/modules/integrations/google/service'
import { formatBytes, type GoogleOutcome } from '@/modules/integrations/outcomes'

type CheckResult =
  | { ok: true; email: string; storage: { usedBytes: number; limitBytes: number | null } }
  | { ok: false; reconnect: boolean; message: string }

const ACCESS = [
  ['Drive', 'create, rename, move and trash the course folders and files'],
  ['Forms', 'create quiz forms and read their responses and scores'],
] as const

export function GoogleConnectionCard({
  connection,
  configured,
  redirectUri,
  outcome,
}: {
  connection: GoogleConnection | null
  configured: boolean
  redirectUri: string
  outcome: GoogleOutcome | null
}) {
  const router = useRouter()
  const [checking, setChecking] = useState(false)
  const [check, setCheck] = useState<CheckResult | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [error, setError] = useState('')

  const runCheck = async () => {
    setChecking(true)
    setError('')
    try {
      const { data } = await apiClient.post<CheckResult, Record<string, never>>('/api/integrations/google/check', {})
      setCheck(data)
      router.refresh()
    } catch (failure) {
      setError(apiErrorMessage(failure, 'The check could not run.'))
    } finally {
      setChecking(false)
    }
  }

  const disconnect = async () => {
    setDisconnecting(true)
    setError('')
    try {
      await apiClient.post('/api/integrations/google/disconnect', {})
      setConfirming(false)
      setCheck(null)
      router.refresh()
    } catch (failure) {
      setError(apiErrorMessage(failure, 'Could not disconnect.'))
    } finally {
      setDisconnecting(false)
    }
  }

  const needsReconnect = connection?.status === 'needs_reconnect' || (check && !check.ok && check.reconnect)

  return (
    <div className="space-y-4 max-w-3xl">
      {outcome && (
        <p
          role={outcome.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm font-medium ${
            outcome.tone === 'error'
              ? 'border-[var(--danger)]/30 bg-[var(--danger-bg)] text-[var(--danger)]'
              : 'border-[var(--g5)] bg-[var(--g4)] text-[var(--g1b)]'
          }`}
        >
          {outcome.tone === 'error' ? (
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          )}
          {outcome.message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-[var(--danger)]">
          {error}
        </p>
      )}

      {!configured ? (
        <Card className="space-y-4">
          <div>
            <h2 className="text-base font-bold text-[var(--ink)]">Set up Google sign-in</h2>
            <p className="text-sm text-[var(--mute)] mt-1">
              A one-time setup in Google Cloud, using the academy’s master Gmail account.
            </p>
          </div>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-[var(--text)]">
            <li>Create a project in Google Cloud Console and turn on the Google Drive API and the Google Forms API.</li>
            <li>
              Set up the OAuth consent screen as “External”, add the master Gmail as a test user, then set the
              publishing status to “In production”. (In “Testing” the login expires every 7 days.)
            </li>
            <li>
              Create an OAuth client of type “Web application” and add this redirect URI:{' '}
              <code className="rounded bg-[var(--panel)] px-1.5 py-0.5 text-xs break-all">{redirectUri}</code>
            </li>
            <li>
              Add <code className="rounded bg-[var(--panel)] px-1.5 py-0.5 text-xs">GOOGLE_OAUTH_CLIENT_ID</code> and{' '}
              <code className="rounded bg-[var(--panel)] px-1.5 py-0.5 text-xs">GOOGLE_OAUTH_CLIENT_SECRET</code> in
              Vercel, then redeploy.
            </li>
          </ol>
        </Card>
      ) : !connection ? (
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--panel)] text-[var(--g1)] border border-[var(--border)]">
              <PlugZap size={18} />
            </span>
            <div>
              <h2 className="text-base font-bold text-[var(--ink)]">Not connected</h2>
              <p className="text-sm text-[var(--mute)]">Sign in with the master Gmail to let the dashboard use it.</p>
            </div>
          </div>
          <ul className="space-y-1 text-sm text-[var(--text)]">
            {ACCESS.map(([name, what]) => (
              <li key={name}>
                <strong>{name}:</strong> {what}.
              </li>
            ))}
          </ul>
          <a
            href="/api/integrations/google/connect"
            className="inline-flex items-center gap-2 rounded-full bg-[var(--g1)] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:opacity-90"
            style={{ textDecoration: 'none' }}
          >
            <Link2 size={15} />
            Connect Google account
          </a>
        </Card>
      ) : (
        <Card className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mute)]">Connected account</p>
              <h2 className="text-lg font-bold text-[var(--ink)] break-all">{connection.accountEmail}</h2>
            </div>
            {needsReconnect ? <Tag variant="danger">Needs reconnecting</Tag> : <Tag variant="success">Connected</Tag>}
          </div>

          {needsReconnect && (
            <p role="alert" className="flex items-start gap-2 text-sm font-medium text-[var(--danger)]">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              Google no longer accepts the saved login. Connect again to restore Drive and Forms.
              {connection.lastError ? ` (${connection.lastError})` : ''}
            </p>
          )}

          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold text-[var(--mute)]">Connected</dt>
              <dd className="text-[var(--text)]">{formatIndiaDateTime(connection.connectedAt)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--mute)]">Last checked</dt>
              <dd className="text-[var(--text)]">
                {connection.lastCheckedAt ? formatIndiaDateTime(connection.lastCheckedAt) : 'Not checked yet'}
              </dd>
            </div>
          </dl>

          {check?.ok && (
            <div className="space-y-1.5 rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-[var(--g1b)]">
                <CheckCircle2 size={15} /> Google accepted the login for {check.email}.
              </p>
              <p className="text-[var(--mute)]">
                Storage used: <strong className="text-[var(--text)]">{formatBytes(check.storage.usedBytes)}</strong>
                {check.storage.limitBytes ? ` of ${formatBytes(check.storage.limitBytes)}` : ''}. This is shared with
                Gmail and Photos.
              </p>
            </div>
          )}
          {check && !check.ok && (
            <p role="alert" className="text-sm font-medium text-[var(--danger)]">
              {check.message}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
            <PillButton
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={13} />}
              loading={checking}
              onClick={runCheck}
            >
              Test connection
            </PillButton>
            <a
              href="/api/integrations/google/connect"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--panel)]"
              style={{ textDecoration: 'none' }}
            >
              <Link2 size={13} />
              {needsReconnect ? 'Reconnect' : 'Connect a different account'}
            </a>
            <PillButton
              variant="ghost"
              size="sm"
              icon={<Unplug size={13} />}
              onClick={() => setConfirming(true)}
              className="ml-auto"
            >
              Disconnect
            </PillButton>
          </div>
        </Card>
      )}

      <ConfirmDialog
        isOpen={confirming}
        title="Disconnect the Google account?"
        description="The dashboard will stop reaching Drive and Forms. Files already in Drive are not touched, and you can connect again at any time."
        confirmText={disconnecting ? 'Disconnecting…' : 'Disconnect'}
        destructive
        onCancel={() => !disconnecting && setConfirming(false)}
        onConfirm={disconnect}
      />
    </div>
  )
}
