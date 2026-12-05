'use client'

import { useEffect } from 'react'

/** Copies each column header onto its body cells as `data-label`, for every table inside a `.stack-table`. */
export function labelStackedTables(root: ParentNode) {
  for (const table of root.querySelectorAll('.stack-table table')) {
    const headers = [...table.querySelectorAll('thead th')].map((th) => th.textContent?.trim() ?? '')
    for (const row of table.querySelectorAll('tbody tr')) {
      ;[...row.children].forEach((cell, i) => {
        const text = headers[i] ?? ''
        if (cell.getAttribute('data-label') !== text) cell.setAttribute('data-label', text)
      })
    }
  }
}

/**
 * Mounted once in the dashboard shell. On phones a `.stack-table` shows one card per row (app/app.css), with each
 * value beside its column name; this keeps the names on the cells as tables render, filter and page.
 */
export function StackedTableLabels() {
  useEffect(() => {
    labelStackedTables(document)
    // Child-list changes only: setting data-label is an attribute change, so this never re-triggers itself.
    const observer = new MutationObserver(() => labelStackedTables(document))
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])
  return null
}
