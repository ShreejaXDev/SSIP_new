import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Pencil, PlusCircle, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import WeeklyTimetableGrid, { type GridEntry } from '../components/WeeklyTimetableGrid'
import { Card, Field, Notice, SelectField, primaryButton, secondaryButton } from '../components/FormBits'
import { ConfirmationDialog, DataTable, EmptyState, FilterPanel, PageHeader, StatusBadge, TimetableSkeleton } from '../components/ui'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { DIRECTORY_STALE_MS, REFERENCE_STALE_MS, fetchGet, queryKeys } from '../services/queries'

type Division = { id: string; name: string; academic_year_id: string; semester_id: string }
type Year = { id: string; label: string }
type Semester = { id: string; number: number; name: string }
type Faculty = { id: string; full_name: string; employee_id: string; abbreviation?: string | null }
type Subject = { id: string; name: string; code: string }
type SlotCatalog = {
  slots: { starts_at: string; ends_at: string; slot: string }[]
  lab_spans: { starts_at: string; ends_at: string }[]
}
type Entry = GridEntry & {
  faculty_id: string | null
  subject_id: string
  division_id: string
  academic_year_id: string
  effective_from?: string | null
}

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const blank = {
  academic_year_id: '',
  semester_id: '',
  division_id: '',
  day_of_week: '0',
  starts_at: '09:10',
  ends_at: '10:10',
  subject_id: '',
  faculty_id: '',
  room: '',
  lecture_type: 'theory',
  batch: '',
  effective_from: '2026-12-21',
}

export default function AdminTimetablePage() {
  const queryClient = useQueryClient()
  const [divisionFilter, setDivisionFilter] = useState('')
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Entry | null>(null)
  const [mutationError, setMutationError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const divQ = useQuery({ queryKey: queryKeys.divisions, queryFn: () => fetchGet<Division[]>('/divisions'), staleTime: REFERENCE_STALE_MS })
  const yearQ = useQuery({ queryKey: queryKeys.academicYears, queryFn: () => fetchGet<Year[]>('/academic-years'), staleTime: REFERENCE_STALE_MS })
  const semQ = useQuery({ queryKey: queryKeys.semesters, queryFn: () => fetchGet<Semester[]>('/semesters'), staleTime: REFERENCE_STALE_MS })
  const facQ = useQuery({ queryKey: queryKeys.adminFaculty, queryFn: () => fetchGet<Faculty[]>('/admin/faculty'), staleTime: DIRECTORY_STALE_MS })
  const subjQ = useQuery({ queryKey: queryKeys.subjects, queryFn: () => fetchGet<Subject[]>('/subjects'), staleTime: REFERENCE_STALE_MS })
  const entriesQ = useQuery({ queryKey: queryKeys.timetable(), queryFn: () => fetchGet<Entry[]>('/timetable'), staleTime: DIRECTORY_STALE_MS })
  const slotsQ = useQuery({ queryKey: queryKeys.timetableSlots, queryFn: () => fetchGet<SlotCatalog>('/timetable/slots'), staleTime: REFERENCE_STALE_MS })

  const divisions = divQ.data ?? []
  const years = yearQ.data ?? []
  const semesters = semQ.data ?? []
  const faculty = facQ.data ?? []
  const subjects = subjQ.data ?? []
  const entries = entriesQ.data ?? []
  const slots = slotsQ.data ?? null

  const loading = (entriesQ.isPending && !entriesQ.data) || (divQ.isPending && !divQ.data)
  const firstErr = divQ.error || yearQ.error || semQ.error || facQ.error || subjQ.error || entriesQ.error || slotsQ.error
  const error = mutationError || (firstErr ? errorMessage(firstErr) : '')

  useEffect(() => {
    if (divisionFilter || divisions.length === 0) return
    const preferred = divisions.find((item) => item.name === '6CE1') ?? divisions[0]
    if (preferred) setDivisionFilter(preferred.id)
  }, [divisions, divisionFilter])

  async function invalidateTimetable() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['timetable'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.facultyTimetable }),
      queryClient.invalidateQueries({ queryKey: queryKeys.facultyAssignments }),
      queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.hodDashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.hodFaculty }),
      queryClient.invalidateQueries({ queryKey: queryKeys.facultyDashboard }),
    ])
  }

  const timeOptions = useMemo(() => {
    const singles = (slots?.slots ?? []).map((slot) => ({
      value: `${slot.starts_at}-${slot.ends_at}`,
      label: `${slot.starts_at} – ${slot.ends_at} · Slot ${slot.slot}`,
      starts_at: slot.starts_at,
      ends_at: slot.ends_at,
    }))
    const labs = (slots?.lab_spans ?? []).map((slot) => ({
      value: `${slot.starts_at}-${slot.ends_at}`,
      label: `${slot.starts_at} – ${slot.ends_at} · Laboratory block`,
      starts_at: slot.starts_at,
      ends_at: slot.ends_at,
    }))
    return [...singles, ...labs]
  }, [slots])

  const visible = useMemo(
    () =>
      entries
        .filter((entry) => !divisionFilter || entry.division_id === divisionFilter)
        .sort((a, b) => a.day_of_week - b.day_of_week || a.starts_at.localeCompare(b.starts_at)),
    [entries, divisionFilter],
  )

  function edit(entry: Entry) {
    setEditing(entry.id)
    setForm({
      academic_year_id: entry.academic_year_id,
      semester_id: divisions.find((item) => item.id === entry.division_id)?.semester_id ?? '',
      division_id: entry.division_id,
      day_of_week: String(entry.day_of_week),
      starts_at: entry.starts_at.slice(0, 5),
      ends_at: entry.ends_at.slice(0, 5),
      subject_id: entry.subject_id,
      faculty_id: entry.faculty_id ?? '',
      room: entry.room ?? '',
      lecture_type: entry.lecture_type ?? 'theory',
      batch: entry.batch ?? '',
      effective_from: entry.effective_from ?? '2026-12-21',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMutationError('')
    setNotice('')
    const body = {
      ...form,
      day_of_week: Number(form.day_of_week),
      faculty_id: form.faculty_id || null,
      room: form.room || null,
      batch: form.batch || null,
      semester_id: form.semester_id || null,
    }
    try {
      if (editing) await api.put(`/timetable/${editing}`, body)
      else await api.post('/timetable', body)
      setNotice(editing ? 'Lecture assignment updated.' : 'Lecture assignment added.')
      setEditing('')
      setForm(blank)
      await invalidateTimetable()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function confirmRemove() {
    if (!deleteTarget) return
    setBusy(true)
    setMutationError('')
    try {
      await api.delete(`/timetable/${deleteTarget.id}`)
      setNotice('Lecture assignment removed.')
      setDeleteTarget(null)
      await invalidateTimetable()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Academic Scheduling"
        eyebrowIcon={CalendarDays}
        title="Timetable Management"
        detail="Create, assign, and revise lecture slots. Lunch and short breaks stay display-only."
      />
      {error && <Notice tone="error">{error}</Notice>}
      {notice && <Notice tone="success">{notice}</Notice>}

      <Card>
        <div className="mb-4 flex items-center gap-2">
          <PlusCircle className="size-4 text-[#800020]" />
          <h2 className="text-base font-bold text-[#1E293B]">{editing ? 'Edit lecture assignment' : 'Add lecture assignment'}</h2>
        </div>
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Academic year" required value={form.academic_year_id} onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}>
            <option value="">Select year</option>
            {years.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </SelectField>
          <SelectField label="Semester" required value={form.semester_id} onChange={(e) => setForm({ ...form, semester_id: e.target.value })}>
            <option value="">Select semester</option>
            {semesters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </SelectField>
          <SelectField label="Division" required value={form.division_id} onChange={(e) => setForm({ ...form, division_id: e.target.value })}>
            <option value="">Select division</option>
            {divisions.filter((item) => (!form.academic_year_id || item.academic_year_id === form.academic_year_id) && (!form.semester_id || item.semester_id === form.semester_id)).map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </SelectField>
          <SelectField label="Day" value={form.day_of_week} onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}>
            {days.map((day, index) => <option key={day} value={index}>{day}</option>)}
          </SelectField>
          <SelectField
            label="Time slot"
            required
            value={`${form.starts_at}-${form.ends_at}`}
            onChange={(e) => {
              const selected = timeOptions.find((item) => item.value === e.target.value)
              if (selected) setForm({ ...form, starts_at: selected.starts_at, ends_at: selected.ends_at })
            }}
          >
            {timeOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </SelectField>
          <SelectField label="Subject / Course" required value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })}>
            <option value="">Select subject</option>
            {subjects.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
          </SelectField>
          <SelectField label="Faculty member" value={form.faculty_id} onChange={(e) => setForm({ ...form, faculty_id: e.target.value })}>
            <option value="">Select faculty</option>
            {faculty.map((item) => <option key={item.id} value={item.id}>{item.abbreviation ? `${item.abbreviation} · ` : ''}{item.full_name}</option>)}
          </SelectField>
          <Field label="Classroom / Room" value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} />
          <SelectField label="Lecture type" value={form.lecture_type} onChange={(e) => setForm({ ...form, lecture_type: e.target.value })}>
            <option value="theory">Theory</option>
            <option value="practical">Practical</option>
            <option value="laboratory">Laboratory</option>
            <option value="other">Other</option>
          </SelectField>
          <Field label="Batch (if applicable)" placeholder="A1 or A1,B1" value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} />
          <Field label="Effective date" type="date" value={form.effective_from} onChange={(e) => setForm({ ...form, effective_from: e.target.value })} />
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button className={primaryButton} disabled={busy}>{editing ? 'Save changes' : 'Add lecture'}</button>
            {editing && <button type="button" className={secondaryButton} onClick={() => { setEditing(''); setForm(blank) }}>Cancel</button>}
          </div>
        </form>
      </Card>

      <FilterPanel>
        <SelectField label="Division" value={divisionFilter} onChange={(e) => setDivisionFilter(e.target.value)} className="w-full sm:w-48">
          <option value="">All divisions</option>
          {divisions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </SelectField>
      </FilterPanel>

      {loading ? <TimetableSkeleton /> : (
        <>
          <WeeklyTimetableGrid entries={visible} caption={divisionFilter ? `Weekly grid · ${divisions.find((item) => item.id === divisionFilter)?.name ?? ''}` : 'Weekly grid'} />
          {visible.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No lecture assignments" description="Add a lecture or seed the official timetable." />
          ) : (
            <Card>
              <DataTable
                minWidth="min-w-[980px]"
                headers={<tr><th className="px-4 py-3">Day & Time</th><th className="px-4 py-3">Division</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Faculty</th><th className="px-4 py-3">Room / Batch</th><th className="px-4 py-3 text-right">Actions</th></tr>}
              >
                {visible.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3"><StatusBadge tone="maroon">{days[entry.day_of_week]}</StatusBadge> <span className="ml-2 font-mono text-xs">{entry.starts_at.slice(0, 5)}–{entry.ends_at.slice(0, 5)}</span></td>
                    <td className="px-4 py-3 text-xs font-bold">{entry.division_name}</td>
                    <td className="px-4 py-3 text-sm">{entry.subject_code} · {entry.subject_name}</td>
                    <td className="px-4 py-3 text-xs">{entry.faculty_abbreviation ? `${entry.faculty_abbreviation} · ` : ''}{entry.faculty_name ?? '—'}</td>
                    <td className="px-4 py-3 text-xs">{entry.room ?? '—'}{entry.batch ? ` · ${entry.batch}` : ''}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => edit(entry)} className="mr-1 rounded-lg border border-[#E2E8F0] p-1.5"><Pencil className="size-4" /></button>
                      <button type="button" onClick={() => setDeleteTarget(entry)} className="rounded-lg border border-[#E2E8F0] p-1.5"><Trash2 className="size-4" /></button>
                    </td>
                  </tr>
                ))}
              </DataTable>
            </Card>
          )}
        </>
      )}

      <ConfirmationDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={() => void confirmRemove()} busy={busy} title="Delete lecture assignment" message="Remove this lecture from the timetable?" confirmLabel="Delete" tone="danger" />
    </div>
  )
}
