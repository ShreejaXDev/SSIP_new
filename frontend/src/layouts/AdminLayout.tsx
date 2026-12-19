import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const links = [
  ['/admin', 'Overview'],
  ['/admin/faculty', 'Faculty'],
  ['/admin/hods', 'HODs'],
  ['/admin/students', 'Students'],
  ['/admin/academic-structure', 'Academic structure'],
  ['/admin/profile', 'Profile'],
]

export default function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  function signOut() { logout(); navigate('/login', { replace: true }) }

  return <div className="min-h-screen bg-[#FAFAFA] text-[#1E293B]">
    <header className="sticky top-0 z-10 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="" className="size-16 object-contain" />
          <div><p className="font-semibold">VargDarpan <span className="font-normal text-[#64748B]">2.0</span></p><p className="text-xs text-[#64748B]">Administration</p></div>
        </div>
        <nav className="flex flex-wrap items-center gap-1">
          {links.map(([href, label]) => <NavLink key={href} to={href} end={href === '/admin'} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-[#FDF2F4] font-medium text-[#800020]' : 'text-[#64748B] hover:bg-[#FDF2F4]'}`}>{label}</NavLink>)}
        </nav>
        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-[#657671] sm:block">{user?.full_name}</span>
          <button onClick={signOut} className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm hover:bg-[#FDF2F4]">Log out</button>
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-5 py-9"><Outlet /></main>
  </div>
}
