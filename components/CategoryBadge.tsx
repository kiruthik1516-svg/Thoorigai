import React from 'react'

function categoryColor(categoryName: string): string {
  const lower = categoryName.toLowerCase().trim()
  if (lower.includes('internship')) return 'text-emerald-700'
  if (lower.includes('essential')) return 'text-amber-700'
  if (lower.includes('elite')) return 'text-purple-700'
  return 'text-blue-700'
}

export function CategoryBadge({
  categoryName,
  duration,
  className = '',
}: {
  categoryName?: string | null
  duration?: string | null
  className?: string
}) {
  if (!categoryName) return null
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-semibold ${categoryColor(categoryName)} ${className}`}
    >
      <span>{categoryName}</span>
      {duration && <span className="opacity-75 font-normal text-[11px]">({duration})</span>}
    </span>
  )
}
