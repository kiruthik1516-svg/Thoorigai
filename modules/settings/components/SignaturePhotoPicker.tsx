'use client'

import { useRef } from 'react'
import { Camera, ImagePlus } from 'lucide-react'
import { PillButton } from '@/components/ui/PillButton'
import { PhotoError, openPhoto, type PhotoSource } from '@/lib/signature/browser'

/**
 * "Take a photo" and "Choose a picture" for a signature. Opens the photo (nothing is uploaded) and hands it on; says
 * why when it cannot be opened. The two file inputs are hidden, and named for the screen readers that reach them.
 */
export function SignaturePhotoPicker({
  subject = 'your signature',
  chooseLabel = 'Choose a picture',
  size = 'md',
  disabled = false,
  onStart,
  onOpen,
  onError,
}: {
  /** Whose signature, as the inputs are named: "Choose a picture of {subject}". */
  subject?: string
  chooseLabel?: string
  size?: 'sm' | 'md'
  disabled?: boolean
  onStart?: () => void
  onOpen: (source: PhotoSource) => void
  onError: (message: string) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)

  const choose = async (file: File | undefined) => {
    if (!file) return
    onStart?.()
    try {
      onOpen(await openPhoto(file))
    } catch (problem) {
      onError(
        problem instanceof PhotoError
          ? problem.message
          : 'We could not open that picture. Try a JPEG or PNG, or take the photo again.',
      )
    }
  }
  const input = (capture: boolean) => ({
    type: 'file' as const,
    accept: 'image/*',
    className: 'sr-only',
    tabIndex: -1,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      void choose(e.target.files?.[0])
      e.target.value = ''
    },
    ...(capture ? { capture: 'environment' as const } : {}),
  })
  const iconSize = size === 'sm' ? 13 : 14

  return (
    <>
      <input ref={fileInput} aria-label={`Choose a picture of ${subject}`} {...input(false)} />
      <input ref={cameraInput} aria-label={`Take a photo of ${subject}`} {...input(true)} />
      <PillButton
        type="button"
        variant="secondary"
        size={size}
        onClick={() => cameraInput.current?.click()}
        disabled={disabled}
        icon={<Camera size={iconSize} />}
      >
        Take a photo
      </PillButton>
      <PillButton
        type="button"
        variant="primary"
        size={size}
        onClick={() => fileInput.current?.click()}
        disabled={disabled}
        icon={<ImagePlus size={iconSize} />}
      >
        {chooseLabel}
      </PillButton>
    </>
  )
}
