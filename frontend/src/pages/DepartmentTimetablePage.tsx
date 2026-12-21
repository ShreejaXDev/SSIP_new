import { useQuery } from '@tanstack/react-query'
import { CalendarDays } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import WeeklyTimetableGrid, { type GridEntry } from '../components/WeeklyTimetableGrid'
import { Notice, SelectField } from '../components/FormBits'
import { EmptyState, FilterPanel, PageHeader, TimetableSkeleton } from '../components/ui'
import { errorMessage } from '../services/errors'
import { DIRECTORY_STALE_MS, REFERENCE_STALE_MS, fetchGet, queryKeys } from '../services/queries'

type Division = { id: string; name: string; academic_year_id: string; semester_id: string }
type Year = { id: string; label: string }
type Semester = { id: string; number: number; name: string }
type Entry = GridEntry & { division_id: string; academic_year_id: string }

export default function DepartmentTimetablePage() {
  const [divisionId, setDivisionId] = useState('')

  const divQ = useQuery({ queryKey: queryKeys.divisions, queryFn: () => fetchGet<Division[]>('/divisions'), staleTime: REFERENCE_STALE_MS })
  const yearQ = useQuery({ queryKey: queryKeys.academicYears, queryFn: () => fetchGet<Year[]>('/academic-years'), staleTime: REFERENCE_STALE_MS })
  const semQ = useQuery({ queryKey: queryKeys.semesters, queryFn: () => fetchGet<Semester[]>('/semesters'), staleTime: REFERENCE_STALE_MS })
  const entriesQ = useQuery({ queryKey: queryKeys.timetable(), queryFn: () => fetchGet<Entry[]>('/timetable'), staleTime: DIRECTORY_STALE_MS })

  const divisions = divQ.data ?? []
  const years = yearQ.data ?? []
  const semesters = semQ.data ?? []
  const entries = entriesQ.data ?? []
  const loading = (entriesQ.isPending && !entriesQ.data) || (divQ.isPending && !divQ.data)
  const firstErr = divQ.error || yearQ.error || semQ.error || entriesQ.error
  const error = firstErr ? errorMessage(firstErr) : ''

  useEffect(() => {
    if (divisionId || divisions.length === 0) return
    const preferred = divisions.find((item) => item.name === '6CE1') ?? divisions[0]
    if (preferred) setDivisionId(preferred.id)
  }, [divisions, divisionId])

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
        <TimetableSkeleton />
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
