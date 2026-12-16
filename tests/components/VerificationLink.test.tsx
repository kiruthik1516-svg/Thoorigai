// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CredentialActions, VerificationLink } from '@/app/verify/[code]/CredentialActions'
import { certificateFileName } from '@/app/verify/[code]/download-certificate'

afterEach(cleanup)

it('copies the verification link when it is clicked, and says so', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  const url = 'https://verify.example.test/verify/Abc123'

  render(<VerificationLink url={url} />)
  fireEvent.click(screen.getByRole('button', { name: /^Copy verification link/ }))

  expect(writeText).toHaveBeenCalledWith(url)
  expect(await screen.findByText('Copied')).toBeInTheDocument()
})

it('lists the skills to add by hand, under the LinkedIn profile button only', () => {
  const url = 'https://verify.example.test/verify/Abc123'
  const { rerender } = render(<CredentialActions url={url} addToProfileUrl={url} skills={['Python', 'SQL']} />)
  expect(screen.getByText('Python, SQL')).toBeInTheDocument()

  rerender(<CredentialActions url={url} skills={['Python', 'SQL']} />)
  expect(screen.queryByText('Python, SQL')).not.toBeInTheDocument()
})

it('offers a certificate as a download, and an invoice for printing', () => {
  const url = 'https://verify.example.test/verify/Abc123'
  const { rerender } = render(<CredentialActions url={url} downloadName="Priya - certificate.pdf" />)
  expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Print' })).not.toBeInTheDocument()

  rerender(<CredentialActions url={url} />)
  expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument()
})

it('names the file after the holder, without characters a file system refuses', () => {
  expect(certificateFileName('  A/B: "Priya"  ')).toBe('A B Priya - certificate.pdf')
  expect(certificateFileName('///')).toBe('Certificate - certificate.pdf')
})

it('shares the message and link to the chosen place, and closes on Escape', () => {
  const url = 'https://verify.example.test/verify/Abc123'
  render(<CredentialActions url={url} shareUrl="https://linkedin.example.test" shareMessage="I passed." />)
  expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Share' }))
  const whatsApp = screen.getByRole('link', { name: /WhatsApp/ })
  expect(decodeURIComponent(whatsApp.getAttribute('href') ?? '')).toBe(
    `https://wa.me/?text=I passed. Verify it here: ${url}`,
  )

  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument()
})

it('says what is left to do on LinkedIn once the profile button has been used', () => {
  const url = 'https://verify.example.test/verify/Abc123'
  render(<CredentialActions url={url} addToProfileUrl="#profile" skills={['Python']} />)
  fireEvent.click(screen.getByRole('link', { name: /Add to LinkedIn profile/ }))
  expect(screen.getByText(/To finish on LinkedIn/)).toBeInTheDocument()
})
