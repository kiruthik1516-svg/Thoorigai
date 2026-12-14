'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowLeft, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import type { CourseCategory } from '@/lib/types'
import { apiErrorMessage } from '@/lib/api/error-message'
import { GoogleFormsImportModal } from './GoogleFormsImportModal'
import { ClassroomQRModal } from './ClassroomQRModal'
import { type Assessment, type Course, type NewAssessmentInput } from './assessments/model'
import { useGradingStudio } from './assessments/useGradingStudio'
import { CreateAssessmentForm } from './assessments/CreateAssessmentForm'
import { AssessmentLibrary } from './assessments/AssessmentLibrary'
import { GradingStudio } from './assessments/GradingStudio'

export type { Assessment, Course } from './assessments/model'

export function Assessments({
  initialAssessments = [],
  initialCourses = [],
  categories = [],
  initialTotalCount = 0,
  initialPage = 1,
  initialPageSize = 25,
  initialCourseId = '',
  initialSearch = '',
  initialDataLoaded = false,
}: {
  initialAssessments?: Assessment[]
  initialCourses?: Course[]
  categories?: CourseCategory[]
  initialTotalCount?: number
  initialPage?: number
  initialPageSize?: number
  initialCourseId?: string
  initialSearch?: string
  initialDataLoaded?: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()

  const [assessments, setAssessments] = useState<Assessment[]>(initialAssessments)
  const [courses, setCourses] = useState<Course[]>(initialCourses)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null)
  const [deleteResultId, setDeleteResultId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [activeTab, setActiveTab] = useState<'library' | 'create'>('library')
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [isQRModalOpen, setIsQRModalOpen] = useState(false)

  const [assessmentFilters, setAssessmentFilters] = useState({
    courseId: initialCourseId,
    pageSize: initialPageSize,
    page: initialPage,
  })
  const [assessmentTotalCount, setAssessmentTotalCount] = useState(initialTotalCount)

  // A new page, course or search from the server replaces the list without remounting the screen, so
  // the search box keeps its cursor while the user types.
  const [serverList, setServerList] = useState(initialAssessments)
  if (initialDataLoaded && serverList !== initialAssessments) {
    setServerList(initialAssessments)
    setAssessments(initialAssessments)
    setAssessmentTotalCount(initialTotalCount)
    setAssessmentFilters({ courseId: initialCourseId, pageSize: initialPageSize, page: initialPage })
  }

  const selectedAssessment = useMemo(
    () => assessments.find((a) => a.id === selectedAssessmentId) || null,
    [assessments, selectedAssessmentId],
  )
  const studio = useGradingStudio(selectedAssessment, { onError: setError, onNotice: setNotice })

  // Without server-rendered data, load courses and the first page in the browser.
  const loadInitialData = useCallback(async () => {
    try {
      const response = await fetch('/api/courses?page=1&pageSize=100')
      if (!response.ok) throw new Error('Failed to fetch courses')
      const data = await response.json()
      setCourses(data.data || [])
    } catch {
      // Non-fatal fallback
    }

    setLoading(true)
    setError(null)
    try {
      const queryParams = new URLSearchParams()
      if (initialCourseId) queryParams.append('courseId', initialCourseId)
      queryParams.append('pageSize', String(initialPageSize))
      queryParams.append('page', String(initialPage))
      const response = await fetch(`/api/assessments?${queryParams.toString()}`)
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(apiErrorMessage(errorData, 'Failed to fetch assessments'))
      }
      const data = await response.json()
      setAssessments(data.data || [])
      setAssessmentTotalCount(data.totalCount || 0)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred')
    } finally {
      setLoading(false)
    }
  }, [initialCourseId, initialPage, initialPageSize])

  useEffect(() => {
    if (!initialDataLoaded) void loadInitialData()
  }, [initialDataLoaded, loadInitialData])

  const navigateToPage = (courseId: string, page: number, search = initialSearch, typing = false) => {
    const params = new URLSearchParams()
    if (courseId) params.set('courseId', courseId)
    if (search) params.set('search', search)
    params.set('page', String(page))
    params.set('pageSize', String(assessmentFilters.pageSize))
    // Typing keeps one history entry and leaves the scroll position alone.
    if (typing) router.replace(`${pathname}?${params}`, { scroll: false })
    else router.push(`${pathname}?${params}`)
  }

  const handleCourseFilterChange = (courseId: string) => {
    setAssessmentFilters((prev) => ({ ...prev, courseId, page: 1 }))
    navigateToPage(courseId, 1)
  }

  const handleCreateAssessment = async (input: NewAssessmentInput) => {
    if (!input.courseId || !input.title || !input.maxScore || !input.assessmentDate) {
      setError('Please fill in all required fields.')
      return false
    }

    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/assessments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: input.courseId,
          title: input.title,
          maxScore: parseFloat(input.maxScore),
          assessmentDate: input.assessmentDate,
          formUrl: input.formUrl || null,
          sheetUrl: input.sheetUrl || null,
        }),
      })
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(apiErrorMessage(errorData, 'Failed to create assessment'))
      }
      const data = await response.json()
      setAssessments((prev) => [data.data, ...prev])
      setAssessmentTotalCount((count) => count + 1)
      setActiveTab('library')
      setNotice('Assessment created successfully.')
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while creating assessment')
      return false
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteResult = async () => {
    if (!deleteResultId) return
    if (await studio.removeResult(deleteResultId)) setDeleteResultId(null)
  }

  const openAssessment = (assessmentId: string | null) => {
    setError(null)
    setSelectedAssessmentId(assessmentId)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-heading)]">Assessments</h1>
          <p className="text-sm text-[var(--mute)] mt-1">
            Set tests and quizzes for each course, then record every student&rsquo;s score.
          </p>
        </div>

        {selectedAssessmentId || activeTab === 'create' ? (
          <Button
            variant="outline"
            onClick={() => {
              setError(null)
              setSelectedAssessmentId(null)
              setActiveTab('library')
            }}
            className="btn-secondary self-start sm:self-auto cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>Back to assessments</span>
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => setActiveTab('create')}
            className="btn-primary self-start sm:self-auto cursor-pointer"
          >
            <Plus size={16} />
            <span>New assessment</span>
          </Button>
        )}
      </div>

      {/* 2. Main Viewport */}
      {!selectedAssessment ? (
        <>
          {activeTab === 'create' && (
            <CreateAssessmentForm
              courses={courses}
              categories={categories}
              error={error}
              creating={loading}
              onCreate={handleCreateAssessment}
              onCancel={() => setActiveTab('library')}
            />
          )}

          {activeTab === 'library' && (
            <AssessmentLibrary
              assessments={assessments}
              courses={courses}
              categories={categories}
              courseFilter={assessmentFilters.courseId}
              search={initialSearch}
              page={initialPage}
              pageSize={assessmentFilters.pageSize}
              totalCount={assessmentTotalCount}
              onCourseChange={handleCourseFilterChange}
              onSearch={(search) => navigateToPage(assessmentFilters.courseId, 1, search, true)}
              onPage={(page) => navigateToPage(assessmentFilters.courseId, page)}
              onOpen={openAssessment}
              onCreate={() => setActiveTab('create')}
            />
          )}
        </>
      ) : (
        /* 3. GRADING & RESULTS STUDIO */
        <GradingStudio
          assessment={selectedAssessment}
          students={studio.students}
          results={studio.results}
          bulkScores={studio.bulkScores}
          saving={studio.saving}
          error={error}
          onScoreChange={studio.setScore}
          onSaveScores={studio.saveScores}
          onDeleteResult={setDeleteResultId}
          onRefresh={studio.refreshResults}
          onOpenImport={() => setIsImportModalOpen(true)}
          onOpenQr={() => setIsQRModalOpen(true)}
        />
      )}

      {/* Global Modals & Live Region */}
      <GoogleFormsImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        assessmentId={selectedAssessment?.id || ''}
        assessmentTitle={selectedAssessment?.title || ''}
        maxScore={selectedAssessment?.maxScore || 100}
        enrolledStudents={studio.students}
        existingResults={studio.results}
        onImportSuccess={() => {
          studio.refreshResults()
          setNotice('Google Forms responses imported successfully.')
        }}
      />

      <ClassroomQRModal
        isOpen={isQRModalOpen}
        onClose={() => setIsQRModalOpen(false)}
        formUrl={selectedAssessment?.formUrl || ''}
        title={selectedAssessment?.title || ''}
        courseName={selectedAssessment?.courseName || ''}
      />

      <p role="status" aria-live="polite" className="sr-only">
        {notice}
      </p>

      <ConfirmDialog
        isOpen={deleteResultId !== null}
        title="Delete assessment result?"
        description="This removes the recorded score for this student."
        confirmText="Delete result"
        destructive
        onCancel={() => setDeleteResultId(null)}
        onConfirm={() => void handleDeleteResult()}
      />
    </div>
  )
}
