'use client'

import { useState } from 'react'
import { Check, Copy, ExternalLink, KeyRound, Plus, Trash2 } from 'lucide-react'
import type { InviteCode } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { inviteSignupUrl, inviteStatus } from './model'
import { useCopyFeedback } from './useCopyFeedback'
import { formatIndiaDate } from '@/lib/dates'

export function InviteCodesPanel({
  inviteCodes,
  loading,
  revokingId,
  onRevoke,
  onNewCode,
}: {
  inviteCodes: InviteCode[]
  loading: boolean
  revokingId: string | null
  onRevoke: (id: string) => void
  onNewCode: () => void
}) {
  const { copy, copiedCodeId, copiedLinkId } = useCopyFeedback()
  // Redeemed codes are history (the audit log keeps them); the list leads with codes you can still act on.
  const [showRedeemed, setShowRedeemed] = useState(false)
  const redeemedCount = inviteCodes.filter((invite) => invite.isUsed).length
  const visibleCodes = showRedeemed ? inviteCodes : inviteCodes.filter((invite) => !invite.isUsed)

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl border border-[var(--border)] bg-[var(--card)] text-xs">
        <div>
          <p className="font-semibold text-[var(--text-heading)] flex items-center gap-1.5 text-sm">
            <KeyRound size={16} className="text-[var(--g1)]" />
            Invite codes
          </p>
          <p className="text-[var(--mute)] mt-0.5 text-xs">
            Each code works once and expires on its own. Someone who signs up with an active code gets access straight
            away, without waiting for approval.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={onNewCode}
          className="text-xs font-semibold !bg-[var(--g1)] hover:!bg-[var(--g1b)] !text-white shrink-0"
        >
          <Plus size={13} className="mr-1" />
          New code
        </Button>
      </div>

      {redeemedCount > 0 && (
        <label className="flex w-fit cursor-pointer items-center gap-2 text-xs text-[var(--mute)]">
          <input
            type="checkbox"
            checked={showRedeemed}
            onChange={(event) => setShowRedeemed(event.target.checked)}
            className="h-3.5 w-3.5 accent-[var(--g1)]"
          />
          Show {redeemedCount} redeemed {redeemedCount === 1 ? 'code' : 'codes'}
        </label>
      )}

      <div
        className="stack-table bg-[var(--card)] rounded-xl shadow-xs border border-[var(--border)] overflow-x-auto w-full"
        role="region"
        aria-label="One-time invite codes"
        tabIndex={0}
      >
        <table className="min-w-[640px] w-full divide-y divide-[var(--border)]">
          <thead className="bg-[var(--panel)]">
            <tr>
              <th
                scope="col"
                className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--mute)] uppercase tracking-wider"
              >
                Code
              </th>
              <th
                scope="col"
                className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--mute)] uppercase tracking-wider"
              >
                Role
              </th>
              <th
                scope="col"
                className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--mute)] uppercase tracking-wider"
              >
                Recipient
              </th>
              <th
                scope="col"
                className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--mute)] uppercase tracking-wider"
              >
                Status
              </th>
              <th
                scope="col"
                className="px-6 py-3.5 text-right text-xs font-semibold text-[var(--mute)] uppercase tracking-wider"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-[var(--card)] divide-y divide-[var(--border)]">
            {visibleCodes.map((invite) => {
              const status = inviteStatus(invite)
              const isRevoking = revokingId === invite.id
              const isCopiedCode = copiedCodeId === invite.id
              const isCopiedLink = copiedLinkId === invite.id

              return (
                <tr key={invite.id} className="hover:bg-[var(--hover-bg)] transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs bg-[var(--panel)] text-[var(--ink)] px-2 py-1 rounded border border-[var(--border)] tracking-wide select-all">
                        {invite.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => copy(invite.code, invite.id, 'code')}
                        className="p-1 rounded text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--panel)]"
                        title="Copy code"
                        aria-label={`Copy code ${invite.code}`}
                      >
                        {isCopiedCode ? <Check size={13} className="text-[var(--g1)]" /> : <Copy size={13} />}
                      </button>
                    </div>
                    <span className="text-[11px] text-[var(--mute)] block mt-0.5">
                      Created {formatIndiaDate(invite.createdAt)}
                    </span>
                  </td>

                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="inline-flex items-center rounded border border-[var(--border)] bg-[var(--panel)] px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--ink)]">
                      {invite.role}
                    </span>
                  </td>

                  <td className="px-6 py-4 whitespace-nowrap text-xs text-[var(--mute)]">
                    {invite.recipientEmail ? (
                      <span className="font-mono font-medium text-[var(--ink)]">{invite.recipientEmail}</span>
                    ) : (
                      <span className="text-[var(--mute)]">Anyone with the code</span>
                    )}
                  </td>

                  <td className="px-6 py-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${status.badge}`}
                    >
                      {status.label}
                    </span>
                    <span className="text-[11px] text-[var(--mute)] block mt-0.5">{status.detail}</span>
                  </td>

                  <td className="px-6 py-4 whitespace-nowrap text-right space-x-1.5">
                    {!invite.isUsed ? (
                      <>
                        {new Date(invite.expiresAt).getTime() > Date.now() && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => copy(inviteSignupUrl(invite.code), invite.id, 'link')}
                            className="text-xs border-[var(--border)] hover:bg-[var(--hover-bg)]"
                          >
                            {isCopiedLink ? (
                              <>
                                <Check size={13} className="mr-1 text-[var(--g1)]" /> Copied
                              </>
                            ) : (
                              <>
                                <ExternalLink size={13} className="mr-1" /> Copy link
                              </>
                            )}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isRevoking}
                          onClick={() => onRevoke(invite.id)}
                          className="text-xs text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                        >
                          <Trash2 size={13} className="mr-1" />
                          {isRevoking ? 'Revoking...' : 'Revoke'}
                        </Button>
                      </>
                    ) : (
                      <span className="text-xs text-[var(--mute)]">—</span>
                    )}
                  </td>
                </tr>
              )
            })}

            {visibleCodes.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-sm text-[var(--mute)]">
                  {loading ? (
                    'Loading invite codes...'
                  ) : (
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-10 h-10 rounded-full bg-[var(--g4)] text-[var(--g1)] flex items-center justify-center">
                        <KeyRound size={20} />
                      </div>
                      <p className="font-semibold text-[var(--text-heading)]">
                        {redeemedCount > 0 ? 'No unused invite codes' : 'No invite codes yet'}
                      </p>
                      <p className="text-xs text-[var(--mute)]">
                        {redeemedCount > 0
                          ? 'Every code so far has been redeemed. Create a new one to invite someone.'
                          : 'Create a one-time code to let someone sign up with access ready.'}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={onNewCode}
                        className="text-xs font-semibold !bg-[var(--g1)] hover:!bg-[var(--g1b)] !text-white mt-2"
                      >
                        <Plus size={13} className="mr-1" />
                        New code
                      </Button>
                    </div>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
