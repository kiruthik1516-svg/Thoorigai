'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import { Trash2, UserPlus, Users } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PillButton } from '@/components/ui/PillButton'
import type { SignatoryPerson } from '@/lib/signatories'
import { jsonRequest, sendSignatureRequest } from '../signature-request'
import { useOpenPhoto } from '../use-open-photo'
import { SignatureEditor, SignatureMessages } from './SignatureEditor'
import { SignaturePhotoPicker } from './SignaturePhotoPicker'

type Where = { forInvoice: boolean; forCertificate: boolean }

const SWITCHES: { key: keyof Where; label: string; document: 'invoice' | 'certificate' }[] = [
  { key: 'forInvoice', label: 'Invoices', document: 'invoice' },
  { key: 'forCertificate', label: 'Certificates', document: 'certificate' },
]

const keyOf = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()
const sameWhere = (a: Where, b: Where) => a.forInvoice === b.forInvoice && a.forCertificate === b.forCertificate
const anyDocument = (where: Where) => where.forInvoice || where.forCertificate

function Switches({
  where,
  onChange,
  disabled,
  replacedOn = [],
}: {
  where: Where
  onChange: (next: Where) => void
  disabled: boolean
  replacedOn?: readonly string[]
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-semibold text-[var(--ink)]">Signs</legend>
      {SWITCHES.map((item) => (
        <label key={item.key} className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
          <input
            type="checkbox"
            checked={where[item.key]}
            disabled={disabled}
            onChange={(e) => onChange({ ...where, [item.key]: e.target.checked })}
            className="h-4 w-4 accent-[var(--g1)]"
          />
          <span>
            {item.label}
            {replacedOn.includes(item.document) && (
              <span className="text-[var(--mute)]"> (their own signature is used instead)</span>
            )}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

/**
 * Admin: the signatures kept by name, for people who do not sign in (or whose older signature was loaded for them).
 * Add a person with a photo, replace a picture, choose the documents they sign, or remove them. The picture is
 * cleaned here in the browser, exactly as for your own signature, and only the finished signature is saved.
 */
export function NamedSignatures() {
  const [people, setPeople] = useState<SignatoryPerson[] | null>(null)
  // What each person's switches show now, which may not be saved yet.
  const [drafts, setDrafts] = useState<Record<string, Where>>({})
  const [working, setWorking] = useState<string | null>(null)
  const [removing, setRemoving] = useState<SignatoryPerson | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newWhere, setNewWhere] = useState<Where>({ forInvoice: false, forCertificate: false })
  const nameId = useId()

  // The picture being framed: for the person named in `replacing`, or (null) for the one being added.
  const { photo, open, close } = useOpenPhoto()
  const [replacing, setReplacing] = useState<string | null>(null)

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/signatories')
    if (!response.ok) throw new Error('Could not load the signatures.')
    const body = (await response.json()) as { data: { people: SignatoryPerson[] } }
    setPeople(body.data.people)
    setDrafts(
      Object.fromEntries(
        body.data.people.map((p) => [keyOf(p.name), { forInvoice: p.forInvoice, forCertificate: p.forCertificate }]),
      ),
    )
  }, [])

  useEffect(() => {
    let live = true
    load().catch((problem: unknown) => {
      if (live) {
        setPeople([])
        setError(problem instanceof Error ? problem.message : 'Could not load the signatures.')
      }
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

  const put = (body: { name: string; image?: string } & Where, failed: string) =>
    sendSignatureRequest('/api/admin/signatories', jsonRequest('PUT', body), failed)

  const saveDocuments = (person: SignatoryPerson) =>
    act(
      keyOf(person.name),
      () => put({ name: person.name, ...drafts[keyOf(person.name)] }, 'Could not save that.'),
      `Saved ${person.name}’s settings.`,
      'Could not save that.',
    )

  const saveReplacement = async (image: string) => {
    const person = people?.find((p) => p.name === replacing)
    if (!person) return
    const saved = await act(
      keyOf(person.name),
      () =>
        put(
          { name: person.name, image, forInvoice: person.forInvoice, forCertificate: person.forCertificate },
          'Could not save the picture.',
        ),
      `Saved the new picture for ${person.name}.`,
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
      () => put({ name, image, ...newWhere }, 'Could not save the signature.'),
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

  const remove = (person: SignatoryPerson) => {
    setRemoving(null)
    return act(
      keyOf(person.name),
      () =>
        sendSignatureRequest(
          '/api/admin/signatories',
          jsonRequest('DELETE', { name: person.name }),
          'Could not remove that.',
        ),
      `Removed ${person.name}’s signature.`,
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

  const framing = photo !== null
  const replacingPerson = replacing === null ? null : (people?.find((p) => p.name === replacing) ?? null)
  const newReady = newName.trim() !== '' && anyDocument(newWhere)
  const messages = <SignatureMessages error={error} notice={notice} />

  return (
    <Card className="p-6 sm:p-7 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-[var(--panel)] text-[var(--g1)] border border-[var(--border)] flex items-center justify-center">
          <Users size={16} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[var(--ink)]">Signatures by name</h3>
          <p className="text-xs text-[var(--mute)]">
            For people who do not sign in, and older signatures. Add one from a photo, the way you saved yours. A team
            member’s own approved signature takes the place of the one kept here for the documents it is on.
          </p>
        </div>
      </div>

      {people === null && <p className="text-xs text-[var(--mute)]">Loading…</p>}
      {people?.length === 0 && !error && <p className="text-xs text-[var(--mute)]">No signatures are kept by name.</p>}

      {replacingPerson && photo && (
        <section aria-label={`New picture for ${replacingPerson.name}`} className="space-y-3">
          <p className="text-sm font-bold text-[var(--ink)]">New picture for {replacingPerson.name}</p>
          <SignatureEditor
            key={photo.id}
            source={photo.source}
            onCancel={stopEditing}
            onSave={(image) => void saveReplacement(image)}
            saving={working === keyOf(replacingPerson.name)}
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
            <Switches where={newWhere} onChange={setNewWhere} disabled={working === 'new'} />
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
        {people?.map((person) => {
          const key = keyOf(person.name)
          const draft = drafts[key] ?? person
          const changed = !sameWhere(draft, person)
          const busy = working === key
          const locked = busy || framing
          return (
            <li
              key={key}
              className="grid gap-4 rounded-2xl border border-[var(--border)] p-4 sm:grid-cols-[minmax(0,13rem)_1fr]"
            >
              <div className="space-y-2">
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <img
                    src={person.image}
                    alt={`${person.name}’s signature`}
                    className="block max-h-20 w-auto max-w-full"
                  />
                </div>
                <p className="text-sm font-bold text-[var(--ink)]">{person.name}</p>
                {person.hasAccount && <p className="text-[11px] text-[var(--mute)]">Has an account</p>}
              </div>

              <div className="space-y-3">
                <Switches
                  where={draft}
                  disabled={locked}
                  replacedOn={person.replacedOn}
                  onChange={(next) => setDrafts((all) => ({ ...all, [key]: next }))}
                />
                {!anyDocument(draft) && (
                  <p className="text-[11px] text-[var(--warn,#b45309)]">
                    Choose a document, or remove the person to take them off every document.
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <PillButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setRemoving(person)}
                    disabled={locked}
                    icon={<Trash2 size={13} />}
                  >
                    Remove
                  </PillButton>
                  <SignaturePhotoPicker
                    subject={`${person.name}’s signature`}
                    chooseLabel="Replace picture"
                    size="sm"
                    disabled={locked}
                    onStart={clearMessages}
                    onOpen={(source) => {
                      setAdding(false)
                      setReplacing(person.name)
                      open(source)
                    }}
                    onError={setError}
                  />
                  {changed && (
                    <PillButton
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => void saveDocuments(person)}
                      disabled={!anyDocument(draft) || framing}
                      loading={busy}
                    >
                      Save
                    </PillButton>
                  )}
                </div>
              </div>
            </li>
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
              disabled={people === null}
              icon={<UserPlus size={14} />}
            >
              Add a person
            </PillButton>
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={removing !== null}
        title="Remove this signature?"
        description={
          removing
            ? `${removing.name}’s signature is deleted and stops appearing on documents. You can add it again from a photo.`
            : undefined
        }
        destructive
        confirmText="Remove"
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && void remove(removing)}
      />
    </Card>
  )
}
