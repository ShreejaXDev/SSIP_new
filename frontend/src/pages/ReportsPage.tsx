import { useQuery } from '@tanstack/react-query'
import { BarChart3, CheckCircle2, FileText, Users, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
import { Card, Notice, SelectField } from '../components/FormBits'
import {
  ChartCard,
  DashboardSkeleton,
  DashboardStatCard,
  DataTable,
  EmptyState,
  FilterPanel,
  PageHeader,
  Pagination,
  SearchBar,
  StatusBadge,
  statusToneFor,
} from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { preloadRoute } from '../routePages'
import { errorMessage } from '../services/errors'
import { SUMMARY_STALE_MS, fetchGet, queryKeys } from '../services/queries'

type ReportStudent = {
  student_id: string
  student_name: string
  enrollment_number: string
  roll_number: string
  profile_photo_url: string | null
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
  scheduled_at: string
  topic: string | null
  total_enrolled: number
  total_present: number
  total_absent: number
  attendance_percentage: number
  average_classroom_engagement: number | null
  engagement_distribution: Record<string, number>
  students: ReportStudent[]
}

const chartColors = ['#15803D', '#B45309', '#991B1B', '#94A3B8']
const REPORTS_PAGE_SIZE = 10
const STUDENTS_PAGE_SIZE = 15

export default function ReportsPage() {
  const [subjectFilter, setSubjectFilter] = useState('')
  const [divisionFilter, setDivisionFilter] = useState('')
  const [studentSearch, setStudentSearch] = useState('')
  const [reportsPage, setReportsPage] = useState(1)
  const [studentsPage, setStudentsPage] = useState(1)
  const navigate = useNavigate()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'

  const reportsQ = useQuery({
    queryKey: queryKeys.facultyReports,
    queryFn: () => fetchGet<LectureReport[]>('/faculty/reports'),
    staleTime: SUMMARY_STALE_MS,
  })
  const reports = reportsQ.data ?? []
  const loading = reportsQ.isPending && !reportsQ.data
  const error = reportsQ.error ? errorMessage(reportsQ.error) : ''

  const subjects = useMemo(
    () => [...new Map(reports.map((r) => [r.subject_id, r.subject_name])).entries()],
    [reports],
  )
  const divisions = useMemo(
    () => [...new Map(reports.map((r) => [r.division_id, r.division_name])).entries()],
    [reports],
  )

  const filteredReports = useMemo(
    () =>
      reports.filter(
        (r) =>
          (!subjectFilter || r.subject_id === subjectFilter) &&
          (!divisionFilter || r.division_id === divisionFilter),
      ),
    [reports, subjectFilter, divisionFilter],
  )

  const aggregate = useMemo(() => {
    const totalPresent = filteredReports.reduce((sum, report) => sum + report.total_present, 0)
    const totalAbsent = filteredReports.reduce((sum, report) => sum + report.total_absent, 0)
    const attendance = filteredReports
      .filter((report) => report.total_enrolled > 0)
      .map((report) => report.attendance_percentage)
    const validEngagement = filteredReports.flatMap((report) =>
      report.average_classroom_engagement == null ? [] : [report.average_classroom_engagement],
    )
    const distribution = ['high', 'moderate', 'low', 'insufficient_evidence'].map((category, index) => ({
      name: category.replaceAll('_', ' '),
      count: filteredReports.reduce((sum, report) => sum + (report.engagement_distribution[category] ?? 0), 0),
      color: chartColors[index],
    }))
    const trend = [...filteredReports]
      .reverse()
      .filter((report) => report.average_classroom_engagement != null)
      .map((report) => ({
        date: new Date(report.scheduled_at).toLocaleDateString(),
        score: Number((report.average_classroom_engagement! * 100).toFixed(1)),
      }))
    return {
      totalPresent,
      totalAbsent,
      attendance: attendance.length ? Math.round(attendance.reduce((a, b) => a + b, 0) / attendance.length) : null,
      engagement: validEngagement.length ? validEngagement.reduce((a, b) => a + b, 0) / validEngagement.length : null,
      distribution,
      attendanceBars: [{ name: 'Attendance Totals', Present: totalPresent, Absent: totalAbsent }],
      trend,
    }
  }, [filteredReports])

  const studentRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase()
    return filteredReports.flatMap((report) =>
      report.students
        .filter(
          (s) =>
            !q ||
            s.student_name.toLowerCase().includes(q) ||
            s.roll_number.toLowerCase().includes(q) ||
            s.enrollment_number.toLowerCase().includes(q),
        )
        .map((student) => ({ report, student })),
    )
  }, [filteredReports, studentSearch])

  const reportsTotalPages = Math.max(1, Math.ceil(filteredReports.length / REPORTS_PAGE_SIZE))
  const currentReportsPage = Math.min(reportsPage, reportsTotalPages)
  const paginatedReports = filteredReports.slice(
    (currentReportsPage - 1) * REPORTS_PAGE_SIZE,
    currentReportsPage * REPORTS_PAGE_SIZE,
  )

  const studentsTotalPages = Math.max(1, Math.ceil(studentRows.length / STUDENTS_PAGE_SIZE))
  const currentStudentsPage = Math.min(studentsPage, studentsTotalPages)
  const paginatedStudentRows = studentRows.slice(
    (currentStudentsPage - 1) * STUDENTS_PAGE_SIZE,
    currentStudentsPage * STUDENTS_PAGE_SIZE,
  )

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Analytics & Reports"
        eyebrowIcon={BarChart3}
        title="Reports & Analytics"
        detail="Attendance summaries, engagement distributions, and student-level lecture reports computed from saved records."
      />

      {error && <Notice tone="error">{error}</Notice>}

      {loading ? (
        <DashboardSkeleton cards={5} charts={3} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No completed lecture reports yet"
          description="Reports are generated automatically when you complete a live classroom lecture."
        />
      ) : (
        <>
          <FilterPanel>
            <SelectField
              label="Subject"
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value)
                setReportsPage(1)
                setStudentsPage(1)
              }}
              className="w-full sm:w-56"
            >
              <option value="">All subjects</option>
              {subjects.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Division"
              value={divisionFilter}
              onChange={(e) => {
                setDivisionFilter(e.target.value)
                setReportsPage(1)
                setStudentsPage(1)
              }}
              className="w-full sm:w-44"
            >
              <option value="">All divisions</option>
              {divisions.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
          </FilterPanel>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <DashboardStatCard label="Lecture Reports" value={filteredReports.length} icon={FileText} tone="maroon" />
            <DashboardStatCard
              label="Present Records"
              value={aggregate.totalPresent}
              icon={CheckCircle2}
              tone="emerald"
            />
            <DashboardStatCard label="Absent Records" value={aggregate.totalAbsent} icon={XCircle} tone="rose" />
            <DashboardStatCard
              label="Avg Attendance"
              value={aggregate.attendance == null ? '—' : `${aggregate.attendance}%`}
              icon={Users}
              tone="gold"
            />
            <DashboardStatCard
              label="Avg Engagement"
              value={aggregate.engagement == null ? 'No evidence' : `${(aggregate.engagement * 100).toFixed(1)}%`}
              icon={BarChart3}
              tone="amber"
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <ChartCard title="Attendance Overview" subtitle="Total present vs. absent across selected reports">
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={aggregate.attendanceBars}>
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

            <ChartCard
              title="Engagement Distribution"
              subtitle="Student engagement categories"
              empty={aggregate.distribution.every((item) => item.count === 0)}
              emptyMessage="No students in these reports had engagement evidence."
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={aggregate.distribution} dataKey="count" nameKey="name" outerRadius={80} label>
                      {aggregate.distribution.map((item) => (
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
              subtitle="Average engagement (%) over lectures"
              empty={aggregate.trend.length < 2}
              emptyMessage="At least two lectures with measured observations are needed for a trend."
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={aggregate.trend}>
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
              <h2 className="text-base font-bold text-[#1E293B]">Completed Lecture Reports</h2>
              <p className="mt-0.5 text-xs text-[#64748B]">Open any lecture to inspect attendance and student details</p>
            </div>
            <DataTable
              minWidth="min-w-[700px]"
              headers={
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Division</th>
                  <th className="px-4 py-3">Attendance</th>
                  <th className="px-4 py-3">Engagement</th>
                  <th className="px-4 py-3 text-right">Report</th>
                </tr>
              }
            >
              {paginatedReports.map((report) => (
                <tr key={report.lecture_session_id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3 text-xs font-medium text-[#475569]">
                    {new Date(report.scheduled_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#1E293B]">{report.subject_name}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#334155]">Div {report.division_name}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="font-bold text-[#1E293B]">
                      {report.total_present}/{report.total_enrolled}
                    </span>{' '}
                    · {report.attendance_percentage}%
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569]">
                    {report.average_classroom_engagement == null
                      ? 'Insufficient evidence'
                      : `${(report.average_classroom_engagement * 100).toFixed(1)}%`}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      className="text-xs font-bold text-[#800020] hover:underline cursor-pointer"
                      onMouseEnter={() => preloadRoute(`${base}/reports/${report.lecture_session_id}`)}
                      onClick={() => navigate(`${base}/reports/${report.lecture_session_id}`)}
                    >
                      Open Report →
                    </button>
                  </td>
                </tr>
              ))}
            </DataTable>
            <Pagination
              page={currentReportsPage}
              totalPages={reportsTotalPages}
              totalItems={filteredReports.length}
              onPageChange={setReportsPage}
            />
          </Card>

          <Card>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#1E293B]">Student-wise Lecture Results</h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Click any student row to inspect their observation timeline and historical comparison
                </p>
              </div>
              <SearchBar
                value={studentSearch}
                onChange={(val) => {
                  setStudentSearch(val)
                  setStudentsPage(1)
                }}
                placeholder="Search student, roll, enrollment…"
                className="w-full sm:w-72"
              />
            </div>

            <DataTable
              minWidth="min-w-[880px]"
              headers={
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Roll / Enrollment</th>
                  <th className="px-4 py-3">Lecture Date</th>
                  <th className="px-4 py-3">Attendance</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Category</th>
                </tr>
              }
            >
              {paginatedStudentRows.map(({ report, student }) => (
                <tr
                  key={`${report.lecture_session_id}-${student.student_id}`}
                  className="cursor-pointer hover:bg-[#FAF9F6]"
                  onMouseEnter={() =>
                    preloadRoute(`${base}/reports/${report.lecture_session_id}/students/${student.student_id}`)
                  }
                  onClick={() => navigate(`${base}/reports/${report.lecture_session_id}/students/${student.student_id}`)}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      {student.profile_photo_url ? (
                        <img loading="lazy" decoding="async" src={student.profile_photo_url} alt="" className="size-8 rounded-full object-cover" />
                      ) : (
                        <span className="grid size-8 place-items-center rounded-full bg-[#FDF2F4] text-xs font-bold text-[#800020] border border-[#F8C8D1]">
                          {student.student_name.slice(0, 1)}
                        </span>
                      )}
                      <span className="font-semibold text-[#1E293B]">{student.student_name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569]">
                    Roll {student.roll_number} · <span className="font-mono">{student.enrollment_number}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {new Date(report.scheduled_at).toLocaleDateString()}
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
                </tr>
              ))}
            </DataTable>
            <Pagination
              page={currentStudentsPage}
              totalPages={studentsTotalPages}
              totalItems={studentRows.length}
              onPageChange={setStudentsPage}
            />
          </Card>
        </>
      )}
    </div>
  )
}
