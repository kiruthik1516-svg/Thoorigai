'use client'

import { CheckCircle2, Clock, Trash2 } from 'lucide-react'
import { PillButton } from '@/components/ui/PillButton'
import { roleLabels } from '@/lib/auth/permissions'
import type { SignaturePerson } from '@/lib/signature/people'
import type { PhotoSource } from '@/lib/signature/browser'
import type { Role } from '@/lib/types'
import { SignaturePhotoPicker } from './SignaturePhotoPicker'

/** The documents a team member's own signature may appear on. */
export type OwnWhere = { forInvoice: boolean; forCertificate: boolean; forLogSheet: boolean }
/** The documents a signature kept by name is used on (the attendance log sheet has no list of its own). */
export type NamedWhere = { forInvoice: boolean; forCertificate: boolean }

const OWN_SWITCHES: { key: keyof OwnWhere; label: string; document: string }[] = [
  { key: 'forInvoice', label: 'Invoices', document: 'invoice' },
  { key: 'forCertificate', label: 'Certificates', document: 'certificate' },
  { key: 'forLogSheet', label: 'Attendance log sheets', document: 'log-sheet' },
]

const NAMED_SWITCHES: { key: keyof NamedWhere; label: string; document: 'invoice' | 'certificate' }[] = [
  { key: 'forInvoice', label: 'Invoices', document: 'invoice' },
  { key: 'forCertificate', label: 'Certificates', document: 'certificate' },
]

export const sameOwnWhere = (a: OwnWhere, b: OwnWhere) =>
  a.forInvoice === b.forInvoice && a.forCertificate === b.forCertificate && a.forLogSheet === b.forLogSheet
export const sameNamedWhere = (a: NamedWhere, b: NamedWhere) =>
  a.forInvoice === b.forInvoice && a.forCertificate === b.forCertificate
export const anyNamedDocument = (where: NamedWhere) => where.forInvoice || where.forCertificate

/** The switches for the documents a signature kept by name signs. Also used by the form that adds a person. */
export function NamedSwitches({
  where,
  onChange,
  disabled,
  replacedOn = [],
}: {
  where: NamedWhere
  onChange: (next: NamedWhere) => void
  disabled: boolean
  replacedOn?: readonly string[]
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-semibold text-[var(--ink)]">Signs</legend>
      {NAMED_SWITCHES.map((item) => (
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

function Picture({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
      <img src={src} alt={alt} className="block max-h-20 w-auto max-w-full" />
    </div>
  )
}

export type SignatureRowActions = {
  setOwnDraft: (next: OwnWhere) => void
  approve: () => void
  decline: () => void
  setNamedDraft: (next: NamedWhere) => void
  saveNamed: () => void
  removeNamed: () => void
  replaceStart: () => void
  replaceOpen: (source: PhotoSource) => void
  replaceError: (message: string) => void
}

/**
 * One person: the signature they saved themselves (approve it, choose the documents it may appear on, or decline it)
 * and the one kept for them by name (choose the documents, replace the picture, or remove it). Whichever they have.
 */
export function SignaturePersonRow({
  person,
  ownDraft,
  namedDraft,
  busy,
  locked,
  actions,
}: {
  person: SignaturePerson
  ownDraft: OwnWhere | undefined
  namedDraft: NamedWhere | undefined
  /** A change for this person is being saved. */
  busy: boolean
  /** Nothing in the row can be pressed: it is saving, or a picture is being framed. */
  locked: boolean
  actions: SignatureRowActions
}) {
  const { own, named } = person
  const both = own !== null && named !== null

  let who: string
  if (own) who = roleLabels[own.role as Role] ?? own.role
  else if (person.sharedWith > 0)
    who = `The same name as ${person.sharedWith} team members who saved their own signature, so it is kept apart`
  else if (person.hasAccount) who = 'Has an account, but has not saved their own signature'
  else who = 'Does not sign in'

  return (
    <li className="space-y-4 rounded-2xl border border-[var(--border)] p-4">
      <div>
        <p className="text-sm font-bold text-[var(--ink)]">{person.name}</p>
        <p className="text-[11px] text-[var(--mute)]">{who}</p>
      </div>

      {own && (
        <OwnBlock
          person={person}
          draft={ownDraft ?? own}
          busy={busy}
          locked={locked}
          titled={both}
          actions={actions}
          own={own}
        />
      )}

      {named && (
        <NamedBlock
          person={person}
          draft={namedDraft ?? named}
          busy={busy}
          locked={locked}
          titled={both}
          actions={actions}
          named={named}
        />
      )}
    </li>
  )
}

function OwnBlock({
  person,
  own,
  draft,
  busy,
  locked,
  titled,
  actions,
}: {
  person: SignaturePerson
  own: NonNullable<SignaturePerson['own']>
  draft: OwnWhere
  busy: boolean
  locked: boolean
  titled: boolean
  actions: SignatureRowActions
}) {
  const changed = !sameOwnWhere(draft, own)
  return (
    <section
      aria-label={`${person.name}’s own signature`}
      className={`grid gap-4 sm:grid-cols-[minmax(0,13rem)_1fr] ${titled ? 'border-t border-[var(--border)] pt-4' : ''}`}
    >
      <div className="space-y-2">
        {titled && <h4 className="text-xs font-bold text-[var(--ink)]">Saved by them</h4>}
        <Picture src={own.image} alt={`${person.name}’s signature`} />
        {own.status === 'approved' ? (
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
          {OWN_SWITCHES.map((item) => (
            <label key={item.key} className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={draft[item.key]}
                disabled={locked}
                onChange={(e) => actions.setOwnDraft({ ...draft, [item.key]: e.target.checked })}
                className="h-4 w-4 accent-[var(--g1)]"
              />
              <span>
                {item.label}
                {own.olderDocuments.includes(item.document) && (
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
            onClick={actions.decline}
            disabled={locked}
            icon={<Trash2 size={13} />}
          >
            {own.status === 'approved' ? 'Remove' : 'Decline'}
          </PillButton>
          {(own.status === 'pending' || changed) && (
            <PillButton
              type="button"
              variant="primary"
              size="sm"
              onClick={actions.approve}
              disabled={locked}
              loading={busy}
            >
              {own.status === 'pending' ? 'Approve' : 'Save'}
            </PillButton>
          )}
        </div>
      </div>
    </section>
  )
}

function NamedBlock({
  person,
  named,
  draft,
  busy,
  locked,
  titled,
  actions,
}: {
  person: SignaturePerson
  named: NonNullable<SignaturePerson['named']>
  draft: NamedWhere
  busy: boolean
  locked: boolean
  titled: boolean
  actions: SignatureRowActions
}) {
  const changed = !sameNamedWhere(draft, named)
  return (
    <section
      aria-label={`${person.name} kept by name`}
      className={`grid gap-4 sm:grid-cols-[minmax(0,13rem)_1fr] ${titled ? 'border-t border-[var(--border)] pt-4' : ''}`}
    >
      <div className="space-y-2">
        {titled && <h4 className="text-xs font-bold text-[var(--ink)]">Kept by name</h4>}
        <Picture src={named.image} alt={`${person.name}’s signature kept by name`} />
      </div>

      <div className="space-y-3">
        <NamedSwitches where={draft} disabled={locked} replacedOn={named.replacedOn} onChange={actions.setNamedDraft} />
        {!anyNamedDocument(draft) && (
          <p className="text-[11px] text-[var(--warn,#b45309)]">
            Choose a document, or remove the person to take them off every document.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <PillButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={actions.removeNamed}
            disabled={locked}
            icon={<Trash2 size={13} />}
          >
            {titled ? 'Remove older one' : 'Remove'}
          </PillButton>
          <SignaturePhotoPicker
            subject={`${person.name}’s signature`}
            chooseLabel="Replace picture"
            size="sm"
            disabled={locked}
            onStart={actions.replaceStart}
            onOpen={actions.replaceOpen}
            onError={actions.replaceError}
          />
          {changed && (
            <PillButton
              type="button"
              variant="primary"
              size="sm"
              onClick={actions.saveNamed}
              disabled={!anyNamedDocument(draft) || locked}
              loading={busy}
            >
              Save
            </PillButton>
          )}
        </div>
      </div>
    </section>
  )
}
