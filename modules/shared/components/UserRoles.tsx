'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, Check } from 'lucide-react'
import type { Role } from '@/lib/types'
import { can } from '@/lib/auth/permissions'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { apiErrorMessage } from '@/lib/api/error-message'
import { redirectIfMfaAsked } from '@/lib/auth/mfa-redirect'
import {
  filterUsers,
  initialFilterTab,
  isActiveInvite,
  pendingRoleChanges,
  type FilterTab,
  type UserDetailsPayload,
  type UserProfile,
} from './user-roles/model'
import { useInviteCodes } from './user-roles/useInviteCodes'
import { RoleFilterTabs } from './user-roles/RoleFilterTabs'
import { InviteCodesPanel } from './user-roles/InviteCodesPanel'
import { UsersTable } from './user-roles/UsersTable'
import { GenerateInviteModal } from './user-roles/GenerateInviteModal'
import { EditUserModal } from './user-roles/EditUserModal'
import { ResetPasswordModal } from './user-roles/ResetPasswordModal'
import { IncompleteRemovalsNotice } from './user-roles/IncompleteRemovalsNotice'
import { RELEASE_EMAIL_STAGE, type IncompleteRemoval } from '@/lib/users/removal'

/** Calls the remove endpoint; reports whether only the sign-in (email release) step failed. */
async function postRemoval(
  userId: string,
): Promise<{ ok: true } | { ok: false; message: string; releaseFailed: boolean }> {
  const res = await fetch('/api/admin/users/remove', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  })
  if (res.ok) return { ok: true }
  const result = await res.json().catch(() => null)
  redirectIfMfaAsked(result)
  const stage = (result as { error?: { details?: { stage?: string } } } | null)?.error?.details?.stage
  return {
    ok: false,
    message: apiErrorMessage(result, 'Failed to remove the user.'),
    releaseFailed: stage === RELEASE_EMAIL_STAGE,
  }
}

async function patchUser(body: Record<string, unknown>, fallback: string) {
  const res = await fetch('/api/admin/users', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = await res.json().catch(() => null)
  if (!res.ok) {
    redirectIfMfaAsked(result)
    throw new Error(apiErrorMessage(result, fallback))
  }
}

export function UserRoles({
  users,
  currentUserId,
  actorRole,
  initialFilter,
  incompleteRemovals,
}: {
  users: UserProfile[]
  currentUserId: string
  /** The signed-in user's role: moderators manage staff and pending accounts only. */
  actorRole: Role
  initialFilter?: string
  /** Removed accounts whose sign-in email is still held; loaded from the remove endpoint when omitted. */
  incompleteRemovals?: IncompleteRemoval[]
}) {
  // savedRows mirror the server; rows hold unsaved role selections.
  const [savedRows, setSavedRows] = useState<UserProfile[]>(users)
  const [rows, setRows] = useState<UserProfile[]>(users)
  const [search, setSearch] = useState('')
  const [activeTab, setActiveTab] = useState<FilterTab>(initialFilterTab(initialFilter))
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [approvingId, setApprovingId] = useState<string | null>(null)
  const [showGenerateModal, setShowGenerateModal] = useState(false)
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null)
  const [revokingUserId, setRevokingUserId] = useState<string | null>(null)
  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null)
  const [removeTarget, setRemoveTarget] = useState<UserProfile | null>(null)
  const [mfaTarget, setMfaTarget] = useState<UserProfile | null>(null)
  const [removing, setRemoving] = useState(false)
  const [incomplete, setIncomplete] = useState<IncompleteRemoval[]>(incompleteRemovals ?? [])

  // Removals whose email step failed are no longer in `users`; ask the remove endpoint for them.
  useEffect(() => {
    if (incompleteRemovals || !can(actorRole, 'users', 'delete')) return
    let cancelled = false
    fetch('/api/admin/users/remove')
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { incomplete?: IncompleteRemoval[] } } | null) => {
        const found = body?.data?.incomplete
        if (!cancelled && found?.length) {
          setIncomplete((current) => [...current, ...found.filter((f) => !current.some((c) => c.id === f.id))])
        }
      })
      .catch(() => {
        // The list is a convenience; the Users page works without it.
      })
    return () => {
      cancelled = true
    }
  }, [incompleteRemovals, actorRole])
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserProfile | null>(null)
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null)

  const flashSuccess = (message: string, durationMs: number) => {
    setSuccess(message)
    setTimeout(() => setSuccess(''), durationMs)
  }
  const invites = useInviteCodes({ onError: setError, onSuccess: flashSuccess })

  const handleResetMfa = async () => {
    const target = mfaTarget
    if (!target) return
    setMfaTarget(null)
    setError('')
    const res = await fetch('/api/admin/users/mfa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: target.id }),
    })
    if (res.ok) {
      flashSuccess('Sign-in code reset. They set up a new one the next time they sign in.', 5000)
      return
    }
    const result = await res.json().catch(() => null)
    if (!redirectIfMfaAsked(result)) setError(apiErrorMessage(result, 'Could not reset the sign-in code.'))
  }

  /** Applies a saved change to both the saved and the edited rows. */
  const updateUser = (userId: string, change: (user: UserProfile) => UserProfile) => {
    const apply = (user: UserProfile) => (user.id === userId ? change(user) : user)
    setRows((current) => current.map(apply))
    setSavedRows((current) => current.map(apply))
  }

  const pendingChanges = pendingRoleChanges(rows, savedRows)
  const changedCount = Object.keys(pendingChanges).length

  const handleSaveUserDetails = async (payload: UserDetailsPayload) => {
    if (!editingUser) return
    setError('')
    setSuccess('')
    try {
      await patchUser({ userId: editingUser.id, ...payload }, 'Failed to update user settings.')
      updateUser(editingUser.id, (user) => ({
        ...user,
        full_name: payload.fullName,
        contact_details: payload.contactDetails,
        metadata: payload.metadata,
        ...(payload.courseScope ? { course_scope: payload.courseScope } : {}),
      }))
      setEditingUser(null)
      flashSuccess(`Updated contact details and metadata for ${payload.fullName || editingUser.id}.`, 5000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user settings.')
    }
  }

  const handleRevokeUserAccess = async (userId: string) => {
    setRevokingUserId(userId)
    setError('')
    try {
      await patchUser({ userId, role: 'pending' }, 'Failed to revoke user access.')
      updateUser(userId, (user) => ({ ...user, role: 'pending' as Role }))
      if (editingUser?.id === userId) {
        setEditingUser((prev) => (prev ? { ...prev, role: 'pending' as Role } : null))
      }
      flashSuccess('User access has been revoked. Account is now set to Pending approval.', 5000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke user access.')
    } finally {
      setRevokingUserId(null)
    }
  }

  const dropRow = (userId: string) => {
    setRows((current) => current.filter((row) => row.id !== userId))
    setSavedRows((current) => current.filter((row) => row.id !== userId))
  }

  const handleRemovePermanently = async () => {
    if (!removeTarget) return
    const target = removeTarget
    setRemoving(true)
    setError('')
    try {
      const outcome = await postRemoval(target.id)
      if (outcome.ok) {
        dropRow(target.id)
        flashSuccess(
          `"${target.full_name || 'The user'}" was permanently removed and their email can be used again.`,
          6000,
        )
      } else {
        if (outcome.releaseFailed) {
          // The profile is already cleared: it leaves the list and waits under "Removal incomplete".
          dropRow(target.id)
          setIncomplete((current) =>
            current.some((r) => r.id === target.id)
              ? current
              : [{ id: target.id, removedAt: new Date().toISOString() }, ...current],
          )
        }
        setError(outcome.message)
      }
    } catch {
      setError('Failed to remove the user.')
    } finally {
      setRemoveTarget(null)
      setRemoving(false)
    }
  }

  const handleRetryRemoval = async (userId: string) => {
    setRetryingId(userId)
    setError('')
    try {
      const outcome = await postRemoval(userId)
      if (outcome.ok) {
        setIncomplete((current) => current.filter((r) => r.id !== userId))
        flashSuccess('Removal finished: the sign-in email has been released and can be used again.', 6000)
      } else {
        setError(outcome.message)
      }
    } catch {
      setError('Failed to retry the removal.')
    } finally {
      setRetryingId(null)
    }
  }

  const handleRemoveUser = async () => {
    if (!confirmDeleteUser) return
    const userId = confirmDeleteUser.id
    setDeletingUserId(userId)
    setError('')
    try {
      const res = await fetch(`/api/admin/users?userId=${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      })
      const result = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(apiErrorMessage(result, 'Failed to disable user account.'))
      }
      const disabledAt = new Date().toISOString()
      updateUser(userId, (user) => ({ ...user, role: 'pending' as Role, disabled_at: user.disabled_at ?? disabledAt }))
      if (editingUser?.id === userId) {
        setEditingUser(null)
      }
      setConfirmDeleteUser(null)
      flashSuccess(
        `User "${confirmDeleteUser.full_name || userId}" has been disabled. Their history stays in the audit log; approve them again to restore access.`,
        5000,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disable user.')
    } finally {
      setDeletingUserId(null)
    }
  }

  const handleRoleSelect = (userId: string, newRole: Role) => {
    setError('')
    setSuccess('')
    setRows((current) => current.map((row) => (row.id === userId ? { ...row, role: newRole } : row)))
  }

  const handleDiscard = () => {
    setRows(savedRows)
    setError('')
    setSuccess('')
  }

  const handleQuickApprove = async (userId: string, role: Role) => {
    const selectedUser = rows.find((r) => r.id === userId)
    setApprovingId(userId)
    setError('')
    setSuccess('')
    try {
      await patchUser({ userId, role }, `Failed to approve user ${userId}.`)
      updateUser(userId, (user) => ({ ...user, role, disabled_at: null }))
      flashSuccess(
        `Approved ${selectedUser?.full_name || 'user'} as ${role.toUpperCase()}. Access has been activated.`,
        6000,
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Approval failed. Please try again.')
    } finally {
      setApprovingId(null)
    }
  }

  const handleSave = async () => {
    if (changedCount === 0) return
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await Promise.all(
        Object.entries(pendingChanges).map(([userId, role]) =>
          patchUser({ userId, role }, `Failed to update role for user ${userId}.`),
        ),
      )
      setSavedRows(rows)
      flashSuccess(
        changedCount === 1
          ? 'User role updated successfully. The change was recorded in the audit log.'
          : `${changedCount} user roles updated successfully. Changes were recorded in the audit log.`,
        5000,
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Role update failed. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const counts = {
    all: rows.length,
    pending: rows.filter((r) => r.role === 'pending').length,
    staff: rows.filter((r) => r.role === 'staff').length,
    moderator: rows.filter((r) => r.role === 'moderator').length,
    admin: rows.filter((r) => r.role === 'admin').length,
    activeInvites: invites.inviteCodes.filter((code) => isActiveInvite(code)).length,
  }

  return (
    <section className="space-y-6">
      <RoleFilterTabs
        activeTab={activeTab}
        onChange={setActiveTab}
        counts={counts}
        onGenerateInvite={() => setShowGenerateModal(true)}
      />

      {/* Notifications */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 animate-in fade-in"
        >
          <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-center gap-2.5 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 animate-in fade-in"
        >
          <Check size={16} className="shrink-0 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      <IncompleteRemovalsNotice removals={incomplete} retryingId={retryingId} onRetry={handleRetryRemoval} />

      {activeTab === 'invites' ? (
        <InviteCodesPanel
          inviteCodes={invites.inviteCodes}
          loading={invites.loading}
          revokingId={invites.revokingId}
          onRevoke={invites.revoke}
          onNewCode={() => setShowGenerateModal(true)}
        />
      ) : (
        <UsersTable
          users={filterUsers(rows, activeTab, search)}
          totalUsers={rows.length}
          activeTab={activeTab}
          search={search}
          onSearchChange={setSearch}
          currentUserId={currentUserId}
          actorRole={actorRole}
          savedRoles={Object.fromEntries(savedRows.map((row) => [row.id, row.role]))}
          pendingChanges={pendingChanges}
          saving={saving}
          approvingId={approvingId}
          revokingUserId={revokingUserId}
          onResetPassword={setResetTarget}
          onRemove={setRemoveTarget}
          onResetMfa={setMfaTarget}
          onRoleSelect={handleRoleSelect}
          onDiscard={handleDiscard}
          onSave={handleSave}
          onEdit={setEditingUser}
          onRevokeAccess={handleRevokeUserAccess}
          onQuickApprove={handleQuickApprove}
        />
      )}

      {showGenerateModal && (
        <GenerateInviteModal
          actorRole={actorRole}
          onGenerate={invites.generate}
          onClose={() => setShowGenerateModal(false)}
        />
      )}

      {editingUser && (
        <EditUserModal
          user={editingUser}
          currentUserId={currentUserId}
          revokingUserId={revokingUserId}
          deletingUserId={deletingUserId}
          onClose={() => setEditingUser(null)}
          onSave={handleSaveUserDetails}
          onRevokeAccess={handleRevokeUserAccess}
          onRequestDisable={setConfirmDeleteUser}
          canViewLog={can(actorRole, 'audit', 'read')}
        />
      )}

      {resetTarget && <ResetPasswordModal user={resetTarget} onClose={() => setResetTarget(null)} />}

      {mfaTarget && (
        <ConfirmDialog
          isOpen={true}
          title={`Reset the sign-in code for "${mfaTarget.full_name || mfaTarget.id}"?`}
          description="Use this when they have lost or changed their phone. Check it is really them asking. They set up a new code the next time they sign in."
          confirmText="Reset sign-in code"
          cancelText="Cancel"
          destructive={true}
          onConfirm={handleResetMfa}
          onCancel={() => setMfaTarget(null)}
        />
      )}

      {removeTarget && (
        <ConfirmDialog
          isOpen={true}
          title={`Permanently remove "${removeTarget.full_name || removeTarget.id}"?`}
          description="Use this for someone who has left and will not return. Their name, contact details and notifications are erased, they are taken off every course, and their email can be used again. Their past activity stays in the audit log as 'Former staff member'. This cannot be undone."
          confirmText={removing ? 'Removing...' : 'Remove permanently'}
          cancelText="Cancel"
          destructive={true}
          onConfirm={handleRemovePermanently}
          onCancel={() => !removing && setRemoveTarget(null)}
        />
      )}

      {confirmDeleteUser && (
        <ConfirmDialog
          isOpen={true}
          title={`Disable User "${confirmDeleteUser.full_name || confirmDeleteUser.id}"?`}
          description="This signs the user out of the dashboard and blocks future sign-ins. Their profile and everything they did stay in the audit log. You can restore access later by approving them again."
          confirmText={deletingUserId ? 'Disabling...' : 'Disable User'}
          cancelText="Cancel"
          destructive={true}
          onConfirm={handleRemoveUser}
          onCancel={() => !deletingUserId && setConfirmDeleteUser(null)}
        />
      )}
    </section>
  )
}
