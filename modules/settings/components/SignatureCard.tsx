'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, PenLine, Trash2 } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PillButton } from '@/components/ui/PillButton'
import type { OwnSignature } from '@/lib/signature/api'
import { documentsLabel } from '../signature-text'
import { jsonRequest, sendSignatureRequest } from '../signature-request'
import { useOpenPhoto } from '../use-open-photo'
import { SignatureEditor, SignatureMessages } from './SignatureEditor'
import { SignaturePhotoPicker } from './SignaturePhotoPicker'

/**
 * The signed-in person's own signature (User settings). They photograph a signature on paper; the picture is
 * cleaned here, in the browser (the photo itself is never sent), and only the cleaned signature is saved. An admin's
 * is used at once; anyone else's waits for an admin, who also chooses the documents it may appear on.
 */
export function SignatureCard({ isAdmin }: { isAdmin: boolean }) {
  // undefined while loading, null when there is none yet.
  const [own, setOwn] = useState<OwnSignature | null | undefined>(undefined)
  const { photo, open, close } = useOpenPhoto()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)

  useEffect(() => {
    let live = true
    fetch('/api/user/signature')
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { data?: { signature: OwnSignature | null } } | null) => {
        if (live) setOwn(body?.data?.signature ?? null)
      })
      .catch(() => {
        if (live) setOwn(null)
      })
    return () => {
      live = false
    }
  }, [])

  const finish = (signature: OwnSignature | null, message: string) => {
    setOwn(signature)
    close()
    setNotice(message)
  }

  const save = async (image: string) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const reply = await sendSignatureRequest<{ signature: OwnSignature | null }>(
        '/api/user/signature',
        jsonRequest('PUT', { image }),
        'Could not save your signature.',
      )
      if (!reply) return
      const saved = reply.data.signature
      finish(
        saved,
        saved?.status === 'approved'
          ? `Saved. It is used on ${documentsLabel(saved)}.`
          : 'Saved. An admin has to approve it before it is used on any document.',
      )
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not save your signature.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setConfirmRemove(false)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const reply = await sendSignatureRequest<unknown>(
        '/api/user/signature',
        { method: 'DELETE' },
        'Could not remove your signature.',
      )
      if (!reply) return
      finish(null, 'Your signature was removed.')
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not remove your signature.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-6 sm:p-7 space-y-5" aria-busy={busy}>
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-[var(--panel)] text-[var(--g1)] border border-[var(--border)] flex items-center justify-center">
          <PenLine size={16} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[var(--ink)]">Your signature</h3>
          <p className="text-xs text-[var(--mute)]">
            Sign on plain white paper with a dark pen and take a photo. It is cleaned up here, on your device: the photo
            is never uploaded, only the finished signature.
          </p>
        </div>
      </div>

      {own === undefined && <p className="text-xs text-[var(--mute)]">Loading…</p>}

      {own && !photo && (
        <div className="space-y-3">
          <div className="inline-block rounded-xl border border-slate-200 bg-white px-5 py-3">
            <img src={own.image} alt="Your saved signature" className="block max-h-24 w-auto max-w-full" />
          </div>
          {own.status === 'approved' ? (
            <p className="flex items-center gap-2 text-xs font-medium text-[var(--g1b)]">
              <CheckCircle2 size={15} className="shrink-0" />
              <span>Approved. Used on {documentsLabel(own)}.</span>
            </p>
          ) : (
            <p className="flex items-center gap-2 text-xs font-medium text-[var(--warn,#b45309)]">
              <Clock size={15} className="shrink-0" />
              <span>Waiting for an admin to approve it. It is not used on any document yet.</span>
            </p>
          )}
          {own.status === 'approved' && !isAdmin && (
            <p className="text-[11px] text-[var(--mute)]">
              A new picture replaces this one and has to be approved again before it is used.
            </p>
          )}
        </div>
      )}

      {own === null && !photo && (
        <p className="text-xs text-[var(--mute)]">
          {isAdmin
            ? 'You have no signature saved. As an admin, yours is used on invoices, certificates and log sheets as soon as you save it.'
            : 'You have no signature saved. When you save one, an admin approves it and chooses the documents it appears on.'}
        </p>
      )}

      {photo ? (
        <SignatureEditor
          key={photo.id}
          source={photo.source}
          onCancel={close}
          onSave={(image) => void save(image)}
          saving={busy}
          status={<SignatureMessages error={error} notice={notice} />}
        />
      ) : (
        <>
          <SignatureMessages error={error} notice={notice} />
          <div className="flex flex-wrap items-center justify-end gap-2">
            {own && (
              <PillButton
                type="button"
                variant="danger"
                size="sm"
                onClick={() => setConfirmRemove(true)}
                disabled={busy}
                icon={<Trash2 size={13} />}
              >
                Remove
              </PillButton>
            )}
            <SignaturePhotoPicker
              chooseLabel={own ? 'Replace with a picture' : 'Choose a picture'}
              disabled={busy || own === undefined}
              onStart={() => {
                setError('')
                setNotice('')
              }}
              onOpen={open}
              onError={setError}
            />
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={confirmRemove}
        title="Remove your signature?"
        description="It stops appearing on documents. You can save another any time."
        destructive
        confirmText="Remove"
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => void remove()}
      />
    </Card>
  )
}
