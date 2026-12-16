// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { CredentialActions, VerificationLink } from '@/app/verify/[code]/CredentialActions'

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
