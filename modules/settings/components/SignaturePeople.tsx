'use client'

import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { UserPlus, Users } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PillButton } from '@/components/ui/PillButton'
import { normalizeName, type SignatoryPerson } from '@/lib/signatories'
import type { ReviewedSignature } from '@/lib/signature/api'
import { signaturePeople, type SignaturePerson } from '@/lib/signature/people'
import { jsonRequest, sendSignatureRequest } from '../signature-request'
import { useOpenPhoto } from '../use-open-photo'
import { SignatureEditor, SignatureMessages } from './SignatureEditor'
import { SignaturePhotoPicker } from './SignaturePhotoPicker'
import {
  NamedSwitches,
  SignaturePersonRow,
  anyNamedDocument,
  type NamedWhere,
  type OwnWhere,
  type SignatureRowActions,
} from './SignaturePersonRow'

const LOAD_FAILED = 'Could not load the signatures.'

/**
 * Admin: everyone who signs, one row for each person. A team member's own signature waits here until an admin
 * approves it, and the admin chooses the documents it may appear on. A signature kept by name (for people who do not
 * sign in, and older ones) sits in the same row as the person it belongs to: choose the documents, replace the
 * picture, or remove it. Add a person from a photo. Pictures are cleaned here in the browser, exactly as for your
 * own signature, and only the finished signature is saved.
 */
export function SignaturePeople() {
  const [reviewed, setReviewed] = useState<ReviewedSignature[] | null>(null)
  const [named, setNamed] = useState<SignatoryPerson[] | null>(null)
  // What each row's switches show now, which may not be saved yet: by profile id, and by normalised name.
  const [ownDrafts, setOwnDrafts] = useState<Record<string, OwnWhere>>({})
  const [namedDrafts, setNamedDrafts] = useState<Record<string, NamedWhere>>({})
  // The row being saved (its key), or 'new' for the person being added.
  const [working, setWorking] = useState<string | null>(null)
  const [decline, setDecline] = useState<ReviewedSignature | null>(null)
  const [removing, setRemoving] = useState<SignatoryPerson | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newWhere, setNewWhere] = useState<NamedWhere>({ forInvoice: false, forCertificate: false })
  const nameId = useId()

  // The picture being framed: for the person named in `replacing`, or (null) for the one being added.
  const { photo, open, close } = useOpenPhoto()
  const [replacing, setReplacing] = useState<string | null>(null)

  const people = useMemo(() => signaturePeople(reviewed ?? [], named ?? []), [reviewed, named])

  const load = useCallback(async () => {
    const [accounts, kept] = await Promise.allSettled([
      sendSignatureRequest<{ signatures: ReviewedSignature[] }>('/api/admin/signatures', undefined, LOAD_FAILED),
      sendSignatureRequest<{ people: SignatoryPerson[] }>('/api/admin/signatories', undefined, LOAD_FAILED),
    ])
    if (accounts.status === 'fulfilled' && accounts.value) {
      const rows = accounts.value.data.signatures
      setReviewed(rows)
      setOwnDrafts(
        Object.fromEntries(
          rows.map((row) => [
            row.profileId,
            { forInvoice: row.forInvoice, forCertificate: row.forCertificate, forLogSheet: row.forLogSheet },
          ]),
        ),
      )
    }
    if (kept.status === 'fulfilled' && kept.value) {
      const list = kept.value.data.people
      setNamed(list)
      setNamedDrafts(
        Object.fromEntries(
          list.map((p) => [normalizeName(p.name), { forInvoice: p.forInvoice, forCertificate: p.forCertificate }]),
        ),
      )
    }
    // Whatever could not be loaded shows as empty, with the reason.
    if (accounts.status === 'rejected' || kept.status === 'rejected') {
      setReviewed((rows) => rows ?? [])
      setNamed((list) => list ?? [])
      throw new Error(LOAD_FAILED)
    }
  }, [])

  useEffect(() => {
    let live = true
    load().catch((problem: unknown) => {
      if (live) setError(problem instanceof Error ? problem.message : LOAD_FAILED)
    })
    return () => {
      live = false
    }
  }, [load])

  /** Runs a change, then reloads the list. Returns whether it went through. */
  const act = async (who: string, request: () => Promise<unknown>, done: string, failed: string) => {
    setWorking(who)
    setError('')
    setNotice('')
    try {
      if (!(await request())) return false
      await load()
      setNotice(done)
      return true
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : failed)
      return false
    } finally {
      setWorking(null)
    }
  }

  const putNamed = (body: { name: string; image?: string } & NamedWhere, failed: string) =>
    sendSignatureRequest('/api/admin/signatories', jsonRequest('PUT', body), failed)

  const approve = (person: SignaturePerson) => {
    const own = person.own
    if (!own) return
    const draft = ownDrafts[own.profileId] ?? own
    void act(
      person.key,
      () =>
        sendSignatureRequest(
          '/api/admin/signatures',
          jsonRequest('PATCH', {
            profileId: own.profileId,
            forInvoice: draft.forInvoice,
            forCertificate: draft.forCertificate,
            forLogSheet: draft.forLogSheet,
          }),
          'Could not save that.',
        ),
      own.status === 'approved' ? `Saved ${own.name}’s settings.` : `Approved ${own.name}’s signature.`,
      'Could not save that.',
    )
  }

  const declineOwn = (own: ReviewedSignature, key: string) => {
    setDecline(null)
    return act(
      key,
      () =>
        sendSignatureRequest(
          '/api/admin/signatures',
          jsonRequest('DELETE', { profileId: own.profileId }),
          'Could not remove that.',
        ),
      `Removed ${own.name}’s signature.`,
      'Could not remove that.',
    )
  }

  const saveNamedDocuments = (person: SignaturePerson) => {
    const kept = person.named
    if (!kept) return
    const draft = namedDrafts[normalizeName(kept.name)] ?? kept
    void act(
      person.key,
      () =>
        putNamed(
          { name: kept.name, forInvoice: draft.forInvoice, forCertificate: draft.forCertificate },
          'Could not save that.',
        ),
      `Saved ${kept.name}’s settings.`,
      'Could not save that.',
    )
  }

  const keyOfNamed = (name: string) =>
    people.find((p) => p.named && normalizeName(p.named.name) === normalizeName(name))?.key ??
    `name:${normalizeName(name)}`

  const saveReplacement = async (image: string) => {
    const kept = named?.find((p) => p.name === replacing)
    if (!kept) return
    const saved = await act(
      keyOfNamed(kept.name),
      () =>
        putNamed(
          { name: kept.name, image, forInvoice: kept.forInvoice, forCertificate: kept.forCertificate },
          'Could not save the picture.',
        ),
      `Saved the new picture for ${kept.name}.`,
      'Could not save the picture.',
    )
    if (saved) {
      close()
      setReplacing(null)
    }
  }

  const saveNew = async (image: string) => {
    const name = newName.trim().replace(/\s+/g, ' ')
    const saved = await act(
      'new',
      () => putNamed({ name, image, ...newWhere }, 'Could not save the signature.'),
      `Saved ${name}’s signature.`,
      'Could not save the signature.',
    )
    if (saved) {
      close()
      setAdding(false)
      setNewName('')
      setNewWhere({ forInvoice: false, forCertificate: false })
    }
  }

  const removeNamed = (kept: SignatoryPerson) => {
    setRemoving(null)
    return act(
      keyOfNamed(kept.name),
      () =>
        sendSignatureRequest(
          '/api/admin/signatories',
          jsonRequest('DELETE', { name: kept.name }),
          'Could not remove that.',
        ),
      `Removed ${kept.name}’s signature.`,
      'Could not remove that.',
    )
  }

  const stopEditing = () => {
    close()
    setReplacing(null)
  }
  const clearMessages = () => {
    setError('')
    setNotice('')
  }

  const actionsFor = (person: SignaturePerson): SignatureRowActions => ({
    setOwnDraft: (next) => person.own && setOwnDrafts((all) => ({ ...all, [person.own!.profileId]: next })),
    approve: () => approve(person),
    decline: () => setDecline(person.own),
    setNamedDraft: (next) =>
      person.named && setNamedDrafts((all) => ({ ...all, [normalizeName(person.named!.name)]: next })),
    saveNamed: () => saveNamedDocuments(person),
    removeNamed: () => setRemoving(person.named),
    replaceStart: clearMessages,
    replaceOpen: (source) => {
      setAdding(false)
      setReplacing(person.named?.name ?? null)
      open(source)
    },
    replaceError: setError,
  })

  const framing = photo !== null
  const replacingPerson = replacing === null ? null : (named?.find((p) => p.name === replacing) ?? null)
  const newReady = newName.trim() !== '' && anyNamedDocument(newWhere)
  const waiting = reviewed?.filter((row) => row.status === 'pending').length ?? 0
  const loaded = reviewed !== null && named !== null
  const messages = <SignatureMessages error={error} notice={notice} />
  const declineKey = decline
    ? (people.find((p) => p.own?.profileId === decline.profileId)?.key ?? decline.profileId)
    : ''

  return (
    <Card className="p-6 sm:p-7 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-[var(--panel)] text-[var(--g1)] border border-[var(--border)] flex items-center justify-center">
          <Users size={16} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[var(--ink)]">Who signs</h3>
          <p className="text-xs text-[var(--mute)]">
            One row for each person. Approve the signature a team member saved and choose the documents it may appear
            on, or keep one by name for someone who does not sign in. A team member’s own approved signature takes the
            place of the one kept by name for the documents it is on.
            {waiting > 0 ? ` ${waiting} waiting for you.` : ''}
          </p>
        </div>
      </div>

      {!loaded && <p className="text-xs text-[var(--mute)]">Loading…</p>}
      {loaded && people.length === 0 && !error && (
        <p className="text-xs text-[var(--mute)]">Nobody has a signature yet.</p>
      )}

      {replacingPerson && photo && (
        <section aria-label={`New picture for ${replacingPerson.name}`} className="space-y-3">
          <p className="text-sm font-bold text-[var(--ink)]">New picture for {replacingPerson.name}</p>
          <SignatureEditor
            key={photo.id}
            source={photo.source}
            onCancel={stopEditing}
            onSave={(image) => void saveReplacement(image)}
            saving={working === keyOfNamed(replacingPerson.name)}
            previewAlt="Preview of the cleaned signature"
            status={messages}
          />
        </section>
      )}

      {adding && (
        <section aria-label="Add a person" className="space-y-4 rounded-2xl border border-[var(--border)] p-4">
          <p className="text-sm font-bold text-[var(--ink)]">Add a person</p>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,18rem)_1fr]">
            <div className="space-y-1.5">
              <label htmlFor={nameId} className="block text-xs font-semibold text-[var(--ink)]">
                Name
              </label>
              <input
                id={nameId}
                type="text"
                value={newName}
                maxLength={100}
                disabled={working === 'new'}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="As it should print"
                className="w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-sm text-[var(--ink)]"
              />
            </div>
            <NamedSwitches where={newWhere} onChange={setNewWhere} disabled={working === 'new'} />
          </div>

          {photo && replacing === null ? (
            <SignatureEditor
              key={photo.id}
              source={photo.source}
              onCancel={stopEditing}
              onSave={(image) => void saveNew(image)}
              saving={working === 'new'}
              saveDisabled={!newReady}
              saveLabel="Save signature"
              previewAlt="Preview of the cleaned signature"
              status={
                <>
                  {!newReady && (
                    <p className="text-xs text-[var(--mute)]">Enter the name and choose a document to save it.</p>
                  )}
                  {messages}
                </>
              }
            />
          ) : (
            <>
              {!framing && messages}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <PillButton
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setAdding(false)
                    clearMessages()
                  }}
                >
                  Cancel
                </PillButton>
                <SignaturePhotoPicker
                  subject={newName.trim() || 'the new signature'}
                  disabled={framing}
                  onStart={clearMessages}
                  onOpen={(source) => {
                    setReplacing(null)
                    open(source)
                  }}
                  onError={setError}
                />
              </div>
            </>
          )}
        </section>
      )}

      <ul className="space-y-4">
        {people.map((person) => {
          const busy = working === person.key
          return (
            <SignaturePersonRow
              key={person.key}
              person={person}
              ownDraft={person.own ? ownDrafts[person.own.profileId] : undefined}
              namedDraft={person.named ? namedDrafts[normalizeName(person.named.name)] : undefined}
              busy={busy}
              locked={busy || framing}
              actions={actionsFor(person)}
            />
          )
        })}
      </ul>

      {!framing && !adding && (
        <>
          {messages}
          <div className="flex justify-end">
            <PillButton
              type="button"
              variant="secondary"
              onClick={() => {
                clearMessages()
                setAdding(true)
              }}
              disabled={!loaded}
              icon={<UserPlus size={14} />}
            >
              Add a person
            </PillButton>
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={decline !== null}
        title={decline?.status === 'approved' ? 'Remove this signature?' : 'Decline this signature?'}
        description={
          decline
            ? `${decline.name}’s signature is deleted and stops appearing on documents. They can save another.`
            : undefined
        }
        destructive
        confirmText={decline?.status === 'approved' ? 'Remove' : 'Decline'}
        onCancel={() => setDecline(null)}
        onConfirm={() => decline && void declineOwn(decline, declineKey)}
      />

      <ConfirmDialog
        isOpen={removing !== null}
        title="Remove the signature kept by name?"
        description={
          removing
            ? `${removing.name}’s signature kept by name is deleted and stops appearing on documents. You can add it again from a photo.`
            : undefined
        }
        destructive
        confirmText="Remove"
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && void removeNamed(removing)}
      />
    </Card>
  )
}
