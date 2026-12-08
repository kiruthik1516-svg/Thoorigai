'use client'

import { useState } from 'react'
import { AlertCircle, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { CourseCategory } from '@/lib/types'
import { CourseSelectItems } from './CourseSelectItems'
import { emptyAssessmentInput, type Course, type NewAssessmentInput } from './model'

const LABEL = 'text-xs font-semibold text-[var(--text-heading)] mb-1.5 block'
const FIELD = 'w-full min-h-11 rounded-xl text-sm'

export function CreateAssessmentForm({
  courses,
  categories,
  error,
  creating,
  onCreate,
  onCancel,
}: {
  courses: Course[]
  categories: CourseCategory[]
  error: string | null
  creating: boolean
  /** Resolves to true when the assessment was created (the form then resets). */
  onCreate: (input: NewAssessmentInput) => Promise<boolean>
  onCancel: () => void
}) {
  const [form, setForm] = useState<NewAssessmentInput>(emptyAssessmentInput)
  const setField = (field: keyof NewAssessmentInput, value: string) => setForm((prev) => ({ ...prev, [field]: value }))
  const handleSubmit = async () => {
    if (await onCreate(form)) setForm(emptyAssessmentInput())
  }

  return (
    <section className="panel p-5 sm:p-7 space-y-6">
      <div className="pb-4 border-b border-[var(--border)]">
        <h2 className="text-xl font-bold text-[var(--text-heading)]">New assessment</h2>
        <p className="text-sm text-[var(--mute)] mt-1">
          Pick the course, name the test and set what it is out of. You can add scores once it is created.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void handleSubmit()
        }}
        className="space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="assessment-course" className={LABEL}>
              Course <span className="text-rose-500">*</span>
            </label>
            <Select value={form.courseId} onValueChange={(value) => setField('courseId', value as string)}>
              <SelectTrigger id="assessment-course" className="min-h-11 rounded-xl text-sm">
                <SelectValue placeholder="Select a course" />
              </SelectTrigger>
              <SelectContent>
                <CourseSelectItems courses={courses} categories={categories} />
              </SelectContent>
            </Select>
          </div>

          <div>
            <label htmlFor="assessment-title" className={LABEL}>
              Title <span className="text-rose-500">*</span>
            </label>
            <Input
              id="assessment-title"
              value={form.title}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="e.g. Week 3 test"
              className={FIELD}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="assessment-max-score" className={LABEL}>
              Out of (total marks) <span className="text-rose-500">*</span>
            </label>
            <Input
              id="assessment-max-score"
              value={form.maxScore}
              onChange={(e) => setField('maxScore', e.target.value)}
              placeholder="e.g. 30"
              type="number"
              min={0}
              step="0.01"
              className={FIELD}
              required
            />
          </div>
          <div>
            <label htmlFor="assessment-date" className={LABEL}>
              Date <span className="text-rose-500">*</span>
            </label>
            <Input
              id="assessment-date"
              value={form.assessmentDate}
              onChange={(e) => setField('assessmentDate', e.target.value)}
              type="date"
              className={FIELD}
              required
            />
          </div>
        </div>

        <fieldset className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-5 space-y-4">
          <legend className="px-2 text-sm font-bold text-[var(--text-heading)]">
            Google Form and Sheet <span className="font-normal text-[var(--mute)]">(optional)</span>
          </legend>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="assessment-form-url" className={LABEL}>
                Quiz form link
              </label>
              <Input
                id="assessment-form-url"
                value={form.formUrl}
                onChange={(e) => setField('formUrl', e.target.value)}
                placeholder="https://docs.google.com/forms/d/e/.../viewform"
                className={`${FIELD} min-h-10 bg-[var(--card)]`}
              />
              <p className="text-[11px] text-[var(--mute)] mt-1">
                Students open it from a classroom QR code or the shared link.
              </p>
            </div>

            <div>
              <label htmlFor="assessment-sheet-url" className={LABEL}>
                Response sheet link
              </label>
              <Input
                id="assessment-sheet-url"
                value={form.sheetUrl}
                onChange={(e) => setField('sheetUrl', e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className={`${FIELD} min-h-10 bg-[var(--card)]`}
              />
              <p className="text-[11px] text-[var(--mute)] mt-1">One click from the scores page to the responses.</p>
            </div>
          </div>
        </fieldset>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2"
          >
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={onCancel} className="cursor-pointer">
            Cancel
          </Button>
          <Button type="submit" disabled={creating} className="btn-primary min-h-11 px-6 cursor-pointer">
            {creating ? 'Creating...' : 'Create assessment'}
            <Plus size={16} className="ml-1.5" />
          </Button>
        </div>
      </form>
    </section>
  )
}
