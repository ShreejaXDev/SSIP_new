import { CalendarDays, Pencil, PlusCircle, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Card, Field, Notice, SelectField, primaryButton, secondaryButton } from '../components/FormBits'
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  FilterPanel,
  LoadingState,
  PageHeader,
  StatusBadge,
} from '../components/ui'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

type Division = { id: string; name: string; academic_year_id: string; semester_id: string }
type Year = { id: string; label: string }
type Semester = { id: string; name: string }
type Faculty = { id: string; full_name: string; employee_id: string }
type Subject = { id: string; name: string; code: string }
type Entry = {
  id: string
  faculty_id: string
  subject_id: string
  division_id: string
  academic_year_id: string
  day_of_week: number
  starts_at: string
  ends_at: string
  room: string | null
}

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const blank = {
  faculty_id: '',
  subject_id: '',
  division_id: '',
  academic_year_id: '',
  day_of_week: '0',
  starts_at: '09:00',
  ends_at: '10:00',
  room: '',
}

export default function DepartmentTimetablePage() {
  const [divisions, setDivisions] = useState<Division[]>([])
  const [years, setYears] = useState<Year[]>([])
  const [semesters, setSemesters] = useState<Semester[]>([])
  const [faculty, setFaculty] = useState<Faculty[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [yearFilter, setYearFilter] = useState('')
  const [semesterFilter, setSemesterFilter] = useState('')
  const [divisionFilter, setDivisionFilter] = useState('')
  const [dayFilter, setDayFilter] = useState('')
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Entry | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const divisionNames = useMemo(() => new Map(divisions.map((x) => [x.id, x.name])), [divisions])
  const facultyNames = useMemo(() => new Map(faculty.map((x) => [x.id, x.full_name])), [faculty])
  const subjectNames = useMemo(() => new Map(subjects.map((x) => [x.id, `${x.code} · ${x.name}`])), [subjects])
  const yearNames = useMemo(() => new Map(years.map((x) => [x.id, x.label])), [years])

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      const [d, y, s, f, sb, t] = await Promise.all([
        api.get<Division[]>('/divisions'),
        api.get<Year[]>('/academic-years'),
        api.get<Semester[]>('/semesters'),
        api.get<Faculty[]>('/hod/faculty'),
        api.get<Subject[]>('/subjects'),
        api.get<Entry[]>('/timetable'),
      ])
      setDivisions(d.data)
      setYears(y.data)
      setSemesters(s.data)
      setFaculty(f.data)
      setSubjects(sb.data)
      setEntries(t.data)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const visible = entries
    .filter(
      (e) =>
        (!yearFilter || e.academic_year_id === yearFilter) &&
        (!semesterFilter || divisions.find((d) => d.id === e.division_id)?.semester_id === semesterFilter) &&
        (!divisionFilter || e.division_id === divisionFilter) &&
        (dayFilter === '' || e.day_of_week === Number(dayFilter)),
    )
    .sort((a, b) => a.day_of_week - b.day_of_week || a.starts_at.localeCompare(b.starts_at))

  function edit(entry: Entry) {
    setEditing(entry.id)
    setForm({
      ...entry,
      day_of_week: String(entry.day_of_week),
      starts_at: entry.starts_at.slice(0, 5),
      ends_at: entry.ends_at.slice(0, 5),
      room: entry.room ?? '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    const body = { ...form, day_of_week: Number(form.day_of_week), room: form.room || null }
    try {
      if (editing) await api.put(`/timetable/${editing}`, body)
      else await api.post('/timetable', body)
      setNotice(editing ? 'Timetable entry updated.' : 'Timetable entry added.')
      setEditing('')
      setForm(blank)
      await refresh()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  async function confirmRemove() {
    if (!deleteTarget) return
    setBusy(true)
    setError('')
    try {
      await api.delete(`/timetable/${deleteTarget.id}`)
      setNotice('Timetable entry removed.')
      setDeleteTarget(null)
      await refresh()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="HOD Timetable Control"
        eyebrowIcon={CalendarDays}
        title="Department Timetable"
        detail="Manage division timetables, assign faculty and subjects, and prevent scheduling conflicts."
      />

      {error && <Notice tone="error">{error}</Notice>}
      {notice && <Notice tone="success">{notice}</Notice>}

      <Card>
        <div className="mb-4 flex items-center gap-2">
          <PlusCircle className="size-4 text-[#800020]" />
          <h2 className="text-base font-bold text-[#1E293B]">{editing ? 'Edit Timetable Entry' : 'Add Lecture Slot'}</h2>
        </div>
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField
            label="Faculty"
            required
            value={form.faculty_id}
            onChange={(e) => setForm({ ...form, faculty_id: e.target.value })}
          >
            <option value="">Select faculty</option>
            {faculty.map((x) => (
              <option key={x.id} value={x.id}>
                {x.full_name} · {x.employee_id}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Subject"
            required
            value={form.subject_id}
            onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
          >
            <option value="">Select subject</option>
            {subjects.map((x) => (
              <option key={x.id} value={x.id}>
                {x.code} · {x.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Division"
            required
            value={form.division_id}
            onChange={(e) => setForm({ ...form, division_id: e.target.value })}
          >
            <option value="">Select division</option>
            {divisions.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Academic year"
            required
            value={form.academic_year_id}
            onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}
          >
            <option value="">Select year</option>
            {years.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Day"
            value={form.day_of_week}
            onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}
          >
            {days.map((x, i) => (
              <option key={x} value={i}>
                {x}
              </option>
            ))}
          </SelectField>
          <Field
            label="Starts"
            type="time"
            required
            value={form.starts_at}
            onChange={(e) => setForm({ ...form, starts_at: e.target.value })}
          />
          <Field
            label="Ends"
            type="time"
            required
            value={form.ends_at}
            onChange={(e) => setForm({ ...form, ends_at: e.target.value })}
          />
          <Field
            label="Room"
            placeholder="e.g., 302-B"
            value={form.room}
            onChange={(e) => setForm({ ...form, room: e.target.value })}
          />
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4 pt-1">
            <button className={primaryButton} disabled={busy}>
              {editing ? 'Save Changes' : 'Add to Timetable'}
            </button>
            {editing && (
              <button
                type="button"
                className={secondaryButton}
                onClick={() => {
                  setEditing('')
                  setForm(blank)
                }}
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </Card>

      <FilterPanel>
        <SelectField
          label="Academic year"
          value={yearFilter}
          onChange={(e) => {
            setYearFilter(e.target.value)
            setDivisionFilter('')
          }}
          className="w-full sm:w-44"
        >
          <option value="">All years</option>
          {years.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Semester"
          value={semesterFilter}
          onChange={(e) => {
            setSemesterFilter(e.target.value)
            setDivisionFilter('')
          }}
          className="w-full sm:w-44"
        >
          <option value="">All semesters</option>
          {semesters.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Division"
          value={divisionFilter}
          onChange={(e) => setDivisionFilter(e.target.value)}
          className="w-full sm:w-44"
        >
          <option value="">All divisions</option>
          {divisions
            .filter((d) => (!yearFilter || d.academic_year_id === yearFilter) && (!semesterFilter || d.semester_id === semesterFilter))
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
        </SelectField>
        <SelectField
          label="Day"
          value={dayFilter}
          onChange={(e) => setDayFilter(e.target.value)}
          className="w-full sm:w-40"
        >
          <option value="">All days</option>
          {days.map((x, i) => (
            <option key={x} value={i}>
              {x}
            </option>
          ))}
        </SelectField>
      </FilterPanel>

      {loading ? (
        <LoadingState message="Loading department timetable…" rows={4} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No timetable entries match these filters"
          description="Add a new lecture slot above or clear your filters."
        />
      ) : (
        <Card>
          <DataTable
            minWidth="min-w-[880px]"
            headers={
              <tr>
                <th className="px-4 py-3">Day & Time</th>
                <th className="px-4 py-3">Division</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Faculty</th>
                <th className="px-4 py-3">Room / Year</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            }
          >
            {visible.map((x) => (
              <tr key={x.id} className="hover:bg-[#FAF9F6]">
                <td className="px-4 py-3">
                  <StatusBadge tone="maroon">{days[x.day_of_week]}</StatusBadge>
                  <span className="ml-2 font-mono text-xs font-semibold text-[#334155]">
                    {x.starts_at.slice(0, 5)}–{x.ends_at.slice(0, 5)}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs font-bold text-[#1E293B]">Div {divisionNames.get(x.division_id) ?? '—'}</td>
                <td className="px-4 py-3 text-sm font-medium text-[#1E293B]">{subjectNames.get(x.subject_id) ?? '—'}</td>
                <td className="px-4 py-3 text-xs text-[#475569]">{facultyNames.get(x.faculty_id) ?? '—'}</td>
                <td className="px-4 py-3 text-xs text-[#64748B]">
                  {x.room ? `Room ${x.room} · ` : ''}
                  {yearNames.get(x.academic_year_id) ?? '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => edit(x)}
                      title="Edit entry"
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(x)}
                      title="Delete entry"
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>
        </Card>
      )}

      <ConfirmationDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmRemove()}
        busy={busy}
        title="Remove Timetable Entry"
        message="Are you sure you want to remove this scheduled lecture from the department timetable?"
        confirmLabel="Remove"
        tone="danger"
      />
    </div>
  )
}
