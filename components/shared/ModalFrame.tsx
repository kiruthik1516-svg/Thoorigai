'use client'

import type { ReactNode, RefObject } from 'react'
import { X } from 'lucide-react'

export function ModalFrame({
  dialogRef,
  title,
  subtitle,
  icon,
  ariaLabel,
  onClose,
  closeDisabled = false,
  destructive = false,
  maxWidth = 'max-w-md',
  zIndex = 'z-50',
  children,
}: {
  dialogRef: RefObject<HTMLDivElement | null>
  title: string
  subtitle?: string
  icon?: ReactNode
  ariaLabel: string
  onClose: () => void
  closeDisabled?: boolean
  destructive?: boolean
  maxWidth?: string
  zIndex?: string
  children: ReactNode
}) {
  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className={`fixed inset-0 ${zIndex} flex items-center justify-center overflow-y-auto bg-black/50 p-3 backdrop-blur-xs sm:p-4 animate-in fade-in duration-150`}
    >
      <div
        className={`my-auto flex max-h-[92vh] w-full ${maxWidth} flex-col overflow-hidden rounded-[26px] border border-[var(--border)] bg-[var(--card)] shadow-2xl animate-in zoom-in-95 duration-150`}
      >
        <div
          className={`flex shrink-0 items-center justify-between border-b px-5 py-4 sm:px-6 ${
            destructive
              ? 'border-rose-500/20 bg-rose-500/10'
              : 'border-[var(--border)] bg-[var(--card)]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            {icon && (
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${
                  destructive
                    ? 'border-rose-500/20 bg-rose-500/20 text-[#b53c37]'
                    : 'border-[var(--border)] bg-[var(--panel)] text-[var(--g1)]'
                }`}
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--text)]">{title}</h2>
              {subtitle && <p className="mt-0.5 truncate text-[11px] text-[var(--mute)]">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            aria-label="Close"
            className="ml-3 shrink-0 rounded-full p-2 text-[var(--mute)] transition-colors hover:bg-[var(--panel)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
