'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, RotateCcw, RotateCw } from 'lucide-react'
import { PillButton } from '@/components/ui/PillButton'
import type { PhotoSource } from '@/lib/signature/browser'
import { FULL_REGION, sameRegion, turnRegion, type Region, type Turns } from '@/lib/signature/crop'
import { encodePngDataUrl } from '@/lib/signature/encode'
import { WORKING_SIZE, processSignature, type InkColor } from '@/lib/signature/process'
import { WARNING_TEXT } from '../signature-text'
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

/** What went wrong, and what was done, in the colours the rest of the settings use. */
export function SignatureMessages({ error, notice }: { error: string; notice: string }) {
  return (
    <>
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
    </>
  )
}

/**
 * Turns an opened photo into a signature: frame it, check the cleaned result and how it prints, adjust it, and save.
 * The cleaning is done here, in the browser; the photo is never sent, only the finished signature (as a PNG data URL,
 * made the same way as the preview, so what is previewed is what is stored). The photo is let go of when this goes
 * away or is given another photo; key it by the photo to start afresh for each one.
 */
export function SignatureEditor({
  source,
  onCancel,
  onSave,
  saving,
  saveDisabled = false,
  saveLabel = 'Save signature',
  previewAlt = 'Preview of your cleaned signature',
  status,
}: {
  source: PhotoSource
  onCancel: () => void
  onSave: (png: string) => void
  saving: boolean
  /** True while something else the save needs (a name, say) is missing. */
  saveDisabled?: boolean
  saveLabel?: string
  /** What a screen reader says about the preview: "Preview of {whose} cleaned signature". */
  previewAlt?: string
  /** Shown just above the buttons: what went wrong saving, or what was done. */
  status?: React.ReactNode
}) {
  const [view, setView] = useState<View>(FULL_VIEW)
  const [sensitivity, setSensitivity] = useState(0.5)
  const [boldness, setBoldness] = useState(0)
  const [ink, setInk] = useState<InkColor>('original')
  const [encodeError, setEncodeError] = useState('')

  // The photo is held open while it is being framed, and let go of when it is replaced, saved, cancelled or left.
  useEffect(() => () => source.close(), [source])

  // The part inside the frame, cut from the full-size photo (so a close frame keeps its detail). The cleaning is a
  // few tens of milliseconds; dragging the frame or a slider hands it a calmer value meanwhile.
  const deferredView = useDeferredValue(view)
  const photo = useMemo(
    () => source.render(deferredView.region, deferredView.turns, WORKING_SIZE),
    [source, deferredView],
  )
  // The whole photo, upright, for the frame to sit on.
  const picture = useMemo(() => source.render(FULL_REGION, view.turns, PICTURE_SIZE), [source, view.turns])
  const deferredSensitivity = useDeferredValue(sensitivity)
  const deferredBoldness = useDeferredValue(boldness)
  const result = useMemo(
    () =>
      processSignature(photo.rgba, photo.width, photo.height, {
        sensitivity: deferredSensitivity,
        boldness: deferredBoldness,
        ink,
      }),
    [photo, deferredSensitivity, deferredBoldness, ink],
  )
  const usable = !result.warnings.includes('no-ink')

  const [encoded, setEncoded] = useState<{ for: object; url: string } | null>(null)
  useEffect(() => {
    if (!usable) return
    let live = true
    encodePngDataUrl(result.rgba, result.width, result.height)
      .then((url) => {
        if (live) setEncoded({ for: result, url })
      })
      .catch(() => {
        if (live) setEncodeError('This browser could not prepare the signature. Try another browser.')
      })
    return () => {
      live = false
    }
  }, [result, usable])
  const previewUrl = usable && encoded?.for === result ? encoded.url : null

  const turn = (by: 1 | 3) =>
    setView((v) => ({ turns: ((v.turns + by) % 4) as Turns, region: turnRegion(v.region, by) }))

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--ink)]">1. Frame the signature</p>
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
            Drag the corners or edges so only the signature is inside, and leave out lines and other writing. With a
            keyboard, focus a handle and use the arrow keys.
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--ink)]">2. Check the result</p>
          <div className="flex min-h-40 items-center justify-center rounded-xl border border-slate-200 bg-white p-4">
            {previewUrl ? (
              <img src={previewUrl} alt={previewAlt} className="block max-h-40 w-auto max-w-full" />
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

      <SignatureMessages error={encodeError} notice="" />
      {status}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <PillButton type="button" variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </PillButton>
        <PillButton
          type="button"
          variant="primary"
          onClick={() => previewUrl && onSave(previewUrl)}
          disabled={!previewUrl || saveDisabled}
          loading={saving}
        >
          {saveLabel}
        </PillButton>
      </div>
    </div>
  )
}
