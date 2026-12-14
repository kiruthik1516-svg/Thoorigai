// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { LIVE_SEARCH_DELAY_MS, useLiveSearch } from '@/lib/hooks/useLiveSearch'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const pause = () => act(() => vi.advanceTimersByTime(LIVE_SEARCH_DELAY_MS))

function setup(initial = '') {
  const apply = vi.fn()
  const view = renderHook(({ applied }) => useLiveSearch(applied, apply), { initialProps: { applied: initial } })
  const type = (text: string) => act(() => view.result.current.setValue(text))
  return { apply, type, ...view }
}

describe('useLiveSearch', () => {
  it('searches after a pause, once for a quick burst of typing', () => {
    const { apply, type } = setup()
    type('a')
    type('an')
    type('ann')
    expect(apply).not.toHaveBeenCalled()
    pause()
    expect(apply).toHaveBeenCalledExactlyOnceWith('ann', '')
  })

  it('searches for a single character, and again when the box is emptied', () => {
    const { apply, type } = setup()
    type('a')
    pause()
    type('')
    pause()
    expect(apply.mock.calls).toEqual([
      ['a', ''],
      ['', 'a'],
    ])
  })

  it('does not search on load or for spaces alone', () => {
    const { apply, type } = setup('ann')
    pause()
    type('ann ')
    pause()
    expect(apply).not.toHaveBeenCalled()
  })

  it('keeps newer typing when an earlier search arrives', () => {
    const { result, type, rerender } = setup()
    type('an')
    pause()
    type('anna')
    rerender({ applied: 'an' })
    expect(result.current.value).toBe('anna')
  })

  it('shows a search that changed from outside the box, without sending it back', () => {
    const { apply, result, type, rerender } = setup()
    type('ann')
    pause()
    rerender({ applied: 'ann' })
    rerender({ applied: '' })
    expect(result.current.value).toBe('')
    pause()
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('searches at once on submit and not again after the pause', () => {
    const { apply, result, type } = setup()
    type('ann')
    act(() => result.current.submit('ann'))
    pause()
    expect(apply).toHaveBeenCalledExactlyOnceWith('ann', '')
  })

  it('drops a waiting search when the caller loads the list itself', () => {
    const { apply, result, type } = setup()
    type('ann')
    act(() => result.current.settle(''))
    pause()
    expect(apply).not.toHaveBeenCalled()
  })
})
