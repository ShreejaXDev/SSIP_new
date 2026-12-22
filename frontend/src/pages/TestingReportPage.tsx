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
    engagement_status?: { message?: string }
    student_engagement?: Record<string, Engagement>
    engagement_distribution?: Record<string, number>
    timeline?: { minute: number; matched: number; unknown: number; uncertain: number; engagement?: Record<string, number> }[]
  }
}

const label = (value: string) => value.replaceAll('_', ' ')
const dateTime = (value: string | null) => value ? new Date(value).toLocaleString() : '—'
const percent = (value: number | null | undefined) => value == null ? '—' : `${Math.round(value * 100)}%`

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
          <Notice>Testing results are separate from official attendance. Recognition confidence measures identity similarity. Engagement requires recorded evidence.</Notice>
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
                      <div><p className="capitalize">Engagement · {label(engagement?.category ?? 'insufficient_evidence')}</p>
                        <p className="text-slate-600">{engagement?.evidence_count ?? 0} engagement observations · confidence {percent(engagement?.average_confidence)}</p>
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
