'use client'

import { useRef } from 'react'
import { useDialog } from '@/lib/hooks/useDialog'
import { PillButton } from '@/components/ui/PillButton'
import { AlertCircle, AlertTriangle, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ConfirmDialogProps {
  isOpen: boolean
  onConfirm: () => void
  onCancel: () => void
  title: string
  description?: string
  confirmText?: string
  cancelText?: string
  destructive?: boolean
}

export function ConfirmDialog({
  isOpen,
  onConfirm,
  onCancel,
  title,
  description,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  destructive = false,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialog(isOpen, onCancel, dialogRef)

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200"
      data-testid="confirm-dialog-overlay"
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby={description ? 'confirm-dialog-description' : undefined}
        className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto"
        tabIndex={-1}
      >
        <div className="relative bg-[var(--card)] text-[var(--ink)] shadow-2xl rounded-2xl border border-[var(--border)] p-6 sm:p-7">
          {/* Close button */}
          <button
            onClick={onCancel}
            className="absolute right-4 top-4 p-1.5 rounded-full text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--panel)] transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X size={18} />
          </button>

          <div className="flex items-start gap-3.5 pr-6">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[var(--g5)] text-[var(--g1)]"
              style={{ background: 'linear-gradient(135deg, var(--g4) 0%, var(--panel) 100%)' }}
            >
              {destructive ? <AlertTriangle size={20} /> : <AlertCircle size={20} />}
            </div>

            <div className="flex-1 min-w-0">
              <h2 id="confirm-dialog-title" className="text-base font-bold text-[var(--text-heading)] leading-tight">
                {title}
              </h2>
              {description && (
                <p
                  id="confirm-dialog-description"
                  className="mt-2 text-xs sm:text-sm text-[var(--mute)] leading-relaxed"
                >
                  {description}
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <PillButton type="button" variant="secondary" size="sm" onClick={onCancel}>
              {cancelText}
            </PillButton>
            <PillButton type="button" variant={destructive ? 'danger' : 'primary'} size="sm" onClick={onConfirm}>
              {confirmText}
            </PillButton>
          </div>
        </div>
      </div>
    </div>
  )
}
