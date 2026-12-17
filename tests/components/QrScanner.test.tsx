// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'

const router = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

import { QrScanner } from '@/app/verify/QrScanner'

const stopTrack = vi.fn()
const fakeStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream

/** Stands in for the browser's built-in QR reader, returning each value in turn. */
function nativeDetector(values: Array<string | null>) {
  const detect = vi.fn(async () => {
    const value = values.length > 1 ? values.shift() : values[0]
    return value ? [{ rawValue: value }] : []
  })
  vi.stubGlobal(
    'BarcodeDetector',
    Object.assign(
      class {
        detect = detect
      },
      { getSupportedFormats: async () => ['qr_code'] },
    ),
  )
  return detect
}

describe('QrScanner', () => {
  beforeEach(() => {
    router.push.mockClear()
    stopTrack.mockClear()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('does not touch the camera until asked', () => {
    const getUserMedia = vi.fn()
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia } })
    render(<QrScanner />)
    expect(screen.getByRole('button', { name: 'Scan QR code' })).toBeInTheDocument()
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('opens the credential page for a scanned verify link, and turns the camera off', async () => {
    const getUserMedia = vi.fn().mockResolvedValue(fakeStream)
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia } })
    nativeDetector([null, 'https://thoorigai-infotech.vercel.app/verify/Xk3_9pQa2B'])

    render(<QrScanner />)
    await userEvent.click(screen.getByRole('button', { name: 'Scan QR code' }))

    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/verify/Xk3_9pQa2B'))
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    expect(stopTrack).toHaveBeenCalled()
    // The screen redraws after the push on a busy machine, so wait for the text instead of reading it at once.
    expect(await screen.findByText('QR code found. Opening the credential…')).toBeInTheDocument()
  })

  it('says so when a QR code is not a credential link, and keeps scanning', async () => {
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(fakeStream) } })
    const detect = nativeDetector(['upi://pay?pa=someone@bank'])

    render(<QrScanner />)
    await userEvent.click(screen.getByRole('button', { name: 'Scan QR code' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That QR code is not a credential link')
    await vi.waitFor(() => expect(detect.mock.calls.length).toBeGreaterThan(1))
    expect(router.push).not.toHaveBeenCalled()
    expect(stopTrack).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Stop camera' }))
    expect(stopTrack).toHaveBeenCalled()
  })

  it('explains a blocked camera and offers to try again', async () => {
    const blocked = new DOMException('Permission denied', 'NotAllowedError')
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(blocked) } })

    render(<QrScanner />)
    await userEvent.click(screen.getByRole('button', { name: 'Scan QR code' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Camera access was blocked')
    expect(screen.getByRole('button', { name: 'Try the camera again' })).toBeInTheDocument()
  })

  it('points to typing the code when the browser has no camera access at all', async () => {
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: undefined })
    render(<QrScanner />)
    await userEvent.click(screen.getByRole('button', { name: 'Scan QR code' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Type the code instead')
  })

  it('stops the camera when the visitor leaves the page', async () => {
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(fakeStream) } })
    nativeDetector([null])
    const { unmount } = render(<QrScanner />)
    await userEvent.click(screen.getByRole('button', { name: 'Scan QR code' }))
    await screen.findByRole('button', { name: 'Stop camera' })
    unmount()
    expect(stopTrack).toHaveBeenCalled()
  })
})
