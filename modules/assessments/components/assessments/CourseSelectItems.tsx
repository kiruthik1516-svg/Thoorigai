import { SelectItem } from '@/components/ui/select'
import type { CourseCategory } from '@/lib/types'
import type { Course } from './model'

const HEADING = 'px-2.5 py-1 text-[11px] font-bold text-[var(--mute)] uppercase tracking-wider'

/** The courses as select items, grouped under their category; courses without one go last. */
export function CourseSelectItems({ courses, categories }: { courses: Course[]; categories: CourseCategory[] }) {
  const categoryIds = new Set(categories.map((cat) => String(cat.id)))
  const others = courses.filter((c) => !c.categoryId || !categoryIds.has(String(c.categoryId)))
  return (
    <>
      {categories.map((cat) => {
        const inCategory = courses.filter((c) => String(c.categoryId) === String(cat.id))
        if (inCategory.length === 0) return null
        return (
          <div key={cat.id} className="py-1">
            <div className={HEADING}>{cat.name}</div>
            {inCategory.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </div>
        )
      })}
      {others.length > 0 && (
        <div className="py-1">
          {categories.length > 0 && <div className={HEADING}>Other courses</div>}
          {others.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </div>
      )}
      {courses.length === 0 && (
        <div className="px-3 py-3 text-xs text-[var(--mute)] text-center">No courses available</div>
      )}
    </>
  )
}
