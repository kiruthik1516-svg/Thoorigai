// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { GlideHighlight } from '@/components/shared/GlideHighlight'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// jsdom has no layout: each link sits at its own left edge, 60px wide.
function layOut(host: HTMLElement) {
  host.getBoundingClientRect = () => ({ left: 10, top: 10, width: 400, height: 40 }) as DOMRect
  host.querySelectorAll('a').forEach((link, i) => {
    link.getBoundingClientRect = () => ({ left: 10 + i * 70, top: 12, width: 60, height: 28 }) as DOMRect
  })
}

function row() {
  const view = render(
    <nav className="glide" data-testid="row">
      <GlideHighlight />
      <a href="#a" aria-current="true">
        A
      </a>
      <a href="#b">B</a>
      <a href="#c">C</a>
    </nav>,
  )
  const host = view.getByTestId('row')
  layOut(host)
  return { host, highlight: () => host.querySelector<HTMLElement>('.glide-highlight')! }
}

describe('GlideHighlight', () => {
  it('follows the choice whose mark moves, even though nothing re-renders', async () => {
    const { host, highlight } = row()
    const [, b] = host.querySelectorAll('a')
    // Re-measure now that the fake layout is in place.
    host.querySelector('a')!.setAttribute('aria-current', 'true')
    await waitFor(() => expect(highlight().style.transform).toBe('translate(0px, 2px)'))
    expect(host).toHaveAttribute('data-glide-ready')

    host.querySelector('a')!.removeAttribute('aria-current')
    b.setAttribute('aria-current', 'true')
    await waitFor(() => expect(highlight().style.transform).toBe('translate(70px, 2px)'))
    expect(highlight()).toHaveClass('transition-[transform,width,height]', 'motion-reduce:transition-none')
    expect(highlight().style.width).toBe('60px')
  })

  it('hides when nothing is chosen and hands the fill back to the choices', async () => {
    const { host, highlight } = row()
    host.querySelector('a')!.removeAttribute('aria-current')
    await waitFor(() => expect(highlight().style.opacity).toBe('0'))
    expect(host).not.toHaveAttribute('data-glide-ready')
  })

  it('understands aria-pressed and aria-selected as well', async () => {
    const { host, highlight } = row()
    host.querySelector('a')!.removeAttribute('aria-current')
    host.querySelectorAll('a')[2].setAttribute('aria-selected', 'true')
    await waitFor(() => expect(highlight().style.transform).toBe('translate(140px, 2px)'))
  })
  describe('a link that loads a new page', () => {
    const slide = async () => {
      const { host, highlight } = row()
      host.querySelector('a')!.setAttribute('aria-current', 'true')
      await waitFor(() => expect(host).toHaveAttribute('data-glide-ready'))
      host.querySelectorAll('a').forEach((link, i) => {
        link.setAttribute('href', i === 0 ? '/' : `/?tab=${i}`)
      })
      return { host, highlight }
    }

    it('moves the highlight on the click, before the server answers', async () => {
      const { host, highlight } = await slide()
      const [, b] = host.querySelectorAll('a')
      b.addEventListener('click', (e) => e.preventDefault())
      fireEvent.click(b)
      await waitFor(() => expect(highlight().style.transform).toBe('translate(70px, 2px)'))
      expect(b).toHaveAttribute('data-pending')
    })

    it('lets go once the real mark arrives', async () => {
      const { host } = await slide()
      const [a, b] = host.querySelectorAll('a')
      b.addEventListener('click', (e) => e.preventDefault())
      fireEvent.click(b)
      await waitFor(() => expect(b).toHaveAttribute('data-pending'))
      a.removeAttribute('aria-current')
      b.setAttribute('aria-current', 'true')
      await waitFor(() => expect(b).not.toHaveAttribute('data-pending'))
    })

    it('ignores the pick that is already chosen and clicks with a modifier key', async () => {
      const { host } = await slide()
      const [a, b] = host.querySelectorAll('a')
      a.addEventListener('click', (e) => e.preventDefault())
      b.addEventListener('click', (e) => e.preventDefault())
      fireEvent.click(a)
      fireEvent.click(b, { ctrlKey: true })
      expect(host.querySelector('[data-pending]')).toBeNull()
    })
  })
})
