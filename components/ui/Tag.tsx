'use client'

import React from 'react'

export interface TagProps {
  children: React.ReactNode
  variant?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'hatched'
  size?: 'sm' | 'md'
  icon?: React.ReactNode
  className?: string
  style?: React.CSSProperties
}

export function Tag({ children, variant = 'neutral', size = 'md', icon, className = '', style }: TagProps) {
  const sizeClass = size === 'sm' ? 'text-[11px]' : 'text-xs'
  const colorClass = {
    neutral: 'text-[var(--mute)]',
    hatched: 'text-[var(--mute)]',
    accent: 'text-[var(--g1)]',
    success: 'text-emerald-700',
    warning: 'text-amber-700',
    danger: 'text-red-600',
    info: 'text-sky-700',
  }[variant]

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold leading-none ${sizeClass} ${colorClass} ${className}`}
      style={style}
    >
      {icon}
      <span>{children}</span>
    </span>
  )
}
