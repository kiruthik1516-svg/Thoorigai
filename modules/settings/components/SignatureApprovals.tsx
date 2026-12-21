'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, Clock, ShieldCheck, Trash2 } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PillButton } from '@/components/ui/PillButton'
import { apiErrorMessage } from '@/lib/api/error-message'
import { redirectIfMfaAsked } from '@/lib/auth/mfa-redirect'
import { roleLabels } from '@/lib/auth/permissions'
import type { ReviewedSignature } from '@/lib/signature/api'
import type { Role } from '@/lib/types'

type Where = { forInvoice: boolean; forCertificate: boolean; forLogSheet: boolean }

const SWITCHES: { key: keyof Where; label: string; document: string }[] = [
  { key: 'forInvoice', label: 'Invoices', document: 'invoice' },
  { key: 'forCertificate', label: 'Certificates', document: 'certificate' },
  { key: 'forLogSheet', label: 'Attendance log sheets', document: 'log-sheet' },
]

const sameWhere = (a: Where, b: Where) =>
  a.forInvoice === b.forInvoice && a.forCertificate === b.forCertificate && a.forLogSheet === b.forLogSheet

/**
 * Admin: the signatures team members saved. A new one waits here until an admin approves it, and the admin chooses
 * the documents it may appear on (the same switches change an approved one later). Declining removes it.
 */
export function SignatureApprovals() {
  const [rows, setRows] = useState<ReviewedSignature[] | null>(null)
  // What each row's switches show now, which may not be saved yet.
  const [drafts, setDrafts] = useState<Record<string, Where>>({})
  const [working, setWorking] = useState<string | null>(null)
  const [removing, setRemoving] = useState<ReviewedSignature | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/signatures')
    if (!response.ok) throw new Error('Could not load the signatures.')
    const body = (await response.json()) as { data: { signatures: ReviewedSignature[] } }
    setRows(body.data.signatures)
    setDrafts(
      Object.fromEntries(
        body.data.signatures.map((row) => [
          row.profileId,
          { forInvoice: row.forInvoice, forCertificate: row.forCertificate, forLogSheet: row.forLogSheet },
        ]),
      ),
    )
  }, [])

  useEffect(() => {
    let live = true
    load().catch((problem: unknown) => {
      if (live) {
        setRows([])
        setError(problem instanceof Error ? problem.message : 'Could not load the signatures.')
      }
    })
    return () => {
      live = false
    }
  }, [load])

  const act = async (row: ReviewedSignature, request: () => Promise<Response>, done: string, failed: string) => {
    setWorking(row.profileId)
    setError('')
    setNotice('')
    try {
      const response = await request()
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        if (redirectIfMfaAsked(body)) return
        throw new Error(apiErrorMessage(body, failed))
      }
      await load()
      setNotice(done)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : failed)
    } finally {
      setWorking(null)
    }
  }

  const approve = (row: ReviewedSignature) =>
    act(
      row,
      () =>
        fetch('/api/admin/signatures', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: row.profileId, ...drafts[row.profileId] }),
        }),
      row.status === 'approved' ? `Saved ${row.name}'s settings.` : `Approved ${row.name}'s signature.`,
      'Could not save that.',
    )

  const remove = (row: ReviewedSignature) => {
    setRemoving(null)
    return act(
      row,
      () =>
        fetch('/api/admin/signatures', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: row.profileId }),
        }),
      `Removed ${row.name}'s signature.`,
      'Could not remove that.',
    )
  }

  const waiting = rows?.filter((row) => row.status === 'pending').length ?? 0

  return (
    <Card className="p-6 sm:p-7 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-[var(--panel)] text-[var(--g1)] border border-[var(--border)] flex items-center justify-center">
          <ShieldCheck size={16} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[var(--ink)]">Team signatures</h3>
          <p className="text-xs text-[var(--mute)]">
            Approve a signature and choose the documents it may appear on.
            {waiting > 0 ? ` ${waiting} waiting for you.` : ''}
          </p>
        </div>
      </div>

      {rows === null && <p className="text-xs text-[var(--mute)]">Loading…</p>}
      {rows?.length === 0 && !error && <p className="text-xs text-[var(--mute)]">Nobody has saved a signature yet.</p>}

      <ul className="space-y-4">
        {rows?.map((row) => {
          const draft = drafts[row.profileId] ?? row
          const changed = !sameWhere(draft, row)
          const busy = working === row.profileId
          return (
            <li
              key={row.profileId}
              className="grid gap-4 rounded-2xl border border-[var(--border)] p-4 sm:grid-cols-[minmax(0,13rem)_1fr]"
            >
              <div className="space-y-2">
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <img src={row.image} alt={`${row.name}'s signature`} className="block max-h-20 w-auto max-w-full" />
                </div>
                <p className="text-sm font-bold text-[var(--ink)]">{row.name}</p>
                <p className="text-[11px] text-[var(--mute)]">{roleLabels[row.role as Role] ?? row.role}</p>
                {row.status === 'approved' ? (
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--g1b)]">
                    <CheckCircle2 size={14} /> Approved
                  </p>
                ) : (
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--warn,#b45309)]">
                    <Clock size={14} /> Waiting
                  </p>
                )}
              </div>

              <div className="space-y-3">
                <fieldset className="space-y-1.5">
                  <legend className="text-xs font-semibold text-[var(--ink)]">May appear on</legend>
                  {SWITCHES.map((item) => (
                    <label key={item.key} className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft[item.key]}
                        disabled={busy}
                        onChange={(e) =>
                          setDrafts((all) => ({
                            ...all,
                            [row.profileId]: { ...draft, [item.key]: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 accent-[var(--g1)]"
                      />
                      <span>
                        {item.label}
                        {row.olderDocuments.includes(item.document) && (
                          <span className="text-[var(--mute)]"> (has an older one on file; this replaces it)</span>
                        )}
                      </span>
                    </label>
                  ))}
                </fieldset>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <PillButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRemoving(row)}
                    disabled={busy}
                    icon={<Trash2 size={13} />}
                  >
                    {row.status === 'approved' ? 'Remove' : 'Decline'}
                  </PillButton>
                  {(row.status === 'pending' || changed) && (
                    <PillButton
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => void approve(row)}
                      loading={busy}
                    >
                      {row.status === 'pending' ? 'Approve' : 'Save'}
                    </PillButton>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      {error && (
        <div role="alert" className="flex items-center gap-2 text-xs font-medium text-[var(--danger)]">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center gap-2 text-xs font-medium text-[var(--g1b)]">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <ConfirmDialog
        isOpen={removing !== null}
        title={removing?.status === 'approved' ? 'Remove this signature?' : 'Decline this signature?'}
        description={
          removing
            ? `${removing.name}'s signature is deleted and stops appearing on documents. They can save another.`
            : undefined
        }
        destructive
        confirmText={removing?.status === 'approved' ? 'Remove' : 'Decline'}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && void remove(removing)}
      />
    </Card>
  )
}
