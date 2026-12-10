import Link from 'next/link'

/** Shown to staff with no assigned or pinned course, in place of the "my courses" switch. */
export function PinCoursesHint() {
  return (
    <div className="mb-4 rounded-2xl border border-dashed border-[var(--border)] px-4 py-3 text-xs text-[var(--mute)]">
      Pin the courses you teach on{' '}
      <Link href="/attendance" className="font-semibold text-[var(--g1)] underline underline-offset-2">
        Attendance
      </Link>{' '}
      to see your own students first.
    </div>
  )
}
