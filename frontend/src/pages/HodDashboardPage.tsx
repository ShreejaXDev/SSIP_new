import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Clock,
  GraduationCap,
  Layers,
  Sparkles,
  Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Notice, primaryButton, secondaryButton } from '../components/FormBits'
import {
  ActivityList,
  ChartCard,
  DashboardStatCard,
  DataTable,
  LoadingState,
  PageHeader,
  StatusBadge,
  statusToneFor,
} from '../components/ui'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

type HodSummary = {
  department: string
  department_code?: string
  faculty: number
  divisions: number
  students: number
  weekly_lectures: number
  today_lectures?: number
  lecture_sessions: number
  average_attendance?: number | null
  average_engagement?: number | null
  division_stats?: {
    id: string
    name: string
    students: number
    weekly_lectures: number
    average_attendance: number | null
  }[]
  faculty_workload?: {
    id: string
    full_name: string
    employee_id: string
    weekly_lectures: number
    subjects_count: number
    sessions_conducted: number
  }[]
  recent_sessions?: {
    id: string
    subject: string
    division: string
    faculty_name: string
    status: string
    scheduled_at: string
  }[]
}

export default function HodDashboardPage() {
  const [summary, setSummary] = useState<HodSummary | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get<HodSummary>('/hod/dashboard')
      .then(({ data }) => setSummary(data))
      .catch((reason) => setError(errorMessage(reason)))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <>
        <PageHeader
          eyebrow="Head of Department"
          eyebrowIcon={Sparkles}
          title="HOD Dashboard"
          detail="Department-scoped oversight of faculty workload, divisions, students, and lecture sessions."
        />
        <LoadingState message="Loading department analytics…" rows={4} />
      </>
    )
  }

  const divStats = summary?.division_stats ?? []
  const workload = summary?.faculty_workload ?? []
  const recentSessions = summary?.recent_sessions ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={summary?.department_code ? `Department · ${summary.department_code}` : 'Head of Department'}
        eyebrowIcon={Sparkles}
        title={summary ? `${summary.department} · HOD Dashboard` : 'HOD Dashboard'}
        detail="Department-wide overview of faculty workload, division attendance, student enrollment, and timetable operations."
        actions={
          <>
            <Link to="/hod/department-timetable" className={primaryButton}>
              <CalendarDays className="size-4" />
              Manage Timetable
            </Link>
            <Link to="/hod/faculty" className={secondaryButton}>
              <GraduationCap className="size-4" />
              Faculty Directory
            </Link>
            <Link to="/hod/students" className={secondaryButton}>
              <Users className="size-4" />
              Students
            </Link>
          </>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}

      {summary && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DashboardStatCard
              label="Department Faculty"
              value={summary.faculty}
              subtext="Active instructors in department"
              icon={GraduationCap}
              tone="maroon"
            />
            <DashboardStatCard
              label="Department Students"
              value={summary.students}
              subtext={`Across ${summary.divisions} divisions`}
              icon={Users}
              tone="crimson"
            />
            <DashboardStatCard
              label="Today's Lectures"
              value={summary.today_lectures ?? 0}
              subtext={`${summary.weekly_lectures} total weekly slots`}
              icon={Clock}
              tone="gold"
            />
            <DashboardStatCard
              label="Divisions"
              value={summary.divisions}
              subtext="Active department cohorts"
              icon={Layers}
              tone="slate"
            />
            <DashboardStatCard
              label="Department Attendance"
              value={summary.average_attendance == null ? '—' : `${summary.average_attendance}%`}
              subtext={`${summary.lecture_sessions} lecture sessions logged`}
              icon={BookOpen}
              tone="emerald"
            />
            <DashboardStatCard
              label="Department Engagement"
              value={
                summary.average_engagement == null
                  ? 'No evidence'
                  : `${(summary.average_engagement * 100).toFixed(1)}%`
              }
              subtext="Average across measured sessions"
              icon={BarChart3}
              tone="amber"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <ChartCard
              title="Division-wise Students & Weekly Lectures"
              subtitle="Student count and scheduled lectures per division"
              empty={divStats.length === 0}
              emptyMessage="No divisions configured in this department yet."
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={divStats} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="students" name="Students" fill="#800020" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="weekly_lectures" name="Weekly Lectures" fill="#B45309" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Faculty Workload Distribution"
              subtitle="Weekly timetable slots and sessions conducted per faculty"
              empty={workload.length === 0}
              emptyMessage="No active faculty members in this department yet."
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={workload} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="full_name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="weekly_lectures" name="Weekly Slots" fill="#800020" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="sessions_conducted" name="Sessions Conducted" fill="#15803D" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#1E293B]">Faculty Summary</h2>
                  <p className="mt-0.5 text-xs text-[#64748B]">Department instructors and assigned workload</p>
                </div>
                <Link to="/hod/faculty" className="text-xs font-bold text-[#800020] hover:underline">
                  View Directory →
                </Link>
              </div>
              {workload.length === 0 ? (
                <p className="text-sm text-[#64748B]">No active faculty in this department.</p>
              ) : (
                <DataTable
                  minWidth="min-w-[480px]"
                  headers={
                    <tr>
                      <th className="px-3 py-2.5">Faculty</th>
                      <th className="px-3 py-2.5">Subjects</th>
                      <th className="px-3 py-2.5">Weekly Slots</th>
                      <th className="px-3 py-2.5">Sessions</th>
                    </tr>
                  }
                >
                  {workload.map((f) => (
                    <tr key={f.id} className="hover:bg-[#FAF9F6]">
                      <td className="px-3 py-3">
                        <p className="font-semibold text-[#1E293B]">{f.full_name}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">{f.employee_id}</p>
                      </td>
                      <td className="px-3 py-3 text-[#475569]">{f.subjects_count}</td>
                      <td className="px-3 py-3 font-semibold text-[#1E293B]">{f.weekly_lectures}</td>
                      <td className="px-3 py-3 text-[#475569]">{f.sessions_conducted}</td>
                    </tr>
                  ))}
                </DataTable>
              )}
            </section>

            <ActivityList
              title="Recent Department Sessions"
              subtitle="Latest lecture sessions in your department"
              icon={Clock}
              emptyText="No lecture sessions conducted in this department yet."
              items={recentSessions.map((s) => ({
                id: s.id,
                title: `${s.subject} · Div ${s.division}`,
                subtitle: s.faculty_name || 'Assigned Faculty',
                timestamp: new Date(s.scheduled_at).toLocaleDateString(),
                badge: <StatusBadge tone={statusToneFor(s.status)}>{s.status.replaceAll('_', ' ')}</StatusBadge>,
              }))}
            />
          </div>
        </>
      )}
    </div>
  )
}
