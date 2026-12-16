// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CredentialActions, VerificationLink } from '@/app/verify/[code]/CredentialActions'
import { pdfFileName } from '@/app/verify/[code]/download-certificate'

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
  const { rerender } = render(
    <CredentialActions url={url} addToProfileUrl={url} skills={['Python', 'SQL']} downloadName="x.pdf" />,
  )
  expect(screen.getByText('Python, SQL')).toBeInTheDocument()

  rerender(<CredentialActions url={url} skills={['Python', 'SQL']} downloadName="x.pdf" />)
  expect(screen.queryByText('Python, SQL')).not.toBeInTheDocument()
})

it('offers an invoice the share places without LinkedIn', () => {
  const url = 'https://verify.example.test/verify/Abc123'
  render(<CredentialActions url={url} shareMessage="Invoice 1." downloadName="x.pdf" />)
  fireEvent.click(screen.getByRole('button', { name: 'Share' }))
  expect(screen.getByRole('link', { name: /WhatsApp/ })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /LinkedIn/ })).not.toBeInTheDocument()
})

it('names the file after the holder, without characters a file system refuses', () => {
  expect(pdfFileName('  A/B: "Priya"  ', 'certificate')).toBe('A B Priya - certificate.pdf')
  expect(pdfFileName('///', 'INV1')).toBe('Verified - INV1.pdf')
})

it('shares the message and link to the chosen place, and closes on Escape', () => {
  const url = 'https://verify.example.test/verify/Abc123'
  render(
    <CredentialActions
      url={url}
      shareUrl="https://linkedin.example.test"
      shareMessage="I passed."
      downloadName="x.pdf"
    />,
  )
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
  render(<CredentialActions url={url} addToProfileUrl="#profile" skills={['Python']} downloadName="x.pdf" />)
  fireEvent.click(screen.getByRole('link', { name: /Add to LinkedIn profile/ }))
  expect(screen.getByText(/To finish on LinkedIn/)).toBeInTheDocument()
})
