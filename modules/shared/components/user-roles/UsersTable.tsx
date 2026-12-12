'use client'

import Link from 'next/link'
import {
  Building,
  Check,
  KeyRound,
  Trash2,
  Clock,
  History,
  Mail,
  Phone,
  RotateCcw,
  Save,
  Search,
  Shield,
  UserCheck,
  UserCog,
  UserMinus,
  Smartphone,
} from 'lucide-react'
import type { Role } from '@/lib/types'
import { assignableRoles, can, canManageAccount, roleLabels } from '@/lib/auth/permissions'
import { Button } from '@/components/ui/button'
import type { FilterTab, UserProfile } from './model'
import { formatIndiaDate } from '@/lib/dates'

export function UsersTable({
  users,
  totalUsers,
  activeTab,
  search,
  onSearchChange,
  currentUserId,
  actorRole,
  savedRoles,
  pendingChanges,
  saving,
  approvingId,
  revokingUserId,
  onRoleSelect,
  onDiscard,
  onSave,
  onEdit,
  onRevokeAccess,
  onQuickApprove,
  onResetPassword,
  onRemove,
  onResetMfa,
}: {
  /** Users after the tab and search filters. */
  users: UserProfile[]
  totalUsers: number
  activeTab: FilterTab
  search: string
  onSearchChange: (value: string) => void
  currentUserId: string
  /** The signed-in user's role. Moderators manage staff and pending accounts only; admins manage everyone. */
  actorRole: Role
  /** Each user's role as saved on the server (rows may hold an unsaved selection). */
  savedRoles: Record<string, Role>
  pendingChanges: Record<string, Role>
  saving: boolean
  approvingId: string | null
  revokingUserId: string | null
  onRoleSelect: (userId: string, role: Role) => void
  onDiscard: () => void
  onSave: () => void
  onEdit: (user: UserProfile) => void
  onRevokeAccess: (userId: string) => void
  onQuickApprove: (userId: string, role: Role) => void
  onResetPassword: (user: UserProfile) => void
  onRemove: (user: UserProfile) => void
  onResetMfa?: (user: UserProfile) => void
}) {
  const changedCount = Object.keys(pendingChanges).length
  const hasChanges = changedCount > 0
  const giveableRoles = assignableRoles(actorRole)
  const canRemove = can(actorRole, 'users', 'delete')
  const canViewLog = can(actorRole, 'audit', 'read')
  // Two people can share a name; a short account ID tells their rows apart (the full ID is searchable).
  const nameCounts = users.reduce<Record<string, number>>((counts, user) => {
    const key = (user.full_name ?? '').trim().toLowerCase()
    counts[key] = (counts[key] ?? 0) + 1
    return counts
  }, {})

  return (
    <>
      {/* Top Controls: Instructions, Search, and Save Button */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 p-4 rounded-[22px] border border-[var(--border)] bg-[var(--card)] shadow-xs">
        <div className="space-y-1">
          <div>
            <span className="text-xs font-semibold text-[var(--ink)]">
              {hasChanges
                ? `${changedCount} unsaved role ${changedCount === 1 ? 'change' : 'changes'}`
                : 'All user roles synchronized'}
            </span>
          </div>
          <p className="text-xs text-[var(--mute)]">
            {actorRole === 'admin'
              ? 'Your own role cannot be changed here, and at least one admin must remain.'
              : 'You can approve, change and disable staff accounts. Only admins can change admin and moderator accounts.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--mute)] pointer-events-none"
            />
            <input
              aria-label="Search name, ID, or role"
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name, ID or role"
              className="w-full sm:w-60 pl-9 pr-3.5 py-2 border border-[var(--border)] rounded-full text-xs text-[var(--ink)] placeholder:text-[var(--mute)] focus:outline-none focus:ring-2 focus:ring-[var(--g1)] transition-colors bg-[var(--panel)]"
            />
          </div>

          <div className="flex items-center gap-2">
            {hasChanges && (
              <button
                type="button"
                onClick={onDiscard}
                disabled={saving || approvingId !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--panel)] transition-colors cursor-pointer"
              >
                <RotateCcw size={13} className="mr-1" />
                Discard
              </button>
            )}

            <button
              type="button"
              onClick={onSave}
              disabled={!hasChanges || saving || approvingId !== null}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[var(--g1)] text-white hover:opacity-90 transition-opacity shadow-xs cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                'Saving...'
              ) : (
                <>
                  <Save size={14} className="mr-1.5" />
                  Save changes
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Table wrapper with card styling */}
      <div
        className="stack-table pin-col-1 bg-[var(--card)] rounded-xl shadow-xs border border-[var(--border)] overflow-x-auto w-full"
        role="region"
        aria-label="Users and roles"
        tabIndex={0}
      >
        <table className="min-w-[640px] w-full divide-y divide-[var(--border)]">
          <caption className="sr-only">Users and assigned roles</caption>
          <thead className="bg-[var(--panel)]">
            <tr>
              <th
                scope="col"
                className="px-6 py-3.5 text-left text-xs font-semibold text-[var(--mute)] uppercase tracking-wider"
              >
                User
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
                Created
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
            {users.map((user) => {
              const isModified = pendingChanges[user.id] !== undefined
              const isSelf = user.id === currentUserId
              const isPending = user.role === 'pending'
              // Decided by the saved role, so picking "admin" in the list does not lock the row mid-edit.
              const manageable = canManageAccount(actorRole, savedRoles[user.id] ?? user.role)
              const isApproving = approvingId === user.id

              return (
                <tr
                  key={user.id}
                  className={`hover:bg-[var(--hover-bg)] transition-colors ${
                    isPending ? 'bg-amber-50/20' : isModified ? 'bg-amber-50/40' : ''
                  }`}
                >
                  <th scope="row" className="px-6 py-4 whitespace-nowrap text-left font-medium">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-heading)]">
                        {user.full_name || 'Unnamed user'}
                      </span>
                      {user.full_name && nameCounts[user.full_name.trim().toLowerCase()] > 1 && (
                        <span className="font-mono text-[11px] text-[var(--mute)]" title={`Account ID ${user.id}`}>
                          #{user.id.slice(0, 8)}
                        </span>
                      )}
                      {user.disabled_at && (
                        <span className="rounded border border-[var(--danger-border)] bg-[var(--danger-bg)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
                          Disabled
                        </span>
                      )}
                      {isSelf && (
                        <span className="rounded border border-[var(--border)] bg-[var(--panel)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--mute)]">
                          You
                        </span>
                      )}
                      {user.role === 'staff' && user.course_scope === 'assigned' && (
                        <span
                          className="rounded border border-[var(--border)] bg-[var(--panel)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--mute)]"
                          title="Sees only the courses assigned in Settings → Trainers"
                        >
                          Assigned courses only
                        </span>
                      )}
                      {isPending && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200">
                          <Clock size={10} className="text-amber-600" />
                          Awaiting approval
                        </span>
                      )}
                      {isModified && (
                        <span className="text-[11px] font-semibold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded border border-amber-200 animate-in fade-in">
                          Unsaved
                        </span>
                      )}
                    </div>
                    {(user.contact_details?.phone || user.contact_details?.email || user.metadata?.department) && (
                      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-[var(--mute)]">
                        {user.contact_details?.phone && (
                          <span className="inline-flex items-center gap-1 font-mono text-[var(--ink)] bg-[var(--panel)] px-1.5 py-0.5 rounded">
                            <Phone size={10} className="text-[var(--mute)]" />
                            {user.contact_details.phone}
                          </span>
                        )}
                        {user.contact_details?.email && (
                          <span className="inline-flex items-center gap-1 text-[var(--ink)]">
                            <Mail size={10} className="text-[var(--mute)]" />
                            {user.contact_details.email}
                          </span>
                        )}
                        {user.metadata?.department && (
                          <span className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--panel)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink)]">
                            <Building size={10} className="text-[var(--mute)]" />
                            {user.metadata.department}
                          </span>
                        )}
                      </div>
                    )}
                  </th>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <label className="sr-only" htmlFor={`role-${user.id}`}>
                      Role for {user.full_name || user.id}
                    </label>
                    <select
                      id={`role-${user.id}`}
                      className={`border rounded-lg px-2.5 py-1 text-sm font-medium transition-colors ${
                        isSelf || !manageable
                          ? // Locked (your own role, or an account you cannot manage): no arrow, so it reads as a label.
                            'appearance-none cursor-not-allowed border-transparent bg-[var(--panel)] text-[var(--mute)]'
                          : isPending
                            ? 'shadow-2xs border-amber-300 bg-amber-50/50 text-amber-900 font-semibold'
                            : isModified
                              ? 'shadow-2xs border-amber-400 bg-amber-50/60 text-amber-900 focus:ring-amber-500/20'
                              : 'shadow-2xs border-[var(--border)] bg-[var(--card)] text-[var(--ink)] focus:ring-[var(--g1)]/20'
                      }`}
                      value={user.role}
                      disabled={saving || approvingId !== null || isSelf || !manageable}
                      onChange={(event) => onRoleSelect(user.id, event.target.value as Role)}
                    >
                      {(['admin', 'moderator', 'staff', 'pending'] as const)
                        .filter((role) => role === user.role || (manageable && giveableRoles.includes(role)))
                        .map((role) => (
                          <option key={role} value={role}>
                            {roleLabels[role]}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs text-[var(--mute)] tabular-nums">
                    {formatIndiaDate(user.created_at)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right space-x-1.5">
                    {canViewLog && (
                      <Link
                        href={`/audit-log?userName=${encodeURIComponent(user.full_name || '')}&search=${encodeURIComponent(user.id)}`}
                        className="inline-flex items-center justify-center px-2.5 py-1 text-xs font-medium text-[var(--ink)] border border-[var(--border)] rounded-md hover:bg-[var(--hover-bg)] transition-colors"
                        title="View user activity and audit log"
                      >
                        <History size={13} className="mr-1 text-[var(--mute)]" />
                        Activity
                      </Link>
                    )}
                    {manageable && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onEdit(user)}
                        className="text-xs text-[var(--ink)] border-[var(--border)] hover:bg-[var(--hover-bg)] px-2.5 py-1"
                        title="Edit user settings, contact details & metadata"
                      >
                        <UserCog size={13} className="mr-1 text-[var(--mute)]" />
                        Edit
                      </Button>
                    )}
                    {!user.disabled_at && manageable && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={saving}
                        onClick={() => onResetPassword(user)}
                        className="text-xs text-[var(--ink)] border-[var(--border)] hover:bg-[var(--hover-bg)] px-2.5 py-1"
                        title="Email a reset link, or create one to hand over"
                      >
                        <KeyRound size={13} className="mr-1 text-[var(--mute)]" />
                        Reset password
                      </Button>
                    )}
                    {onResetMfa &&
                      !user.disabled_at &&
                      !isSelf &&
                      canRemove &&
                      ['admin', 'moderator'].includes(savedRoles[user.id] ?? user.role) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={() => onResetMfa(user)}
                          className="text-xs text-[var(--ink)] border-[var(--border)] hover:bg-[var(--hover-bg)] px-2.5 py-1"
                          title="For a lost or new phone: they set up a new sign-in code next time"
                        >
                          <Smartphone size={13} className="mr-1 text-[var(--mute)]" />
                          Reset sign-in code
                        </Button>
                      )}
                    {user.disabled_at && !isSelf && canRemove && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={saving}
                        onClick={() => onRemove(user)}
                        className="text-xs text-[var(--danger)] hover:bg-[var(--danger-bg)] px-2 py-1"
                        title="Permanently remove this former user (clears their details and frees their email)"
                      >
                        <Trash2 size={13} className="mr-1" />
                        Remove permanently
                      </Button>
                    )}
                    {!isSelf && user.role !== 'pending' && manageable && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={saving || revokingUserId === user.id}
                        onClick={() => onRevokeAccess(user.id)}
                        className="text-xs text-[var(--ink)] hover:bg-[var(--hover-bg)] px-2 py-1"
                        title="Stop this person signing in now. Their account moves to Pending until approved again."
                      >
                        <UserMinus size={13} className="mr-1 text-[var(--mute)]" />
                        {revokingUserId === user.id ? 'Removing access…' : 'Remove access'}
                      </Button>
                    )}
                    {isPending && (
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={saving || isApproving}
                          onClick={() => onQuickApprove(user.id, 'staff')}
                          className="text-xs font-semibold border-[var(--g5)] bg-[var(--g4)] hover:bg-[var(--g4)] text-[var(--g1b)] shadow-2xs"
                          title="Approve user with Staff privileges"
                        >
                          {isApproving ? (
                            'Approving...'
                          ) : (
                            <>
                              <UserCheck size={14} className="mr-1" />
                              Approve as staff
                            </>
                          )}
                        </Button>
                        {giveableRoles.includes('admin') && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={saving || isApproving}
                            onClick={() => onQuickApprove(user.id, 'admin')}
                            className="text-xs font-semibold !bg-[var(--g1)] hover:!bg-[var(--g1b)] !text-white shadow-2xs px-2.5 py-1"
                            title="Approve user with Administrator privileges"
                          >
                            {isApproving ? (
                              'Approving...'
                            ) : (
                              <>
                                <Shield size={13} className="mr-1" />
                                Approve as admin
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
            {users.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center text-sm text-[var(--mute)]">
                  {activeTab === 'pending' ? (
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="w-10 h-10 rounded-full bg-[var(--g4)] text-[var(--g1)] flex items-center justify-center">
                        <Check size={20} />
                      </div>
                      <p className="font-medium text-[var(--text-heading)]">No pending approvals</p>
                      <p className="text-xs text-[var(--mute)]">
                        Everyone who has registered has been approved or reviewed.
                      </p>
                    </div>
                  ) : totalUsers === 0 ? (
                    'No users found.'
                  ) : (
                    'No users match your search.'
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Sticky/bottom Action Bar when changes exist on longer tables */}
      {hasChanges && (
        <div className="flex items-center justify-between p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 text-xs shadow-xs animate-in fade-in">
          <span className="font-medium text-amber-900">
            You have {changedCount} pending role {changedCount === 1 ? 'change' : 'changes'}. Click &quot;Save
            changes&quot; to apply.
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onDiscard}
              disabled={saving || approvingId !== null}
              className="text-xs text-amber-900 hover:bg-amber-100"
            >
              Discard
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={onSave}
              disabled={saving || approvingId !== null}
              className="text-xs font-semibold shadow-xs"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
