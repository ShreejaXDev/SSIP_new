import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  History,
  Layers,
  PlayCircle,
  Sparkles,
  Users,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Suspense, lazy, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Notice, secondaryButton } from '../components/FormBits'
import {
  DashboardSkeleton,
  DashboardStatCard,
  EmptyState,
  PageHeader,
  StatusBadge,
  TimetableSkeleton,
  statusToneFor,
} from '../components/ui'
import WeeklyTimetableGrid from '../components/WeeklyTimetableGrid'
import { useAuth } from '../contexts/AuthContext'
import { errorMessage } from '../services/errors'
import { REFERENCE_STALE_MS, DIRECTORY_STALE_MS, SUMMARY_STALE_MS, fetchGet, queryKeys } from '../services/queries'

const FacultyOverviewCharts = lazy(() => import('../components/charts/FacultyOverviewCharts'))

export type TimetableItem = {
  id: string
  faculty_id?: string | null
  faculty_name?: string | null
  subject_id: string
  subject_name: string
  division_id: string
  division_name: string
  day_of_week: number
  starts_at: string
  ends_at: string
  academic_year: string
  room: string | null
  lecture_type?: string | null
  batch?: string | null
  faculty_abbreviation?: string | null
  subject_code?: string | null
}

export type SessionPolicy = {
  mode: string
  testing_mode: boolean
  allow_anytime_start: boolean
}

export function useSessionPolicy() {
  const { data } = useQuery({
    queryKey: queryKeys.sessionPolicy,
    queryFn: () => fetchGet<SessionPolicy>('/faculty/session-policy'),
    staleTime: REFERENCE_STALE_MS,
  })
  return data ?? { mode: 'testing', testing_mode: true, allow_anytime_start: true }
}

type FacultyDashboardData = {
  today_lectures: number
  weekly_lectures: number
  total_lectures_conducted: number
  assigned_divisions: number
  total_assigned_students: number
  average_attendance: number | null
  average_engagement: number | null
  attendance_trend: {
    date: string
    subject: string
    division: string
    attendance_percentage: number
    engagement_score: number | null
  }[]
  division_distribution: {
    division_id: string
    division_name: string
    weekly_lectures: number
    students: number
  }[]
  recent_sessions: {
    id: string
    subject: string
    division: string
    topic: string | null
    status: string
    scheduled_at: string
    attendance_percentage: number | null
    average_engagement: number | null
  }[]
}

const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function useTimetable() {
  const { data, isPending, error } = useQuery({
    queryKey: queryKeys.facultyTimetable,
    queryFn: () => fetchGet<TimetableItem[]>('/faculty/timetable'),
    staleTime: DIRECTORY_STALE_MS,
  })
  return {
    items: data ?? [],
    loading: isPending && !data,
    error: error ? errorMessage(error) : '',
  }
}

function dayStatus(item: TimetableItem): 'active' | 'upcoming' | 'completed' {
  const today = (new Date().getDay() + 6) % 7
  if (item.day_of_week < today) return 'completed'
  if (item.day_of_week > today) return 'upcoming'
  const now = new Date()
  const [hour, minute] = item.starts_at.slice(0, 5).split(':').map(Number)
  const [endHour, endMinute] = item.ends_at.slice(0, 5).split(':').map(Number)
  const startMinutes = hour * 60 + minute
  const endMinutes = endHour * 60 + endMinute
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  return currentMinutes < startMinutes ? 'upcoming' : currentMinutes <= endMinutes ? 'active' : 'completed'
}

const stateStyles = {
  upcoming: 'border-[#E2E8F0] bg-white hover:border-[#F8C8D1] hover:shadow-xs',
  active: 'border-emerald-300 bg-emerald-50/70 ring-1 ring-emerald-200 hover:bg-emerald-50',
  completed: 'border-[#E2E8F0] bg-[#FAF9F6] text-[#64748B] hover:border-slate-300',
}

export default function FacultyDashboardPage({ showGreeting = true }: { showGreeting?: boolean }) {
  const { items, loading, error } = useTimetable()
  const policy = useSessionPolicy()
  const { user } = useAuth()
  const navigate = useNavigate()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'

  const {
    data: stats,
    isPending: statsPending,
    error: statsQueryError,
  } = useQuery({
    queryKey: queryKeys.facultyDashboard,
    queryFn: () => fetchGet<FacultyDashboardData>('/faculty/dashboard'),
    enabled: showGreeting,
    staleTime: SUMMARY_STALE_MS,
  })
  const statsError = statsQueryError ? errorMessage(statsQueryError) : ''

  const todayIndex = (new Date().getDay() + 6) % 7
  const grouped = useMemo(() => dayNames.map((_, day) => items.filter((item) => item.day_of_week === day)), [items])
  const todaysLectures = grouped[todayIndex] ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={showGreeting ? 'Faculty Workspace' : 'Weekly Schedule'}
        eyebrowIcon={showGreeting ? Sparkles : CalendarDays}
        title={showGreeting ? `Good day, ${user?.full_name?.split(' ')[0] ?? 'Faculty'}` : 'Weekly Timetable'}
        detail={
          showGreeting
            ? 'Your teaching overview, scheduled lectures, attendance trends, and weekly timetable.'
            : 'Click any assigned lecture slot to view details and start Live Class Analysis.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {policy.testing_mode && (
              <StatusBadge tone="amber" dot>
                Testing Mode · Start Anytime
              </StatusBadge>
            )}
            {showGreeting && (
              <>
                <Link to={`${base}/reports`} className={secondaryButton}>
                  <BarChart3 className="size-4" />
                  Reports
                </Link>
                <Link to={`${base}/history`} className={secondaryButton}>
                  <History className="size-4" />
                  History
                </Link>
              </>
            )}
          </div>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}
      {statsError && <Notice tone="error">{statsError}</Notice>}

      {showGreeting && statsPending && !stats && <DashboardSkeleton cards={6} charts={2} />}

      {showGreeting && stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <DashboardStatCard
              label="Today's Lectures"
              value={stats.today_lectures}
              subtext={`${stats.weekly_lectures} total weekly slots`}
              icon={Clock}
              tone="maroon"
              badge={dayNames[todayIndex]}
            />
            <DashboardStatCard
              label="Lectures Conducted"
              value={stats.total_lectures_conducted}
              subtext="Completed & reported sessions"
              icon={CheckCircle2}
              tone="emerald"
            />
            <DashboardStatCard
              label="Assigned Divisions"
              value={stats.assigned_divisions}
              subtext="Active class cohorts"
              icon={Layers}
              tone="slate"
            />
            <DashboardStatCard
              label="Assigned Students"
              value={stats.total_assigned_students}
              subtext="Across assigned divisions"
              icon={Users}
              tone="crimson"
            />
            <DashboardStatCard
              label="Average Attendance"
              value={stats.average_attendance == null ? '—' : `${stats.average_attendance}%`}
              subtext="From saved lecture reports"
              icon={GraduationCap}
              tone="gold"
            />
            <DashboardStatCard
              label="Average Engagement"
              value={stats.average_engagement == null ? 'No evidence' : `${(stats.average_engagement * 100).toFixed(1)}%`}
              subtext="Measured classroom observations"
              icon={BarChart3}
              tone="amber"
            />
          </div>

          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#1E293B]">Today’s Schedule ({dayNames[todayIndex]})</h2>
                <p className="mt-0.5 text-xs text-[#64748B]">Click a lecture to launch or manage its live classroom</p>
              </div>
              <Link to={`${base}/timetable`} className="text-xs font-bold text-[#800020] hover:underline">
                Full Weekly View →
              </Link>
            </div>
            {todaysLectures.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#FAF9F6] px-4 py-6 text-center text-sm text-[#64748B]">
                No lectures scheduled for today.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {todaysLectures.map((item) => {
                  const st = dayStatus(item)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`${base}/classroom/${item.id}`)}
                      className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${stateStyles[st]}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-[#64748B]">
                          {item.starts_at.slice(0, 5)} – {item.ends_at.slice(0, 5)}
                        </span>
                        <StatusBadge tone={statusToneFor(st)} dot>
                          {st === 'active' ? 'Ongoing' : st}
                        </StatusBadge>
                      </div>
                      <div className="mt-3">
                        <p className="text-sm font-bold text-[#1E293B]">{item.subject_name}</p>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          Division {item.division_name}
                          {item.room ? ` · Room ${item.room}` : ''}
                          {item.batch ? ` · Batch ${item.batch}` : ''}
                        </p>
                      </div>
                      <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-[#800020]">
                        <PlayCircle className="size-3.5" />
                        <span>Open Classroom</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <Suspense
            fallback={
              <div className="grid gap-5 lg:grid-cols-2">
                {[0, 1].map((i) => (
                  <div key={i} className="h-80 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs" />
                ))}
              </div>
            }
          >
            <FacultyOverviewCharts
              attendanceTrend={stats.attendance_trend}
              divisionDistribution={stats.division_distribution}
            />
          </Suspense>
        </>
      )}

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#1E293B]">Weekly Timetable Grid</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">Click any lecture slot to open its classroom session</p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <i className="size-2.5 rounded-full bg-emerald-500" /> Active now
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="size-2.5 rounded-full bg-[#800020]" /> Upcoming
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i className="size-2.5 rounded-full bg-slate-400" /> Completed
            </span>
          </div>
        </div>

        {loading ? (
          <TimetableSkeleton />
        ) : items.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No lectures assigned"
            description="Your weekly timetable will appear here once Admin or HOD assigns your classes."
          />
        ) : (
          <>
          <WeeklyTimetableGrid
            entries={items}
            caption="Assigned lectures — click any slot to open Live Class Analysis"
            onSelectEntry={(entry) => navigate(`${base}/classroom/${entry.id}`)}
          />
          <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-7">
            {dayNames.map((day, index) => (
              <section key={day} className="min-w-[185px] rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-2.5">
                <h3
                  className={`mb-2.5 rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider ${
                    index === todayIndex ? 'bg-[#800020] text-white' : 'bg-white text-[#475569] border border-[#E2E8F0]'
                  }`}
                >
                  {day}
                </h3>
                <div className="space-y-2.5">
                  {grouped[index].length === 0 ? (
                    <p className="px-2 py-4 text-center text-xs text-[#94A3B8]">No lectures</p>
                  ) : (
                    grouped[index].map((item) => {
                      const st = dayStatus(item)
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(`${base}/classroom/${item.id}`)}
                          className={`block w-full rounded-xl border p-3 text-left transition cursor-pointer ${stateStyles[st]}`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                            <span>
                              {item.starts_at.slice(0, 5)}–{item.ends_at.slice(0, 5)}
                            </span>
                            {item.room && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">{item.room}</span>}
                          </div>
                          <span className="mt-1.5 block text-sm font-bold text-[#1E293B]">{item.division_name}{item.batch ? ` · ${item.batch}` : ''}</span>
                          <span className="mt-0.5 block text-xs text-[#475569]">{item.subject_code ? `${item.subject_code} · ` : ''}{item.subject_name}</span>
                          {item.lecture_type && <span className="mt-0.5 block text-[11px] uppercase tracking-wide text-[#64748B]">{item.lecture_type}</span>}
                        </button>
                      )
                    })
                  )}
                </div>
              </section>
            ))}
          </div>
          </>
        )}
      </section>
    </div>
  )
}
