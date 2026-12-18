import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const links = [
  ['/faculty', 'Dashboard'],
  ['/faculty/timetable', 'Timetable'],
  ['/faculty/reports', 'Reports & analytics'],
  ['/faculty/history', 'History'],
  ['/faculty/profile', 'Profile'],
]

export default function FacultyLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  function signOut() { logout(); navigate('/faculty/login', { replace: true }) }
  return <div className="min-h-screen bg-[#f4f5f0] text-[#203330]">
    <header className="sticky top-0 z-10 border-b border-[#dce3dd] bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-[#193d38] text-sm font-semibold text-white">VD</span><div><p className="font-semibold">VargDarpan <span className="font-normal text-[#71827c]">2.0</span></p><p className="text-xs text-[#82908a]">Faculty workspace</p></div></div>
        <nav className="flex flex-wrap items-center gap-1">{links.map(([href, label]) => <NavLink key={href} to={href} end={href === '/faculty'} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-[#eaf0eb] font-medium text-[#244b42]' : 'text-[#63756f] hover:bg-[#f2f5f2]'}`}>{label}</NavLink>)}</nav>
        <div className="flex items-center gap-3">{user?.profile_photo_url && <img src={user.profile_photo_url} alt="" className="size-9 rounded-full object-cover" />}<span className="hidden text-sm text-[#657671] sm:block">{user?.full_name}</span><button onClick={signOut} className="rounded-lg border border-[#d6dfd9] px-3 py-2 text-sm hover:bg-[#f4f6f3]">Log out</button></div>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-5 py-9"><Outlet /></main>
  </div>
}
