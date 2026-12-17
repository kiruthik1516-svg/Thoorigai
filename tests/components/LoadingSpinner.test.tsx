// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { LoadingSpinner } from '@/components/LoadingSpinner'

vi.mock('next/navigation', () => ({ usePathname: () => '/courses', useSearchParams: () => new URLSearchParams() }))
vi.mock('@tanstack/react-query', () => ({ useIsFetching: () => 0 }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function click(onClick?: (e: React.MouseEvent) => void) {
  vi.useFakeTimers()
  render(
    <>
      <LoadingSpinner />
      <a href="/courses?categoryId=b" onClick={onClick}>
        tab
      </a>
    </>,
  )
  fireEvent.click(screen.getByText('tab'))
  await act(async () => {
    vi.advanceTimersByTime(10)
  })
}

describe('top loading bar', () => {
  it('shows for a link that loads a new page', async () => {
    await click()
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
  })

  it('stays hidden when the page handles the click itself', async () => {
    await click((e) => e.preventDefault())
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })
})
