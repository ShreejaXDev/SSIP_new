import {
  Activity,
  BookOpen,
  Building2,
  CalendarDays,
  GraduationCap,
  Layers,
  PlusCircle,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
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

type DepartmentStat = {
  id: string
  code: string
  name: string
  students: number
  faculty: number
  hods: number
  divisions: number
  subjects: number
}

type RegistrationItem = {
  id: string
  name: string
  category: string
  detail: string
  created_at: string
}

type ActivityItem = {
  id: string
  action: string
  resource_type: string
  actor_name: string
  created_at: string
}

type AdminDashboardData = {
  total_faculty: number
  total_hods: number
  total_students: number
  total_departments: number
  total_divisions: number
  registered_classes: number
  academic_summary?: {
    academic_years: number
    semesters: number
    subjects: number
    assignments: number
    completed_lectures: number
  }
  department_stats?: DepartmentStat[]
  recent_registrations?: RegistrationItem[]
  recent_activity?: ActivityItem[]
}

const PIE_COLORS = ['#800020', '#B45309', '#15803D', '#334155', '#8B1E2D', '#0F766E']

export default function DashboardPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get<AdminDashboardData>('/admin/dashboard')
      .then((res) => setData(res.data))
      .catch((reason) => setError(errorMessage(reason)))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <>
        <PageHeader
          eyebrow="Institutional Admin Dashboard"
          eyebrowIcon={Sparkles}
          title="Administrator Console"
          detail="Live institutional metrics across departments, staff, students, and academic structure."
        />
        <LoadingState message="Loading institutional overview…" rows={4} />
      </>
    )
  }

  const deptStats = data?.department_stats ?? []
  const academic = data?.academic_summary
  const recentRegs = data?.recent_registrations ?? []
  const recentActivity = data?.recent_activity ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Institutional Admin Dashboard"
        eyebrowIcon={Sparkles}
        title="Administrator Console"
        detail="Monitor registered students, faculty, HODs, departments, and administrative activity in real time."
        actions={
          <>
            <Link to="/admin/students" className={primaryButton}>
              <PlusCircle className="size-4" />
              Register Student
            </Link>
            <Link to="/admin/faculty" className={secondaryButton}>
              <UserPlus className="size-4" />
              Add Faculty
            </Link>
          </>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DashboardStatCard
              label="Total Students"
              value={data.total_students.toLocaleString()}
              subtext="Active enrolled learners"
              icon={Users}
              tone="maroon"
              badge="Active"
            />
            <DashboardStatCard
              label="Total Faculty"
              value={data.total_faculty.toLocaleString()}
              subtext="Active teaching instructors"
              icon={GraduationCap}
              tone="gold"
              badge="Teaching"
            />
            <DashboardStatCard
              label="Total HODs"
              value={data.total_hods.toLocaleString()}
              subtext="Department heads assigned"
              icon={UserCheck}
              tone="crimson"
            />
            <DashboardStatCard
              label="Departments"
              value={data.total_departments.toLocaleString()}
              subtext="Active academic units"
              icon={Building2}
              tone="emerald"
            />
            <DashboardStatCard
              label="Divisions"
              value={data.total_divisions.toLocaleString()}
              subtext="Configured class cohorts"
              icon={Layers}
              tone="slate"
            />
            <DashboardStatCard
              label="Scheduled Classes"
              value={data.registered_classes.toLocaleString()}
              subtext="Active weekly timetable slots"
              icon={CalendarDays}
              tone="amber"
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <ChartCard
              title="Student & Faculty Distribution by Department"
              subtitle="Comparison of active students and faculty across departments"
              empty={deptStats.length === 0}
              emptyMessage="Create departments and register students or faculty to view distributions."
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptStats} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="students" name="Students" fill="#800020" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="faculty" name="Faculty" fill="#B45309" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Divisions & Subjects by Department"
              subtitle="Share of academic divisions across registered departments"
              empty={deptStats.every((d) => d.divisions === 0 && d.subjects === 0)}
              emptyMessage="No divisions or subjects configured yet."
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={deptStats}
                      dataKey="divisions"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={92}
                      paddingAngle={3}
                      label={({ code, value }) => `${code}: ${value}`}
                    >
                      {deptStats.map((dept, index) => (
                        <Cell key={dept.id} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#1E293B]">Department-wise Breakdown</h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Live counts per department from PostgreSQL
                </p>
              </div>
              <Link to="/admin/academic-structure" className="text-xs font-bold text-[#800020] hover:underline">
                Manage Academic Structure →
              </Link>
            </div>
            {deptStats.length === 0 ? (
              <p className="text-sm text-[#64748B]">No active departments found.</p>
            ) : (
              <DataTable
                minWidth="min-w-[640px]"
                headers={
                  <tr>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">HODs</th>
                    <th className="px-4 py-3">Faculty</th>
                    <th className="px-4 py-3">Divisions</th>
                    <th className="px-4 py-3">Subjects</th>
                    <th className="px-4 py-3">Students</th>
                  </tr>
                }
              >
                {deptStats.map((dept) => (
                  <tr key={dept.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-semibold text-[#1E293B]">
                      <span className="mr-2 rounded bg-[#FDF2F4] px-2 py-0.5 text-xs font-bold text-[#800020]">
                        {dept.code}
                      </span>
                      {dept.name}
                    </td>
                    <td className="px-4 py-3 text-[#475569]">{dept.hods}</td>
                    <td className="px-4 py-3 text-[#475569]">{dept.faculty}</td>
                    <td className="px-4 py-3 text-[#475569]">{dept.divisions}</td>
                    <td className="px-4 py-3 text-[#475569]">{dept.subjects}</td>
                    <td className="px-4 py-3 font-bold text-[#1E293B]">{dept.students}</td>
                  </tr>
                ))}
              </DataTable>
            )}
          </section>

          {academic && (
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#1E293B]">Academic Structure Summary</h2>
                  <p className="mt-0.5 text-xs text-[#64748B]">Configured curriculum and teaching records</p>
                </div>
                <BookOpen className="size-4 text-[#800020]" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {[
                  ['Academic Years', academic.academic_years],
                  ['Semesters', academic.semesters],
                  ['Subjects', academic.subjects],
                  ['Faculty Assignments', academic.assignments],
                  ['Completed Lectures', academic.completed_lectures],
                ].map(([label, val]) => (
                  <div key={String(label)} className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{label}</p>
                    <p className="mt-1 text-2xl font-extrabold text-[#1E293B]">{val}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <ActivityList
              title="Recent Account Registrations"
              subtitle="Latest staff and user accounts added"
              icon={UserPlus}
              emptyText="No user accounts registered yet."
              items={recentRegs.map((item) => ({
                id: item.id,
                title: item.name,
                subtitle: item.detail,
                timestamp: new Date(item.created_at).toLocaleDateString(),
                badge: <StatusBadge tone={statusToneFor(item.category)}>{item.category}</StatusBadge>,
              }))}
            />
            <ActivityList
              title="Recent Administrative Activity"
              subtitle="Latest audited actions across the platform"
              icon={Activity}
              emptyText="No administrative audit events recorded yet."
              items={recentActivity.map((item) => ({
                id: item.id,
                title: item.action.replaceAll('.', ' · '),
                subtitle: `By ${item.actor_name} (${item.resource_type})`,
                timestamp: new Date(item.created_at).toLocaleString(),
              }))}
            />
          </div>
        </>
      )}
    </div>
  )
}
