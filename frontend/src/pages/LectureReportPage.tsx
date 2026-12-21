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
