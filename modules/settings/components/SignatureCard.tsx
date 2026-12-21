'use client'

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, Camera, CheckCircle2, Clock, ImagePlus, PenLine, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PillButton } from '@/components/ui/PillButton'
import { apiErrorMessage } from '@/lib/api/error-message'
import { redirectIfMfaAsked } from '@/lib/auth/mfa-redirect'
import { PhotoError, openPhoto, type PhotoSource } from '@/lib/signature/browser'
import { FULL_REGION, sameRegion, turnRegion, type Region, type Turns } from '@/lib/signature/crop'
import { encodePngDataUrl } from '@/lib/signature/encode'
import { WORKING_SIZE, processSignature, type InkColor } from '@/lib/signature/process'
import type { OwnSignature } from '@/lib/signature/api'
import { WARNING_TEXT, documentsLabel } from '../signature-text'
import { PhotoCropper } from './PhotoCropper'

const INKS: { value: InkColor; label: string }[] = [
  { value: 'original', label: 'Pen colour' },
  { value: 'blue-black', label: 'Blue-black' },
  { value: 'black', label: 'Black' },
]

/** Which part of the photo is used, and how it is turned. */
type View = { region: Region; turns: Turns }
const FULL_VIEW: View = { region: FULL_REGION, turns: 0 }

/** The whole photo is shown to frame on at about this size (longer side). */
const PICTURE_SIZE = 900

/** How the signature looks where it prints: a white sheet, the way it is sized on each document. */
function PrintSizes({ src }: { src: string }) {
  const sizes = [
    { label: 'Invoice', className: 'h-11 max-w-[140px]' },
    { label: 'Certificate', className: 'h-10 max-w-[160px]' },
    { label: 'Log sheet', className: 'h-12 max-w-[208px]' },
  ]
  return (
    <div className="flex flex-wrap items-end gap-4" aria-label="The signature at the size it prints">
      {sizes.map((size) => (
        <figure key={size.label} className="space-y-1">
          <div className="rounded-lg border border-slate-200 bg-white px-3 pt-2">
            <img src={src} alt="" className={`block w-auto ${size.className} object-contain object-left-bottom`} />
            <div className="mt-0.5 h-px w-28 bg-slate-400" />
          </div>
          <figcaption className="text-[11px] text-[var(--mute)]">{size.label}</figcaption>
        </figure>
      ))}
    </div>
  )
}

/**
 * The signed-in person's own signature (User settings). They photograph a signature on paper; the picture is
 * cleaned here, in the browser (the photo itself is never sent), and only the cleaned signature is saved. An admin's
 * is used at once; anyone else's waits for an admin, who also chooses the documents it may appear on.
 */
export function SignatureCard({ isAdmin }: { isAdmin: boolean }) {
  // undefined while loading, null when there is none yet.
  const [own, setOwn] = useState<OwnSignature | null | undefined>(undefined)
  const [source, setSource] = useState<PhotoSource | null>(null)
  const [view, setView] = useState<View>(FULL_VIEW)
  const [sensitivity, setSensitivity] = useState(0.5)
  const [boldness, setBoldness] = useState(0)
  const [ink, setInk] = useState<InkColor>('original')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)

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

  // The photo is held open while it is being framed, and let go of when it is replaced, saved, cancelled or left.
  useEffect(() => () => source?.close(), [source])

  // The part inside the frame, cut from the full-size photo (so a close frame keeps its detail). The cleaning is a
  // few tens of milliseconds; dragging the frame or a slider hands it a calmer value meanwhile.
  const deferredView = useDeferredValue(view)
  const photo = useMemo(
    () => (source ? source.render(deferredView.region, deferredView.turns, WORKING_SIZE) : null),
    [source, deferredView],
  )
  // The whole photo, upright, for the frame to sit on.
  const picture = useMemo(
    () => (source ? source.render(FULL_REGION, view.turns, PICTURE_SIZE) : null),
    [source, view.turns],
  )
  const deferredSensitivity = useDeferredValue(sensitivity)
  const deferredBoldness = useDeferredValue(boldness)
  const result = useMemo(
    () =>
      photo
        ? processSignature(photo.rgba, photo.width, photo.height, {
            sensitivity: deferredSensitivity,
            boldness: deferredBoldness,
            ink,
          })
        : null,
    [photo, deferredSensitivity, deferredBoldness, ink],
  )
  const usable = result !== null && !result.warnings.includes('no-ink')

  // The PNG that would be saved, made the same way as on save, so what is previewed is what is stored.
  const [encoded, setEncoded] = useState<{ for: object; url: string } | null>(null)
  useEffect(() => {
    if (!result || !usable) return
    let live = true
    encodePngDataUrl(result.rgba, result.width, result.height)
      .then((url) => {
        if (live) setEncoded({ for: result, url })
      })
      .catch(() => {
        if (live) setError('This browser could not prepare the signature. Try another browser.')
      })
    return () => {
      live = false
    }
  }, [result, usable])
  const previewUrl = result && usable && encoded?.for === result ? encoded.url : null

  const choose = async (file: File | undefined) => {
    if (!file) return
    setError('')
    setNotice('')
    try {
      setSource(await openPhoto(file))
      setView(FULL_VIEW)
      setSensitivity(0.5)
      setBoldness(0)
      setInk('original')
    } catch (problem) {
      setError(
        problem instanceof PhotoError
          ? problem.message
          : 'We could not open that picture. Try a JPEG or PNG, or take the photo again.',
      )
    }
  }

  const finish = (signature: OwnSignature | null, message: string) => {
    setOwn(signature)
    setSource(null)
    setNotice(message)
  }

  const turn = (by: 1 | 3) =>
    setView((v) => ({ turns: ((v.turns + by) % 4) as Turns, region: turnRegion(v.region, by) }))

  const save = async () => {
    if (!previewUrl) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/user/signature', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: previewUrl }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        if (redirectIfMfaAsked(body)) return
        const details = (body as { error?: { details?: { message?: string }[] } } | null)?.error?.details
        throw new Error(details?.[0]?.message || apiErrorMessage(body, 'Could not save your signature.'))
      }
      const saved = (body as { data: { signature: OwnSignature | null } }).data.signature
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
      const response = await fetch('/api/user/signature', { method: 'DELETE' })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        if (redirectIfMfaAsked(body)) return
        throw new Error(apiErrorMessage(body, 'Could not remove your signature.'))
      }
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

      {own && !source && (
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

      {own === null && !source && (
        <p className="text-xs text-[var(--mute)]">
          {isAdmin
            ? 'You have no signature saved. As an admin, yours is used on invoices, certificates and log sheets as soon as you save it.'
            : 'You have no signature saved. When you save one, an admin approves it and chooses the documents it appears on.'}
        </p>
      )}

      {source && photo && picture && result && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--ink)]">1. Frame your signature</p>
              <div className="flex justify-center rounded-xl border border-[var(--border)] bg-[var(--panel)]">
                <PhotoCropper
                  picture={picture}
                  region={view.region}
                  onChange={(region) => setView((v) => ({ ...v, region }))}
                />
              </div>
              <div role="group" aria-label="Adjust the photo" className="flex flex-wrap items-center gap-2">
                <PillButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => turn(3)}
                  icon={<RotateCcw size={13} />}
                >
                  Turn left
                </PillButton>
                <PillButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => turn(1)}
                  icon={<RotateCw size={13} />}
                >
                  Turn right
                </PillButton>
                <PillButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={sameRegion(view.region, FULL_REGION)}
                  onClick={() => setView((v) => ({ ...v, region: FULL_REGION }))}
                >
                  Reset frame
                </PillButton>
              </div>
              <p className="text-[11px] text-[var(--mute)]">
                Drag the corners or edges so only your signature is inside, and leave out lines and other writing. With
                a keyboard, focus a handle and use the arrow keys.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--ink)]">2. Check the result</p>
              <div className="flex min-h-40 items-center justify-center rounded-xl border border-slate-200 bg-white p-4">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Preview of your cleaned signature"
                    className="block max-h-40 w-auto max-w-full"
                  />
                ) : (
                  <p className="text-xs text-slate-500">{usable ? 'Preparing the preview…' : 'No signature found.'}</p>
                )}
              </div>
            </div>
          </div>

          {result.warnings.length > 0 && (
            <ul className="space-y-1.5" aria-label="Things to check" aria-live="polite">
              {result.warnings.map((warning) => (
                <li key={warning} className="flex items-start gap-2 text-xs text-[var(--warn,#b45309)]">
                  <AlertCircle size={14} className="mt-px shrink-0" />
                  <span>{WARNING_TEXT[warning]}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Sensitivity
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(sensitivity * 100)}
                onChange={(e) => setSensitivity(Number(e.target.value) / 100)}
                className="mt-2 block w-full accent-[var(--g1)]"
              />
              <span className="mt-1 block text-[11px] font-normal text-[var(--mute)]">
                Raise it if parts are missing, lower it if paper marks show.
              </span>
            </label>
            <label className="block text-xs font-semibold text-[var(--ink)]">
              Boldness
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(boldness * 100)}
                onChange={(e) => setBoldness(Number(e.target.value) / 100)}
                className="mt-2 block w-full accent-[var(--g1)]"
              />
              <span className="mt-1 block text-[11px] font-normal text-[var(--mute)]">Thickens thin strokes.</span>
            </label>
          </div>

          <div role="group" aria-label="Ink colour" className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--ink)]">Ink</span>
            {INKS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={ink === option.value}
                onClick={() => setInk(option.value)}
                className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold cursor-pointer transition-colors ${
                  ink === option.value
                    ? 'border-[var(--g1)] bg-[var(--g4)] text-[var(--g1b)]'
                    : 'border-[var(--border)] text-[var(--mute)] hover:text-[var(--ink)]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {previewUrl && <PrintSizes src={previewUrl} />}
        </div>
      )}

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

      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Choose a picture of your signature"
        tabIndex={-1}
        onChange={(e) => {
          void choose(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        aria-label="Take a photo of your signature"
        tabIndex={-1}
        onChange={(e) => {
          void choose(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      <div className="flex flex-wrap items-center justify-end gap-2">
        {source ? (
          <>
            <PillButton type="button" variant="ghost" onClick={() => setSource(null)} disabled={busy}>
              Cancel
            </PillButton>
            <PillButton
              type="button"
              variant="primary"
              onClick={() => void save()}
              disabled={!previewUrl}
              loading={busy}
            >
              Save signature
            </PillButton>
          </>
        ) : (
          <>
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
            <PillButton
              type="button"
              variant="secondary"
              onClick={() => cameraInput.current?.click()}
              disabled={busy || own === undefined}
              icon={<Camera size={14} />}
            >
              Take a photo
            </PillButton>
            <PillButton
              type="button"
              variant="primary"
              onClick={() => fileInput.current?.click()}
              disabled={busy || own === undefined}
              icon={<ImagePlus size={14} />}
            >
              {own ? 'Replace with a picture' : 'Choose a picture'}
            </PillButton>
          </>
        )}
      </div>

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
