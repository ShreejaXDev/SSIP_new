import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, FlaskConical } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Card, Notice, secondaryButton } from '../components/FormBits'
import { PageHeader, StatusBadge, statusToneFor } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { errorMessage } from '../services/errors'
import { fetchGet, queryKeys } from '../services/queries'

type Engagement = { category: string; evidence_count: number; average_confidence: number | null }
type Student = {
  student_id: string
  full_name: string
  enrollment_number: string
  batch_name: string | null
  detections: number
  best_confidence: number | null
}
type Report = {
  session: {
    subject_name: string
    subject_code: string | null
    division_name: string
    faculty_name: string | null
    topic: string | null
    started_at: string | null
    ended_at: string | null
    duration_seconds: number
    status: string
  }
  testing_summary: {
    enrolled_students_count: number
    recognized_students_count: number
    recognized_students: Student[]
    unknown_faces_count: number
    uncertain_faces_count: number
    total_events: number
    engagement_status?: { message?: string; status?: string; service_running?: boolean }
    classroom_engagement?: {
      total_observations: number
      total_valid_crops: number
      total_rejected_crops: number
      orientation_index: number | null
      combined_score?: number | null
      score_breakdown?: {
        body_gesture_score: number | null
        face_cue_score: number | null
        expression_score?: number | null
        posture_movement_score: number | null
      }
      diverted_percentage: number | null
      obscured_percentage: number | null
      evidence_coverage_percentage: number
      scoring_formula?: string
      model_version?: string
      avg_latency_ms: number | null
      avg_fps: number | null
      counts: { oriented: number; diverted: number; obscured: number }
    }
    student_engagement?: Record<string, Engagement>
    engagement_distribution?: Record<string, number>
    timeline?: { minute: number; matched: number; unknown: number; uncertain: number; engagement?: Record<string, number> }[]
  }
}

const label = (value: string) => value.replaceAll('_', ' ')
const dateTime = (value: string | null) => value ? new Date(value).toLocaleString() : '—'
const percent = (value: number | null | undefined) => value == null ? '—' : `${Math.round(value * 100)}%`

function describeBehavior(ce: NonNullable<Report['testing_summary']['classroom_engagement']>): string {
  const score = ce.combined_score ?? ce.orientation_index
  if (score == null || ce.total_observations === 0) {
    return 'Insufficient visual evidence was collected during this session to summarize classroom orientation and activity.'
  }
  const tier =
    score >= 75
      ? 'High observable orientation and activity'
      : score >= 45
        ? 'Moderate observable orientation and activity'
        : 'Low observable orientation and activity'
  const parts: string[] = [
    `${tier} (${score}/100) across ${ce.total_observations} recorded frames (${ce.evidence_coverage_percentage}% valid crop coverage).`,
  ]
  if (ce.score_breakdown?.body_gesture_score != null) {
    parts.push(`Body orientation (MobileNetV2): ${ce.score_breakdown.body_gesture_score}% oriented`)
  }
  if (ce.diverted_percentage != null || ce.obscured_percentage != null) {
    parts.push(`(${ce.diverted_percentage ?? 0}% diverted, ${ce.obscured_percentage ?? 0}% obscured).`)
  }
  if (ce.score_breakdown?.face_cue_score != null) {
    parts.push(`Facial head-orientation forward: ${ce.score_breakdown.face_cue_score}%.`)
  }
  if (ce.score_breakdown?.expression_score != null) {
    parts.push(`Facial expression engagement score (FER-2013 MobileNetV2): ${ce.score_breakdown.expression_score}%.`)
  }
  if (ce.score_breakdown?.posture_movement_score != null) {
    parts.push(`Pose/posture visibility: ${ce.score_breakdown.posture_movement_score}%.`)
  }
  return parts.join(' ')
}

export default function TestingReportPage() {
  const { sessionId } = useParams()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'
  const report = useQuery({
    queryKey: queryKeys.testingSessionDetail(sessionId ?? ''),
    queryFn: () => fetchGet<Report>(`/faculty/testing-sessions/${sessionId}`),
    enabled: !!sessionId,
  })
  const session = report.data?.session
  const summary = report.data?.testing_summary
  return (
    <div className="space-y-6">
      <Link className={secondaryButton} to={`${base}/history`}><ArrowLeft className="size-4" /> Back to history</Link>
      <PageHeader eyebrow="Testing Session Report" eyebrowIcon={FlaskConical}
        title={session?.subject_name ?? 'Testing Session Analysis'}
        detail={session ? `${session.subject_code ?? ''} · Division ${session.division_name}` : 'Review recorded session evidence.'} />
      {report.isPending ? <p>Loading report…</p> : report.error ? (
        <Notice tone="error">{errorMessage(report.error)}</Notice>
      ) : session && summary && (
        <>
          <Notice>Testing results are separate from official attendance. Recognition confidence measures identity similarity. Activity scores reflect observable orientation, posture, and visibility cues.</Notice>
          {summary.classroom_engagement && (
            <Card className="border-2 border-[#800020]/20 bg-[#FDF2F4]/40">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#800020]">Total Overall Classroom Score</p>
                  <p className="mt-1 text-3xl font-extrabold text-[#1E293B]">
                    {(summary.classroom_engagement.combined_score ?? summary.classroom_engagement.orientation_index) != null
                      ? `${summary.classroom_engagement.combined_score ?? summary.classroom_engagement.orientation_index} / 100`
                      : 'Insufficient evidence'}
                  </p>
                </div>
                <StatusBadge
                  tone={
                    (summary.classroom_engagement.combined_score ?? summary.classroom_engagement.orientation_index ?? -1) >= 75
                      ? 'green'
                      : (summary.classroom_engagement.combined_score ?? summary.classroom_engagement.orientation_index ?? -1) >= 45
                        ? 'amber'
                        : 'slate'
                  }
                >
                  {(summary.classroom_engagement.combined_score ?? summary.classroom_engagement.orientation_index) == null
                    ? 'Insufficient Evidence'
                    : (summary.classroom_engagement.combined_score ?? summary.classroom_engagement.orientation_index ?? 0) >= 75
                      ? 'High Activity'
                      : (summary.classroom_engagement.combined_score ?? summary.classroom_engagement.orientation_index ?? 0) >= 45
                        ? 'Moderate Activity'
                        : 'Low Activity'}
                </StatusBadge>
              </div>
              <p className="mt-3 text-sm leading-6 text-[#334155]">
                {describeBehavior(summary.classroom_engagement)}
              </p>
            </Card>
          )}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-bold">Lecture overview</h2>
              <StatusBadge tone={statusToneFor(session.status)}>{label(session.status)}</StatusBadge>
            </div>
            <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <p>Faculty · {session.faculty_name ?? '—'}</p>
              <p>Topic · {session.topic || '—'}</p>
              <p>Started · {dateTime(session.started_at)}</p>
              <p>Ended · {dateTime(session.ended_at)}</p>
              <p>Duration · {Math.floor(session.duration_seconds / 60)}m {session.duration_seconds % 60}s</p>
            </div>
          </Card>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Identified students', `${summary.recognized_students_count} / ${summary.enrolled_students_count}`],
              ['Matched observations', summary.recognized_students.reduce((sum, student) => sum + student.detections, 0)],
              ['Unknown observations', summary.unknown_faces_count],
              ['Uncertain observations', summary.uncertain_faces_count],
            ].map(([title, value]) => <Card key={title}><p className="text-xs text-slate-600">{title}</p><p className="mt-1 text-2xl font-bold">{value}</p></Card>)}
          </div>
          <Card>
            <h2 className="font-bold">Classroom Orientation &amp; Activity Summary (Anonymous)</h2>
            <p className="mt-1 text-sm text-slate-600">{summary.engagement_status?.message ?? 'Observable MobileNetV2 indicators only; separate from student identity and attendance.'}</p>
            {summary.classroom_engagement && summary.classroom_engagement.total_observations > 0 ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-xs text-slate-600">Overall Combined Score</p>
                  <p className="mt-1 text-xl font-bold">
                    {(summary.classroom_engagement.combined_score ?? summary.classroom_engagement.orientation_index) != null
                      ? `${summary.classroom_engagement.combined_score ?? summary.classroom_engagement.orientation_index} / 100`
                      : 'Insufficient evidence'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Coverage {summary.classroom_engagement.evidence_coverage_percentage}%
                    {summary.classroom_engagement.score_breakdown && (
                      <> · Body {summary.classroom_engagement.score_breakdown.body_gesture_score ?? '—'} · Face {summary.classroom_engagement.score_breakdown.face_cue_score ?? '—'} · Posture {summary.classroom_engagement.score_breakdown.posture_movement_score ?? '—'}</>
                    )}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-xs text-slate-600">Observations &amp; Crops</p>
                  <p className="mt-1 text-xl font-bold">{summary.classroom_engagement.total_observations}</p>
                  <p className="text-xs text-slate-500">{summary.classroom_engagement.total_valid_crops} valid · {summary.classroom_engagement.total_rejected_crops} rejected</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-xs text-slate-600">Diverted / Obscured</p>
                  <p className="mt-1 text-xl font-bold">
                    {summary.classroom_engagement.diverted_percentage != null
                      ? `${summary.classroom_engagement.diverted_percentage}% / ${summary.classroom_engagement.obscured_percentage}%`
                      : '—'}
                  </p>
                  <p className="text-xs text-slate-500">{summary.classroom_engagement.counts.diverted} diverted · {summary.classroom_engagement.counts.obscured} obscured</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-xs text-slate-600">Speed &amp; Model</p>
                  <p className="mt-1 text-xl font-bold">{summary.classroom_engagement.avg_fps != null ? `${summary.classroom_engagement.avg_fps} fps` : '—'}</p>
                  <p className="text-xs text-slate-500">{summary.classroom_engagement.avg_latency_ms != null ? `${summary.classroom_engagement.avg_latency_ms} ms` : '—'}</p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-600">No anonymous classroom engagement observations were recorded.</p>
            )}
          </Card>
          <Card>
            <h2 className="font-bold">Student engagement</h2>
            <p className="mt-1 text-sm text-slate-600">{summary.engagement_status?.message ?? 'Engagement is shown only when recorded evidence is available.'}</p>
            {summary.engagement_distribution && (
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {Object.entries(summary.engagement_distribution).map(([category, count]) => (
                  <span key={category} className="rounded-lg border border-slate-200 px-3 py-2 capitalize">{label(category)} · {count}</span>
                ))}
              </div>
            )}
            {summary.recognized_students.length === 0 ? <p className="mt-4 text-sm text-slate-600">No students were positively identified.</p> : (
              <div className="mt-4 space-y-2">
                {summary.recognized_students.map((student) => {
                  const engagement = summary.student_engagement?.[student.student_id]
                  return (
                    <div key={student.student_id} className="grid gap-2 rounded-xl border border-slate-200 p-3 text-sm sm:grid-cols-2">
                      <div><p className="font-semibold">{student.full_name}</p><p className="text-slate-600">{student.enrollment_number}{student.batch_name ? ` · ${student.batch_name}` : ''}</p></div>
                      <div><p className="capitalize">Activity Score · {engagement?.average_confidence != null ? `${Math.round(engagement.average_confidence * 100)} / 100` : 'Insufficient evidence'} ({label(engagement?.category ?? 'insufficient_evidence')})</p>
                        <p className="text-slate-600">{engagement?.evidence_count ?? 0} combined observations</p>
                        <p className="text-slate-600">{student.detections} identity matches · peak similarity {percent(student.best_confidence)}</p></div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
          <Card>
            <h2 className="font-bold">Lecture observation timeline</h2>
            <p className="mt-1 text-sm text-slate-600">Recorded face observations in five-minute intervals. Counts may include repeated sightings.</p>
            {summary.timeline?.length ? (
              <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm">
                <thead><tr><th>Minutes</th><th>Matched</th><th>Unknown</th><th>Uncertain</th><th>Engagement observations</th></tr></thead>
                <tbody>{summary.timeline.map((bucket) => <tr key={bucket.minute} className="border-t border-slate-200">
                  <td className="py-2">{bucket.minute}–{bucket.minute + 5}</td><td>{bucket.matched}</td><td>{bucket.unknown}</td><td>{bucket.uncertain}</td>
                  <td className="py-2 text-xs">{Object.entries(bucket.engagement ?? {}).filter(([, count]) => count > 0)
                    .map(([category, count]) => `${label(category)}: ${count}`).join(' · ') || '—'}</td>
                </tr>)}</tbody>
              </table></div>
            ) : <p className="mt-3 text-sm text-slate-600">No timestamped observations available.</p>}
          </Card>
        </>
      )}
    </div>
  )
}
