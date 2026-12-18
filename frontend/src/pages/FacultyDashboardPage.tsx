import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, Notice, PageTitle } from '../components/FormBits'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

export type TimetableItem = { id: string; subject_id: string; subject_name: string; division_id: string; division_name: string; day_of_week: number; starts_at: string; ends_at: string; academic_year: string; room: string | null }
const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function useTimetable() {
  const [items, setItems] = useState<TimetableItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => { api.get<TimetableItem[]>('/faculty/timetable').then(({ data }) => setItems(data)).catch((reason) => setError(errorMessage(reason))).finally(() => setLoading(false)) }, [])
  return { items, loading, error }
}

function dayStatus(item: TimetableItem) {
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
  upcoming: 'border-[#dce5dc] bg-white hover:border-[#96b3a4]',
  active: 'border-[#8bb8a1] bg-[#f0f7f2] ring-1 ring-[#cfe1d4] hover:bg-[#eaf3ed]',
  completed: 'border-[#e5e9e5] bg-[#f7f8f6] text-[#718078] hover:border-[#c8d1ca]',
}

export default function FacultyDashboardPage({ showGreeting = true }: { showGreeting?: boolean }) {
  const { items, loading, error } = useTimetable()
  const { user } = useAuth()
  const navigate = useNavigate()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'
  const grouped = useMemo(() => dayNames.map((_, day) => items.filter((item) => item.day_of_week === day)), [items])

  return <>
    <PageTitle title={showGreeting ? `Good day, ${user?.full_name?.split(' ')[0] ?? 'Faculty'}` : 'Weekly timetable'} detail="Your weekly teaching schedule. Select a lecture card to open its classroom." />
    {error && <div className="mb-5"><Notice tone="error">{error}</Notice></div>}
    <div className="mb-4 flex flex-wrap items-center gap-4 text-xs text-[#78867f]"><span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-[#78a98b]" />Active now</span><span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-[#d3a65c]" />Upcoming</span><span className="inline-flex items-center gap-2"><i className="size-2 rounded-full bg-[#aeb9b2]" />Completed today / earlier this week</span></div>
    {loading ? <Card><p className="text-sm text-[#71827c]">Loading timetable…</p></Card> : items.length === 0 ? <Card><h2 className="font-semibold">No lectures assigned</h2><p className="mt-2 text-sm text-[#71827c]">Your timetable will appear here when Admin or HOD assigns your classes.</p></Card> : <div className="grid gap-3 overflow-x-auto pb-3 md:grid-cols-2 xl:grid-cols-7">{dayNames.map((day, index) => <section key={day} className="min-w-[190px]"><h2 className={`mb-2 rounded-lg px-3 py-2 text-sm font-semibold ${index === (new Date().getDay() + 6) % 7 ? 'bg-[#193d38] text-white' : 'bg-[#e9eeea] text-[#53645e]'}`}>{day}</h2><div className="space-y-3">{grouped[index].length === 0 ? <p className="px-2 py-4 text-xs text-[#a2aca6]">No lectures</p> : grouped[index].map((item) => <div key={item.id}><p className="mb-1 px-1 text-[11px] text-[#84918b]">{item.starts_at.slice(0, 5)}–{item.ends_at.slice(0, 5)}</p><button title={dayStatus(item)} onClick={() => navigate(`${base}/classroom/${item.id}`)} className={`block w-full rounded-xl border p-3 text-left transition focus:outline-none focus:ring-2 focus:ring-[#92b4a3] ${stateStyles[dayStatus(item) as keyof typeof stateStyles]}`}><span className="block text-sm font-semibold leading-5">{item.division_name}</span><span className="mt-1 block text-xs leading-5">{item.subject_name}</span></button></div>)}</div></section>)}</div>}
    <Card className="mt-5"><h2 className="font-semibold">Attendance and engagement</h2><p className="mt-2 text-sm leading-6 text-[#71827c]">The camera preview and manual attendance correction are available in the classroom. Automatic face recognition and engagement observations are not enabled until the evaluated AI pipeline is integrated.</p></Card>
  </>
}
