'use client'

import { useRef, useState } from 'react'
import { useDialog } from '@/lib/hooks/useDialog'
import { AlertCircle, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react'
import type { Course } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/api/error-message'
import { courseNameMatches } from './model'
import { ModalFrame } from '@/components/shared/ModalFrame'

export function DeleteCourseModal({
  course,
  onDelete,
  onClose,
  onDeleted,
}: {
  course: Course
  onDelete: (id: string) => Promise<void>
  onClose: () => void
  onDeleted: () => void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialog(true, onClose, dialogRef)
  const [typedName, setTypedName] = useState('')
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const nameMatched = courseNameMatches(course, typedName)

  const handleConfirm = async () => {
    if (!nameMatched) {
      setError('The course name you entered does not match.')
      return
    }
    setDeleting(true)
    setError('')
    try {
      await onDelete(course.id)
      onDeleted()
    } catch (err) {
      setError(errorMessage(err, 'Failed to delete course. Please check if active dependencies prevent removal.'))
      setDeleting(false)
    }
  }

  return (
    <ModalFrame
      dialogRef={dialogRef}
      ariaLabel="Delete course"
      title="Delete course"
      subtitle="Permanent action"
      icon={<ShieldAlert size={18} />}
      onClose={onClose}
      closeDisabled={deleting}
      destructive
      zIndex="z-[60]"
    >
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          <div className="p-3.5 bg-amber-50/80 border border-amber-200/80 rounded-lg text-xs space-y-2 text-amber-900">
            <div className="flex items-center gap-2 font-semibold text-amber-800">
              <AlertTriangle size={15} className="shrink-0 text-amber-600" />
              <span>This cannot be undone</span>
            </div>
            <p className="leading-relaxed">
              Deleting <strong className="text-gray-900 font-semibold">{course.name}</strong> is permanent. A course
              that still has enrolled students, attendance, assessments or materials cannot be deleted: the error lists
              what still depends on it, so move or remove those first.
            </p>
          </div>

          <div>
            <label htmlFor="delete-course-name" className="mb-1.5 block text-xs font-bold text-[var(--text)]">
              To confirm deletion, please type the course name:
            </label>
            <div className="mb-2 rounded-lg border border-[var(--border)] bg-[var(--panel)] p-2 text-center font-mono text-xs font-semibold text-[var(--text)] select-all">
              {course.name}
            </div>
            <input
              id="delete-course-name"
              type="text"
              value={typedName}
              onChange={(e) => {
                setTypedName(e.target.value)
                if (error) setError('')
              }}
              placeholder="Type the exact course name here"
              disabled={deleting}
              className="w-full rounded-full border border-[var(--border)] bg-[var(--panel)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text)] focus:border-[#b53c37] focus:outline-none focus:ring-1 focus:ring-[#b53c37]/30"
              autoFocus
            />
            <div className="mt-1.5 flex items-center justify-between text-xs">
              {typedName.trim().length === 0 ? (
                <span className="text-[var(--mute)]">Course name required to proceed</span>
              ) : nameMatched ? (
                <span className="text-emerald-600 font-medium flex items-center gap-1">
                  <CheckCircle2 size={13} /> Name matched. You may proceed.
                </span>
              ) : (
                <span className="text-amber-600">Course name does not match yet</span>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-600 flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex shrink-0 items-center justify-end gap-3 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={deleting}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={!nameMatched || deleting}
              className="bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {deleting ? 'Deleting...' : 'Permanently Delete Course'}
            </Button>
          </div>
        </div>
    </ModalFrame>
  )
}
