import { CalendarDays } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import WeeklyTimetableGrid, { type GridEntry } from '../components/WeeklyTimetableGrid'
import { Notice, SelectField } from '../components/FormBits'
import { EmptyState, FilterPanel, LoadingState, PageHeader } from '../components/ui'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

type Division = { id: string; name: string; academic_year_id: string; semester_id: string }
type Year = { id: string; label: string }
type Semester = { id: string; number: number; name: string }
type Entry = GridEntry & { division_id: string; academic_year_id: string }

export default function DepartmentTimetablePage() {
  const [divisions, setDivisions] = useState<Division[]>([])
  const [years, setYears] = useState<Year[]>([])
  const [semesters, setSemesters] = useState<Semester[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [divisionId, setDivisionId] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      const [d, y, s, t] = await Promise.all([
        api.get<Division[]>('/divisions'),
        api.get<Year[]>('/academic-years'),
        api.get<Semester[]>('/semesters'),
        api.get<Entry[]>('/timetable'),
      ])
      setDivisions(d.data)
      setYears(y.data)
      setSemesters(s.data)
      setEntries(t.data)
      const preferred = d.data.find((item) => item.name === '6CE1') ?? d.data[0]
      if (preferred) setDivisionId((current) => current || preferred.id)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const selected = divisions.find((item) => item.id === divisionId)
  const year = years.find((item) => item.id === selected?.academic_year_id)
  const semester = semesters.find((item) => item.id === selected?.semester_id)
  const visible = useMemo(
    () => entries.filter((entry) => !divisionId || entry.division_id === divisionId),
    [entries, divisionId],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Department Oversight"
        eyebrowIcon={CalendarDays}
        title="Department Timetable"
        detail="View-only weekly timetable for the department. Lecture changes are managed by Admin."
      />
      {error && <Notice tone="error">{error}</Notice>}
      <FilterPanel>
        <SelectField label="Division" value={divisionId} onChange={(e) => setDivisionId(e.target.value)} className="w-full sm:w-48">
          {divisions.filter((item) => item.name === '6CE1' || item.name === '6CE2' || divisions.length <= 2).map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </SelectField>
        <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Academic year</p>
          <p className="font-semibold text-[#1E293B]">{year?.label ?? '2026-27'}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Semester</p>
          <p className="font-semibold text-[#1E293B]">{semester?.number ?? 6}</p>
        </div>
      </FilterPanel>
      {loading ? (
        <LoadingState message="Loading department timetable…" rows={4} />
      ) : visible.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No timetable entries" description="The department timetable will appear here after Admin publishes lecture assignments." />
      ) : (
        <WeeklyTimetableGrid
          entries={visible}
          caption={`${selected?.name ?? 'Division'} · ${year?.label ?? '2026-27'} · Semester ${semester?.number ?? 6} · Effective 21 December 2026`}
        />
      )}
    </div>
  )
}
