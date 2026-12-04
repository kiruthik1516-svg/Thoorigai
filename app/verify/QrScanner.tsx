'use client'

import { Camera, CameraOff, ScanLine } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { codeFromScan } from '@/lib/verification/code'

/** The browser's built-in QR reader (Chrome on Android, Edge, ...). Not in TypeScript's DOM types yet. */
type NativeDetector = { detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>> }
type NativeDetectorClass = {
  new (options: { formats: string[] }): NativeDetector
  getSupportedFormats(): Promise<string[]>
}

type State =
  | { kind: 'idle' }
  | { kind: 'starting' }
  | { kind: 'scanning'; wrongCode: boolean }
  | { kind: 'opening' }
  | { kind: 'failed'; message: string }

/** Decodes one video frame. Uses the browser's own reader when there is one; otherwise loads jsQR (only then). */
async function createDecoder(): Promise<(video: HTMLVideoElement) => Promise<string | null>> {
  const Native = (globalThis as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector
  if (Native && (await Native.getSupportedFormats().catch(() => [] as string[])).includes('qr_code')) {
    const detector = new Native({ formats: ['qr_code'] })
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? null
  }
  const jsQR = (await import('jsqr')).default
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })
  return async (video) => {
    if (!context || !video.videoWidth) return null
    // A smaller frame decodes faster and still reads a printed QR code held up to the camera.
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const frame = context.getImageData(0, 0, canvas.width, canvas.height)
    return jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' })?.data ?? null
  }
}

function cameraErrorMessage(error: unknown): string {
  const name = error instanceof DOMException || error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'Camera access was blocked. Allow the camera for this site in your browser settings, or type the code instead.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'No camera was found on this device. Type the code instead.'
  if (name === 'NotReadableError') return 'The camera is in use by another app. Close it and try again.'
  return 'The camera could not be started. Try again, or type the code instead.'
}

/**
 * Scans the QR code printed on a certificate or invoice and opens its credential page. The camera image is
 * decoded on the device and never uploaded. The camera starts only when the visitor asks, and stops as soon as a
 * code is found or they leave.
 */
export function QrScanner() {
  const router = useRouter()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [state, setState] = useState<State>({ kind: 'idle' })

  const stop = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }, [])

  useEffect(() => stop, [stop])

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setState({ kind: 'failed', message: 'This browser cannot use the camera here. Type the code instead.' })
      return
    }
    setState({ kind: 'starting' })
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      streamRef.current = stream
      const video = videoRef.current!
      video.srcObject = stream
      await video.play()
      const decode = await createDecoder()
      setState({ kind: 'scanning', wrongCode: false })

      const tick = async () => {
        if (!streamRef.current) return
        const text = await decode(video).catch(() => null)
        if (text) {
          const code = codeFromScan(text)
          if (code) {
            stop()
            setState({ kind: 'opening' })
            router.push(`/verify/${encodeURIComponent(code)}`)
            return
          }
          setState({ kind: 'scanning', wrongCode: true })
        }
        timerRef.current = setTimeout(() => void tick(), 150)
      }
      void tick()
    } catch (error) {
      stop()
      setState({ kind: 'failed', message: cameraErrorMessage(error) })
    }
  }

  const live = state.kind === 'starting' || state.kind === 'scanning' || state.kind === 'opening'

  return (
    <div className="space-y-4">
      <div
        className={`relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-3xl ${
          live ? 'bg-black' : 'border-2 border-dashed border-[#b7dcc7] bg-[#f3f8f5]'
        }`}
      >
        <video
          ref={videoRef}
          muted
          playsInline
          aria-label="Camera view for scanning the QR code"
          className={`h-full w-full object-cover ${live ? '' : 'hidden'}`}
        />
        {live ? (
          // Viewfinder: a square guide in the middle of the camera view.
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[14%] rounded-2xl border-[3px] border-white/85 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center text-[#1b7a4b]">
            <ScanLine size={56} strokeWidth={1.5} aria-hidden="true" />
            <div className="text-sm font-semibold text-[#14532d]">
              Point your camera at the QR code on the certificate or invoice
            </div>
          </div>
        )}
      </div>

      {/* Font size on the wrapper: globals.css gives buttons `font: inherit`, which beats text-* on the button. */}
      <div className="flex justify-center text-sm font-semibold">
        {live ? (
          <button
            type="button"
            onClick={() => {
              stop()
              setState({ kind: 'idle' })
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/10 bg-white px-6 py-3 text-[#0f172a] hover:bg-[#f3f6f4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f7d52] focus-visible:ring-offset-2"
          >
            <CameraOff size={18} aria-hidden="true" />
            Stop camera
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void start()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1f7d52] px-6 py-3 text-white hover:bg-[#17603f] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1f7d52] focus-visible:ring-offset-2"
          >
            <Camera size={18} aria-hidden="true" />
            {state.kind === 'failed' ? 'Try the camera again' : 'Scan QR code'}
          </button>
        )}
      </div>

      {/* Not role="status": globals.css paints every [role=status] green. aria-live announces the same way. */}
      <div aria-live="polite" className="min-h-5 text-center text-xs text-[#475569]">
        {state.kind === 'starting' && 'Starting the camera…'}
        {state.kind === 'scanning' &&
          !state.wrongCode &&
          'Hold the QR code inside the square. The image stays on your device.'}
        {state.kind === 'opening' && 'QR code found. Opening the credential…'}
      </div>
      {state.kind === 'scanning' && state.wrongCode && (
        <div role="alert" className="text-center text-xs font-medium">
          That QR code is not a credential link. Scan the code printed on the certificate or invoice.
        </div>
      )}
      {state.kind === 'failed' && (
        <div role="alert" className="text-center text-xs font-medium">
          {state.message}
        </div>
      )}
    </div>
  )
}
