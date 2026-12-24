import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BarChart3, CheckCircle2, FileText, Printer, Users, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, Notice, secondaryButton } from '../components/FormBits'
import {
  ChartCard,
  DashboardSkeleton,
  DashboardStatCard,
  DataTable,
  EmptyState,
  PageHeader,
  StatusBadge,
  statusToneFor,
} from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { preloadRoute } from '../routePages'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { SUMMARY_STALE_MS, fetchGet, queryKeys } from '../services/queries'

type Student = {
  student_id: string
  student_name: string
  enrollment_number: string
  roll_number: string
  profile_photo_url: string | null
  recognition_status: string
  status: string
  engagement_score: number | null
  engagement_category: string
}
type LectureReport = {
  lecture_session_id: string
  subject_id: string
  subject_name: string
  division_id: string
  division_name: string
  faculty_id: string
  scheduled_at: string
  started_at: string | null
  ended_at: string | null
  topic: string | null
  status: string
  total_enrolled: number
  total_present: number
  total_absent: number
  attendance_percentage: number
  average_classroom_engagement: number | null
  engagement_distribution: Record<string, number>
  classroom_engagement?: {
    total_observations: number
    eligible_observations: number
    avg_people_detected: number
    total_valid_crops: number
    total_rejected_crops: number
    counts: { oriented: number; diverted: number; obscured: number }
    proportions: { oriented: number; diverted: number; obscured: number; insufficient_evidence: number }
    orientation_index: number | null
    combined_score?: number | null
    score_breakdown?: {
      body_gesture_score: number | null
      face_cue_score: number | null
      posture_movement_score: number | null
    }
    diverted_percentage: number | null
    obscured_percentage: number | null
    evidence_coverage_percentage: number
    scoring_formula?: string
    face_indicators?: {
      avg_faces_detected: number | null
      avg_face_confidence: number | null
      head_orientation_forward_pct: number | null
      gaze_direction: string
    }
    body_indicators?: {
      avg_visible_keypoints: number | null
      upright_shoulders_visible_total: number
    }
    avg_latency_ms: number | null
    avg_fps: number | null
    status: string
    model_version?: string
    elapsed_minutes?: number
    time_windows?: {
      interval_minutes: number
      label: string
      completed: boolean
      status: string
      total_observations: number
      eligible_observations: number
      avg_people_detected: number | null
      valid_crop_count: number | null
      rejected_crop_count: number | null
      orientation_index: number | null
      oriented_proportion: number | null
      diverted_proportion: number | null
      obscured_proportion: number | null
      insufficient_evidence_proportion: number | null
    }[]
  }
  students: Student[]
  absent_students: Student[]
}
type HistoryItem = { id: string; lecture_date: string; average_engagement: number | null }

const colors = ['#15803D', '#B45309', '#991B1B', '#94A3B8']

export default function LectureReportPage() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'
  const [mutationError, setMutationError] = useState('')
  const [notice, setNotice] = useState('')

  const reportQ = useQuery({
    queryKey: queryKeys.lectureReport(sessionId ?? ''),
    queryFn: () => fetchGet<LectureReport>(`/faculty/lectures/${sessionId}/report`),
    enabled: !!sessionId,
    staleTime: SUMMARY_STALE_MS,
  })
  const historyQ = useQuery({
    queryKey: queryKeys.facultyHistory(),
    queryFn: () => fetchGet<HistoryItem[]>('/faculty/history'),
    enabled: !!sessionId,
    staleTime: SUMMARY_STALE_MS,
  })

  const report = reportQ.data ?? null
  const history = useMemo(
    () => (historyQ.data ?? []).filter((item) => item.id !== sessionId && item.average_engagement != null),
    [historyQ.data, sessionId],
  )
  const loading = reportQ.isPending && !reportQ.data
  const queryErr = reportQ.error || historyQ.error
  const error = mutationError || (queryErr ? errorMessage(queryErr) : '')

  const trend = useMemo(
    () =>
      [...history]
        .reverse()
        .map((item) => ({
          date: new Date(item.lecture_date).toLocaleDateString(),
          score: Number((item.average_engagement! * 100).toFixed(1)),
        })),
    [history],
  )
  const attendanceChart = report ? [{ name: 'Attendance', Present: report.total_present, Absent: report.total_absent }] : []
  const distribution = report
    ? ['high', 'moderate', 'low', 'insufficient_evidence'].map((category, index) => ({
        name: category.replaceAll('_', ' '),
        count: report.engagement_distribution[category] ?? 0,
        color: colors[index],
      }))
    : []

  async function correct(studentId: string, status: 'present' | 'absent') {
    if (!report || !sessionId) return
    setMutationError('')
    setNotice('')
    try {
      await api.put(`/faculty/lectures/${sessionId}/attendance/${studentId}`, { status })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.lectureReport(sessionId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.facultyReports }),
        queryClient.invalidateQueries({ queryKey: ['faculty', 'history'] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.facultyDashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.hodDashboard }),
      ])
      setNotice('Attendance correction saved.')
    } catch (reason) {
      setMutationError(errorMessage(reason))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Lecture Report"
        eyebrowIcon={FileText}
        title={report ? `${report.subject_name} · Div ${report.division_name}` : 'Lecture Report'}
        detail={
          report
            ? `${new Date(report.scheduled_at).toLocaleString()}${report.topic ? ` · Topic: ${report.topic}` : ''}`
            : 'Attendance and engagement summary.'
        }
        actions={
          <>
            <button type="button" className={`${secondaryButton} no-print`} onClick={() => window.print()}>
              <Printer className="size-4" />
              Print Report
            </button>
            <button type="button" className={`${secondaryButton} no-print`} onClick={() => navigate(`${base}/reports`)}>
              <ArrowLeft className="size-4" />
              All Reports
            </button>
          </>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}
      {notice && <Notice tone="success">{notice}</Notice>}

      {loading ? (
        <DashboardSkeleton cards={5} charts={3} />
      ) : !report ? (
        <EmptyState
          icon={FileText}
          title="Report unavailable"
          description="This lecture may be incomplete or outside your assigned timetable."
        />
      ) : (
        <>
          {report.classroom_engagement && (
            <Card className="border-2 border-[#800020]/20 bg-[#FDF2F4]/40">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#800020]">
                    Total Overall Classroom Activity &amp; Orientation Score
                  </p>
                  <p className="mt-1 text-3xl font-extrabold text-[#1E293B]">
                    {(report.classroom_engagement.combined_score ?? report.classroom_engagement.orientation_index) != null
                      ? `${report.classroom_engagement.combined_score ?? report.classroom_engagement.orientation_index} / 100`
                      : 'Insufficient evidence'}
                  </p>
                </div>
                <StatusBadge
                  tone={
                    (report.classroom_engagement.combined_score ?? report.classroom_engagement.orientation_index ?? -1) >= 75
                      ? 'green'
                      : (report.classroom_engagement.combined_score ?? report.classroom_engagement.orientation_index ?? -1) >= 45
                        ? 'amber'
                        : 'slate'
                  }
                >
                  {(report.classroom_engagement.combined_score ?? report.classroom_engagement.orientation_index) == null
                    ? 'Insufficient Evidence'
                    : (report.classroom_engagement.combined_score ?? report.classroom_engagement.orientation_index ?? 0) >= 75
                      ? 'High Activity'
                      : (report.classroom_engagement.combined_score ?? report.classroom_engagement.orientation_index ?? 0) >= 45
                        ? 'Moderate Activity'
                        : 'Low Activity'}
                </StatusBadge>
              </div>
              <p className="mt-3 text-sm leading-6 text-[#334155]">
                {(report.classroom_engagement.combined_score ?? report.classroom_engagement.orientation_index) == null
                  ? 'Insufficient visual evidence was recorded during this lecture to summarize classroom orientation and activity.'
                  : `Calculated from ${report.classroom_engagement.total_observations} classroom observations (${report.classroom_engagement.evidence_coverage_percentage}% valid crop coverage). ` +
                    `Body orientation (MobileNetV2): ${report.classroom_engagement.score_breakdown?.body_gesture_score ?? report.classroom_engagement.orientation_index ?? '—'}% oriented` +
                    ` (${report.classroom_engagement.diverted_percentage ?? 0}% diverted, ${report.classroom_engagement.obscured_percentage ?? 0}% obscured). ` +
                    (report.classroom_engagement.score_breakdown?.face_cue_score != null
                      ? `Facial head-orientation forward: ${report.classroom_engagement.score_breakdown.face_cue_score}%. `
                      : '') +
                    (report.classroom_engagement.score_breakdown?.posture_movement_score != null
                      ? `Pose/posture visibility: ${report.classroom_engagement.score_breakdown.posture_movement_score}%.`
                      : '')}
              </p>
            </Card>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <DashboardStatCard label="Total Enrolled" value={report.total_enrolled} icon={Users} tone="slate" />
            <DashboardStatCard label="Present" value={report.total_present} icon={CheckCircle2} tone="emerald" />
            <DashboardStatCard label="Absent" value={report.total_absent} icon={XCircle} tone="rose" />
            <DashboardStatCard label="Attendance" value={`${report.attendance_percentage}%`} icon={FileText} tone="maroon" />
            <DashboardStatCard
              label="Avg Engagement"
              value={
                report.average_classroom_engagement == null
                  ? 'Insufficient evidence'
                  : `${(report.average_classroom_engagement * 100).toFixed(1)}%`
              }
              icon={BarChart3}
              tone="gold"
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <ChartCard title="Attendance Overview" subtitle="Present vs. absent students">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={attendanceChart}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Present" fill="#800020" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Absent" fill="#CBD5E1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Engagement Distribution" subtitle="Student engagement breakdown">
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={distribution} dataKey="count" nameKey="name" outerRadius={80} label>
                      {distribution.map((item) => (
                        <Cell key={item.name} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Class Engagement Trend"
              subtitle="Comparison with previous lectures"
              empty={trend.length < 2}
              emptyMessage="Historical observations are not available for a comparison trend."
            >
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" name="Engagement %" stroke="#800020" strokeWidth={2.5} dot />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#1E293B]">
                  Classroom Orientation &amp; Activity Summary (Anonymous)
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Observable classroom-level MobileNetV2 indicators · Model:{' '}
                  <span className="font-mono">{report.classroom_engagement?.model_version ?? 'unavailable'}</span>
                </p>
              </div>
              <StatusBadge
                tone={
                  report.classroom_engagement?.status === 'available' ? 'green' : 'amber'
                }
              >
                {report.classroom_engagement?.status === 'available'
                  ? 'Observations Recorded'
                  : 'Insufficient Evidence'}
              </StatusBadge>
            </div>

            {!report.classroom_engagement || report.classroom_engagement.total_observations === 0 ? (
              <p className="text-sm text-[#64748B]">
                No anonymous classroom engagement observations were recorded for this lecture session.
              </p>
            ) : (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-3 text-xs">
                    <span className="text-[#64748B]">Classroom Orientation Index</span>
                    <p className="mt-1 text-lg font-bold text-[#800020]">
                      {report.classroom_engagement.orientation_index != null
                        ? `${report.classroom_engagement.orientation_index} / 100`
                        : 'Insufficient evidence'}
                    </p>
                    <span className="text-[#64748B]">
                      Coverage: {report.classroom_engagement.evidence_coverage_percentage}%
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-3 text-xs">
                    <span className="text-[#64748B]">Observations &amp; Crops</span>
                    <p className="mt-1 text-lg font-bold text-[#1E293B]">
                      {report.classroom_engagement.total_valid_crops} /{' '}
                      {report.classroom_engagement.total_rejected_crops}
                    </p>
                    <span className="text-[#64748B]">
                      {report.classroom_engagement.total_observations} obs · Avg {report.classroom_engagement.avg_people_detected} people
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-3 text-xs">
                    <span className="text-[#64748B]">Oriented (Valid)</span>
                    <p className="mt-1 text-lg font-bold text-emerald-700">
                      {report.classroom_engagement.orientation_index != null
                        ? `${report.classroom_engagement.orientation_index}%`
                        : '—'}
                    </p>
                    <span className="text-[#64748B]">
                      {report.classroom_engagement.counts.oriented} crops
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-3 text-xs">
                    <span className="text-[#64748B]">Diverted / Obscured</span>
                    <p className="mt-1 text-lg font-bold text-amber-700">
                      {report.classroom_engagement.diverted_percentage != null
                        ? `${report.classroom_engagement.diverted_percentage}% / ${report.classroom_engagement.obscured_percentage}%`
                        : '—'}
                    </p>
                    <span className="text-[#64748B]">
                      {report.classroom_engagement.counts.diverted} diverted ·{' '}
                      {report.classroom_engagement.counts.obscured} obscured
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-3 text-xs">
                    <span className="text-[#64748B]">Inference Speed</span>
                    <p className="mt-1 text-lg font-bold text-[#1E293B]">
                      {report.classroom_engagement.avg_latency_ms != null
                        ? `${report.classroom_engagement.avg_latency_ms} ms`
                        : '—'}
                    </p>
                    <span className="text-[#64748B]">
                      {report.classroom_engagement.avg_fps != null
                        ? `${report.classroom_engagement.avg_fps} avg fps`
                        : 'No timing'}
                    </span>
                  </div>
                </div>

                {report.classroom_engagement.scoring_formula && (
                  <p className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-3 py-2 text-xs text-[#475569]">
                    <strong>Formula:</strong> {report.classroom_engagement.scoring_formula}
                  </p>
                )}

                {(report.classroom_engagement.face_indicators || report.classroom_engagement.body_indicators) && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs text-[#334155]">
                      <h3 className="font-semibold text-[#1E293B]">Face-Related Observable Indicators</h3>
                      <p className="mt-1">
                        Avg faces detected: <strong>{report.classroom_engagement.face_indicators?.avg_faces_detected ?? '—'}</strong> ·
                        Avg confidence: <strong>{report.classroom_engagement.face_indicators?.avg_face_confidence ?? '—'}</strong>
                      </p>
                      <p className="mt-0.5 text-[#64748B]">
                        Head orientation (facing forward):{' '}
                        <strong>
                          {report.classroom_engagement.face_indicators?.head_orientation_forward_pct != null
                            ? `${report.classroom_engagement.face_indicators.head_orientation_forward_pct}%`
                            : 'Unavailable'}
                        </strong>
                        {' '}· Gaze direction: <strong>Not implemented</strong>
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs text-[#334155]">
                      <h3 className="font-semibold text-[#1E293B]">Body-Related Observable Indicators</h3>
                      <p className="mt-1">
                        Avg visible pose keypoints (of 17):{' '}
                        <strong>{report.classroom_engagement.body_indicators?.avg_visible_keypoints ?? '—'}</strong>
                      </p>
                      <p className="mt-0.5 text-[#64748B]">
                        Upright shoulders detected (total):{' '}
                        <strong>{report.classroom_engagement.body_indicators?.upright_shoulders_visible_total ?? 0}</strong>
                      </p>
                    </div>
                  </div>
                )}

                {report.classroom_engagement.time_windows && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-[#1E293B]">
                      15 / 30 / 45 / 60-Minute Interval Summaries
                    </h3>
                    <DataTable
                      minWidth="min-w-[780px]"
                      headers={
                        <tr>
                          <th className="px-4 py-2.5">Interval</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Observations</th>
                          <th className="px-4 py-2.5">Avg People</th>
                          <th className="px-4 py-2.5">Valid / Rejected</th>
                          <th className="px-4 py-2.5">Index</th>
                          <th className="px-4 py-2.5">Oriented</th>
                          <th className="px-4 py-2.5">Diverted</th>
                          <th className="px-4 py-2.5">Obscured</th>
                          <th className="px-4 py-2.5">Insufficient</th>
                        </tr>
                      }
                    >
                      {report.classroom_engagement.time_windows.map((win) => (
                        <tr key={win.interval_minutes} className="hover:bg-[#FAF9F6]">
                          <td className="px-4 py-2.5 text-xs font-semibold text-[#1E293B]">
                            {win.label}
                          </td>
                          <td className="px-4 py-2.5 text-xs">
                            <StatusBadge
                              tone={
                                !win.completed
                                  ? 'slate'
                                  : win.status === 'available'
                                    ? 'green'
                                    : 'amber'
                              }
                            >
                              {win.status.replaceAll('_', ' ')}
                            </StatusBadge>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#475569]">
                            {win.completed ? win.total_observations : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#475569]">
                            {win.avg_people_detected ?? '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#475569]">
                            {win.completed && win.valid_crop_count != null
                              ? `${win.valid_crop_count} / ${win.rejected_crop_count ?? 0}`
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-semibold text-[#800020]">
                            {win.orientation_index != null ? `${win.orientation_index}` : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#475569]">
                            {win.oriented_proportion != null
                              ? `${(win.oriented_proportion * 100).toFixed(1)}%`
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#475569]">
                            {win.diverted_proportion != null
                              ? `${(win.diverted_proportion * 100).toFixed(1)}%`
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#475569]">
                            {win.obscured_proportion != null
                              ? `${(win.obscured_proportion * 100).toFixed(1)}%`
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-[#475569]">
                            {win.insufficient_evidence_proportion != null
                              ? `${(win.insufficient_evidence_proportion * 100).toFixed(1)}%`
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </DataTable>
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card>
            <div className="mb-4">
              <h2 className="text-base font-bold text-[#1E293B]">Present Students</h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Select a student to inspect their observation timeline, or correct attendance if needed.
              </p>
            </div>
            <DataTable
              minWidth="min-w-[820px]"
              headers={
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Roll / Enrollment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Engagement</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right no-print">Correction</th>
                </tr>
              }
            >
              {report.students.map((student) => (
                <tr key={student.student_id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      className="flex items-center gap-2.5 text-left font-semibold text-[#1E293B] hover:text-[#800020] cursor-pointer"
                      onMouseEnter={() => preloadRoute(`${base}/reports/${sessionId}/students/${student.student_id}`)}
                      onClick={() => navigate(`${base}/reports/${sessionId}/students/${student.student_id}`)}
                    >
                      {student.profile_photo_url ? (
                        <img loading="lazy" decoding="async" src={student.profile_photo_url} alt="" className="size-8 rounded-full object-cover" />
                      ) : (
                        <span className="grid size-8 place-items-center rounded-full bg-[#FDF2F4] text-xs font-bold text-[#800020] border border-[#F8C8D1]">
                          {student.student_name.slice(0, 1)}
                        </span>
                      )}
                      <span>{student.student_name}</span>
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569]">
                    Roll {student.roll_number} · <span className="font-mono">{student.enrollment_number}</span>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={statusToneFor(student.status)}>
                      {student.status.replaceAll('_', ' ')}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-xs font-bold text-[#1E293B]">
                    {student.engagement_score == null ? '—' : `${(student.engagement_score * 100).toFixed(1)}%`}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={statusToneFor(student.engagement_category)}>
                      {student.engagement_category.replaceAll('_', ' ')}
                    </StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-right no-print">
                    <button
                      type="button"
                      className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                      onClick={() => void correct(student.student_id, 'absent')}
                    >
                      Mark Absent
                    </button>
                  </td>
                </tr>
              ))}
            </DataTable>
          </Card>

          <Card>
            <h2 className="mb-3 text-base font-bold text-[#1E293B]">Absent Students</h2>
            {report.absent_students.length === 0 ? (
              <p className="text-sm text-[#64748B]">No absent students in this report.</p>
            ) : (
              <DataTable
                minWidth="min-w-[600px]"
                headers={
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Roll</th>
                    <th className="px-4 py-3">Enrollment</th>
                    <th className="px-4 py-3 text-right no-print">Correction</th>
                  </tr>
                }
              >
                {report.absent_students.map((student) => (
                  <tr key={student.student_id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-semibold text-[#1E293B]">{student.student_name}</td>
                    <td className="px-4 py-3 text-xs text-[#475569]">{student.roll_number}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#64748B]">{student.enrollment_number}</td>
                    <td className="px-4 py-3 text-right no-print">
                      <button
                        type="button"
                        className="text-xs font-semibold text-[#800020] hover:underline cursor-pointer"
                        onClick={() => void correct(student.student_id, 'present')}
                      >
                        Mark Present
                      </button>
                    </td>
                  </tr>
                ))}
              </DataTable>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
