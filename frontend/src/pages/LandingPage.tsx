import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Layers,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Video,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { BrandLogo } from '../components/ui'

const capabilities = [
  {
    icon: Video,
    title: 'Structured Live Classrooms',
    description:
      'Launch scheduled lecture sessions with a 5-minute attendance collection window, live camera preview, and manual attendance verification.',
    tone: 'bg-[#FDF2F4] text-[#800020] border-[#F8C8D1]',
  },
  {
    icon: BarChart3,
    title: 'Attendance & Engagement Analytics',
    description:
      'Review saved lecture reports, attendance percentages, student-wise engagement summaries, and historical observation timelines.',
    tone: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
  {
    icon: CalendarDays,
    title: 'Conflict-Free Timetables',
    description:
      'Manage department-wide weekly schedules with automatic overlap validation across divisions, faculty members, and time slots.',
    tone: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    icon: Building2,
    title: 'Department-Scoped HOD Oversight',
    description:
      'Heads of Department monitor division attendance, faculty workload, student rosters, and department schedules in one dedicated workspace.',
    tone: 'bg-[#FDF2F4] text-[#8B1E2D] border-[#F8C8D1]',
  },
  {
    icon: ShieldCheck,
    title: 'Verified Role-Based Access',
    description:
      'Dedicated portals and backend-enforced permissions for Administrators, HODs, and Faculty members.',
    tone: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  {
    icon: Layers,
    title: 'Complete Academic Structure',
    description:
      'Organize departments, academic years, semesters, divisions, subjects, student enrollments, and faculty assignments cleanly.',
    tone: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
]

const workflowSteps = [
  {
    step: '01',
    title: 'Configure Academic Structure',
    detail: 'Admins set up departments, academic years, semesters, divisions, subjects, and user accounts.',
  },
  {
    step: '02',
    title: 'Assign Faculty & Timetables',
    detail: 'HODs and Admins assign subjects to faculty and publish conflict-checked weekly division timetables.',
  },
  {
    step: '03',
    title: 'Conduct Live Lecture Sessions',
    detail: 'Faculty start scheduled classes, manage attendance collection, finalize records, and complete sessions.',
  },
  {
    step: '04',
    title: 'Analyze Reports & History',
    detail: 'Review lecture-level and student-level attendance and engagement reports across the semester.',
  },
]

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-[#1E293B] selection:bg-[#800020]/15 selection:text-[#800020]">
      <header className="sticky top-0 z-50 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo to="/" subtitle="Classroom Engagement & Academic Analytics" />
          <nav className="hidden items-center gap-7 text-xs font-semibold text-[#475569] md:flex">
            <a href="#overview" className="transition hover:text-[#800020]">
              Overview
            </a>
            <a href="#capabilities" className="transition hover:text-[#800020]">
              Capabilities
            </a>
            <a href="#workflow" className="transition hover:text-[#800020]">
              How It Works
            </a>
            <a href="#analytics" className="transition hover:text-[#800020]">
              Analytics
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-[#800020] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#5A0B1A]"
            >
              <LogIn className="size-3.5" />
              <span>Portal Login</span>
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section
          id="overview"
          className="relative overflow-hidden border-b border-[#E2E8F0] bg-[#FAF9F6] py-14 sm:py-20 lg:py-24"
        >
          <div className="pointer-events-none absolute inset-0 select-none overflow-hidden">
            <div className="absolute -right-10 top-1/2 w-[380px] -translate-y-1/2 opacity-20 sm:w-[500px] sm:opacity-30 lg:right-6 lg:w-[560px]">
              <img src="/logo.png" alt="" decoding="async" fetchPriority="low" className="h-auto w-full object-contain" />
            </div>
            <div className="absolute inset-0 bg-gradient-to-r from-[#FAF9F6] via-[#FAF9F6]/95 to-transparent" />
          </div>

          <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1.08fr_.92fr] lg:px-8">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#F8C8D1] bg-[#FDF2F4] px-3.5 py-1 text-xs font-bold tracking-wide text-[#800020]">
                <Sparkles className="size-3.5" />
                <span>INSTITUTIONAL ACADEMIC PLATFORM</span>
              </div>
              <h1 className="font-academic mt-5 max-w-2xl text-4xl font-extrabold leading-[1.1] tracking-tight text-[#1E293B] sm:text-5xl lg:text-6xl">
                Clarity for every <span className="text-[#800020]">classroom</span> and department.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-[#475569] sm:text-lg">
                VargDarpan 2.0 unifies academic structure, conflict-free timetables, live lecture attendance, and
                evidence-backed classroom reports into one institutional workspace.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#800020] px-6 py-3.5 text-sm font-bold text-white shadow-md shadow-[#800020]/15 transition hover:-translate-y-0.5 hover:bg-[#5A0B1A]"
                >
                  <span>Sign In to Workspace</span>
                  <ArrowRight className="size-4" />
                </Link>
                <a
                  href="#capabilities"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-6 py-3.5 text-sm font-semibold text-[#334155] transition hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020]"
                >
                  Explore Capabilities
                </a>
              </div>

              <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
                {[
                  { icon: ShieldCheck, label: 'Admin Portal', desc: 'Structure & Users' },
                  { icon: UserCheck, label: 'HOD Portal', desc: 'Dept. Oversight' },
                  { icon: GraduationCap, label: 'Faculty Portal', desc: 'Lectures & Reports' },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <div
                      key={item.label}
                      className="rounded-xl border border-[#E2E8F0] bg-white/90 p-3 shadow-xs backdrop-blur"
                    >
                      <Icon className="size-4 text-[#800020]" />
                      <p className="mt-2 text-xs font-bold text-[#1E293B]">{item.label}</p>
                      <p className="text-[11px] text-[#64748B]">{item.desc}</p>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-xl">
              <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xl shadow-slate-900/5 sm:p-6">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
                  <div className="flex items-center gap-3">
                    <div className="grid size-10 place-items-center rounded-xl bg-[#FDF2F4] text-[#800020] border border-[#F8C8D1]">
                      <BarChart3 className="size-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#1E293B]">Institutional Command View</p>
                      <p className="text-xs text-[#64748B]">Real-time PostgreSQL backed telemetry</p>
                    </div>
                  </div>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                    ROLE-SCOPED
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-[#F8C8D1] bg-[#FDF2F4] p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#800020]">Attendance</p>
                    <p className="mt-1.5 text-lg font-extrabold text-[#1E293B]">Verified</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">5-min window + edits</p>
                  </div>
                  <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#92400E]">Timetable</p>
                    <p className="mt-1.5 text-lg font-extrabold text-[#1E293B]">Synced</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">Conflict checked</p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Reports</p>
                    <p className="mt-1.5 text-lg font-extrabold text-[#1E293B]">Auditable</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">Per lecture & student</p>
                  </div>
                </div>

                <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#FAF9F6] p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#1E293B]">Weekly Lecture Execution</span>
                    <span className="font-medium text-[#64748B]">Mon – Sat</span>
                  </div>
                  <div className="mt-4 flex h-24 items-end gap-2">
                    {[48, 72, 60, 88, 76, 94, 65, 82, 70, 90].map((height, idx) => (
                      <div
                        key={idx}
                        className="flex-1 rounded-t-md transition-all"
                        style={{
                          height: `${height}%`,
                          backgroundColor: idx === 5 || idx === 9 ? '#800020' : idx % 2 === 0 ? '#D8A2AE' : '#CBD5E1',
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-[#334155]">
                    <CheckCircle2 className="size-4 text-emerald-600" />
                    Direct PostgreSQL persistence & audit trail
                  </span>
                  <Link to="/login" className="font-bold text-[#800020] hover:underline">
                    Open Portal →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="capabilities" className="border-b border-[#E2E8F0] bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#800020]">Platform Capabilities</p>
              <h2 className="font-academic mt-2 text-3xl font-bold tracking-tight text-[#1E293B] sm:text-4xl">
                Built for real institutional workflows.
              </h2>
              <p className="mt-3 text-sm leading-6 text-[#64748B] sm:text-base">
                Every module connects directly to your institution’s academic hierarchy—from department setup to
                individual student lecture reports.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {capabilities.map((cap) => {
                const Icon = cap.icon
                return (
                  <article key={cap.title} className="academic-card academic-card-hover p-6">
                    <div className={`inline-flex rounded-xl border p-2.5 ${cap.tone}`}>
                      <Icon className="size-5" />
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-[#1E293B]">{cap.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-[#64748B]">{cap.description}</p>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        <section id="workflow" className="border-b border-[#E2E8F0] bg-[#FAF9F6] py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#800020]">How It Works</p>
              <h2 className="font-academic mt-2 text-3xl font-bold tracking-tight text-[#1E293B] sm:text-4xl">
                From academic setup to lecture insights.
              </h2>
            </div>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {workflowSteps.map((item) => (
                <div key={item.step} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
                  <span className="inline-flex rounded-lg border border-[#F8C8D1] bg-[#FDF2F4] px-2.5 py-1 text-xs font-extrabold text-[#800020]">
                    STEP {item.step}
                  </span>
                  <h3 className="mt-4 text-base font-bold text-[#1E293B]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#64748B]">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="analytics" className="bg-white py-16 sm:py-20">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#800020]">
                Attendance & Engagement Reporting
              </p>
              <h2 className="font-academic mt-2 text-3xl font-bold tracking-tight text-[#1E293B] sm:text-4xl">
                Honest, evidence-based classroom records.
              </h2>
              <p className="mt-4 text-sm leading-7 text-[#475569] sm:text-base">
                VargDarpan never fabricates scores. Attendance percentages, present/absent rosters, and engagement
                summaries are computed strictly from saved database records.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-[#334155]">
                {[
                  'Department & division-level attendance comparisons',
                  'Faculty workload & weekly lecture distribution',
                  'Individual student observation timelines & lecture history',
                ].map((point) => (
                  <li key={point} className="flex items-center gap-2.5 font-medium">
                    <CheckCircle2 className="size-4 shrink-0 text-[#800020]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#FAF9F6] p-5">
                <Users className="size-5 text-[#800020]" />
                <h3 className="mt-3 text-base font-bold text-[#1E293B]">Student Rosters</h3>
                <p className="mt-1.5 text-xs leading-5 text-[#64748B]">
                  Track enrollment numbers, roll numbers, divisions, and biometric consent status cleanly.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#FAF9F6] p-5">
                <Clock className="size-5 text-[#B45309]" />
                <h3 className="mt-3 text-base font-bold text-[#1E293B]">Lecture History</h3>
                <p className="mt-1.5 text-xs leading-5 text-[#64748B]">
                  Filter completed and interrupted sessions by subject, division, academic year, and date range.
                </p>
              </div>
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#FAF9F6] p-5 sm:col-span-2">
                <FileText className="size-5 text-emerald-700" />
                <h3 className="mt-3 text-base font-bold text-[#1E293B]">Comprehensive Lecture & Student Reports</h3>
                <p className="mt-1.5 text-xs leading-5 text-[#64748B]">
                  Drill down from any completed lecture into per-student attendance status, engagement category, and
                  historical comparisons.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-[#FAF9F6]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <BrandLogo to="/" subtitle="Institutional Classroom Analytics" compact />
          <p className="text-xs text-[#64748B]">
            VargDarpan 2.0 · Role-scoped administration, timetable coordination, and lecture analytics.
          </p>
          <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#800020] hover:underline">
            <span>Choose Role & Sign In</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </footer>
    </div>
  )
}
