import { preloadRoute, preloadRouteChunk } from '../routePages'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Clock,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCog,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { BrandLogo, StatusBadge, TopFetchingBar } from '../components/ui'
import { scheduleIdlePrefetch } from '../services/queries'

export default function FacultyLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const isHod = user?.role === 'hod'
  const base = isHod ? '/hod' : '/faculty'

  useEffect(() => {
    const targets = isHod
      ? [`${base}/department-timetable`, `${base}/faculty`, `${base}/students`, `${base}/reports`, `${base}/timetable`]
      : [`${base}/timetable`, `${base}/reports`, `${base}/history`]
    return scheduleIdlePrefetch(targets, preloadRouteChunk)
  }, [base, isHod])

  const groups = [
    {
      title: isHod ? 'HOD Overview' : 'Teaching',
      items: [
        { to: `${base}`, label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: `${base}/timetable`, label: 'My Timetable', icon: CalendarDays, end: false },
        { to: `${base}/reports`, label: 'Reports & Analytics', icon: BarChart3, end: false },
        { to: `${base}/history`, label: 'Lecture History', icon: History, end: false },
      ],
    },
    ...(isHod
      ? [
          {
            title: 'Department Oversight',
            items: [
              { to: `${base}/department-timetable`, label: 'Department Timetable', icon: Clock, end: false },
              { to: `${base}/students`, label: 'Department Students', icon: Users, end: false },
              { to: `${base}/faculty`, label: 'Faculty Directory', icon: GraduationCap, end: false },
            ],
          },
        ]
      : []),
    {
      title: 'Account',
      items: [{ to: `${base}/profile`, label: 'My Profile', icon: UserCog, end: false }],
    },
  ]

  function signOut() {
    logout()
    navigate('/login', { replace: true })
  }

  const initials =
    user?.full_name
      ?.split(' ')
      .map((n) => n[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || (isHod ? 'HD' : 'FC')

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#1E293B]">
      <TopFetchingBar />
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`no-print fixed left-0 top-0 z-50 flex h-screen w-64 flex-col justify-between border-r border-[#E2E8F0] bg-white transition-transform duration-200 md:translate-x-0 ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="overflow-y-auto">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
            <BrandLogo
              to={base}
              subtitle={isHod ? 'HOD Workspace' : 'Faculty Workspace'}
              onClick={() => setMobileOpen(false)}
            />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1 text-[#64748B] hover:bg-slate-100 md:hidden"
              aria-label="Close sidebar"
            >
              <X className="size-5" />
            </button>
          </div>

          <nav className="space-y-5 px-3 py-5">
            {groups.map((group) => (
              <div key={group.title}>
                <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  {group.title}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onMouseEnter={() => preloadRoute(item.to)}
                        onFocus={() => preloadRoute(item.to)}
                        end={item.end}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                            isActive
                              ? 'bg-[#FDF2F4] font-semibold text-[#800020] shadow-xs ring-1 ring-[#F8C8D1]'
                              : 'text-[#475569] hover:bg-[#FAF9F6] hover:text-[#800020]'
                          }`
                        }
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="border-t border-[#E2E8F0] bg-[#FAF9F6] p-4">
          <div className="flex items-center gap-3">
            {user?.profile_photo_url ? (
              <img
                src={user.profile_photo_url}
                alt={user.full_name}
                className="size-10 rounded-full border border-[#F8C8D1] object-cover"
              />
            ) : (
              <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#800020] text-xs font-bold text-white">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#1E293B]">{user?.full_name}</p>
              <p className="truncate text-[11px] text-[#64748B]">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#334155] transition hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
          >
            <LogOut className="size-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col md:pl-64">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-[#E2E8F0] p-2 text-[#475569] hover:bg-slate-50 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#64748B]">
              <BookOpen className="size-4 text-[#800020]" />
              <span className="font-semibold text-[#1E293B]">
                {isHod ? 'Head of Department Portal' : 'Faculty Classroom Portal'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge tone={isHod ? 'maroon' : 'gold'} dot>
              {isHod ? 'HOD' : 'Faculty'}
            </StatusBadge>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
