'use client'

import { RankedBars } from './RankedBars'
import type { ReportMetrics } from './metrics'

export function AcquisitionChannelsChart({ data }: { data: ReportMetrics['acquisitionChannels'] }) {
  if (data.length === 0) {
    return <p className="empty-note">No students are enrolled yet.</p>
  }
  return (
    <RankedBars
      rows={data.map((row) => ({ label: row.channel, count: row.students, sharePct: row.sharePct }))}
      unit="student"
      ariaLabel="Students by how they found the institute"
    />
  )
}
