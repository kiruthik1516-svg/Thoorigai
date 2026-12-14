'use client'

import { useRouter } from 'next/navigation'
import { useLiveSearch } from '@/lib/hooks/useLiveSearch'

/** The record list's search box: the list is filtered on the server as the user types. */
export function RecordSearchInput({
  search,
  baseHref,
  className,
}: {
  search: string
  /** The list's address with its filters kept, without a search term. */
  baseHref: string
  className: string
}) {
  const router = useRouter()
  const { value, setValue, submit } = useLiveSearch(search, (term) => {
    router.replace(term ? `${baseHref}&search=${encodeURIComponent(term)}` : baseHref, { scroll: false })
  })

  return (
    <input
      id="record-search"
      name="search"
      type="search"
      maxLength={100}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        submit(value)
      }}
      placeholder="Search by name or phone"
      className={className}
    />
  )
}
