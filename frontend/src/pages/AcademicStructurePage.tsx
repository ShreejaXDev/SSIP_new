import { useEffect, useState, type FormEvent } from 'react'
import { Card, Field, Notice, PageTitle, SelectField, primaryButton } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

type Department = { id: string; code: string; name: string }
type Year = { id: string; label: string; starts_on: string; ends_on: string; is_current: boolean }
type Semester = { id: string; number: number; name: string }
type Division = { id: string; name: string; department_id: string; academic_year_id: string; semester_id: string }
type Subject = { id: string; code: string; name: string; department_id: string }
type Faculty = { id: string; full_name: string; employee_id: string }
type Assignment = { id: string; faculty_id: string; subject_id: string; division_id: string; academic_year_id: string }

export default function AcademicStructurePage() {
  const [departments, setDepartments] = useState<Department[]>([])
  const [years, setYears] = useState<Year[]>([])
  const [semesters, setSemesters] = useState<Semester[]>([])
  const [divisions, setDivisions] = useState<Division[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [faculty, setFaculty] = useState<Faculty[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function refresh() {
    setLoading(true); setError('')
    try {
      const [d, y, s, dv, sb, f, a] = await Promise.all([
        api.get<Department[]>('/departments'), api.get<Year[]>('/academic-years'), api.get<Semester[]>('/semesters'),
        api.get<Division[]>('/divisions'), api.get<Subject[]>('/subjects'), api.get<Faculty[]>('/admin/faculty'),
        api.get<Assignment[]>('/faculty-assignments'),
      ])
      setDepartments(d.data); setYears(y.data); setSemesters(s.data); setDivisions(dv.data); setSubjects(sb.data); setFaculty(f.data); setAssignments(a.data)
    } catch (reason) { setError(errorMessage(reason)) } finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [])

  async function create(event: FormEvent<HTMLFormElement>, endpoint: string, transform?: (value: Record<string, FormDataEntryValue>) => Record<string, unknown>) {
    event.preventDefault(); setNotice(''); setError('')
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    const body = transform ? transform(values) : values
    try { await api.post(endpoint, body); form.reset(); setNotice('Academic record created.'); await refresh() }
    catch (reason) { setError(errorMessage(reason)) }
  }

  const departmentNames = new Map(departments.map((d) => [d.id, `${d.code} · ${d.name}`]))
  const facultyNames = new Map(faculty.map((f) => [f.id, f.full_name]))
  const subjectNames = new Map(subjects.map((s) => [s.id, s.name]))
  const divisionNames = new Map(divisions.map((d) => [d.id, d.name]))
  const yearNames = new Map(years.map((y) => [y.id, y.label]))

  return <>
    <PageTitle title="Academic structure" detail="Build the department → academic year → semester → division → subject and faculty assignment structure." />
    {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}{notice && <div className="mb-4"><Notice tone="success">{notice}</Notice></div>}
    {loading ? <p className="text-sm text-[#71827c]">Loading academic structure…</p> : <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card><h2 className="mb-4 font-semibold">Departments <span className="text-sm font-normal text-[#85918b]">{departments.length}</span></h2><form className="grid gap-3 sm:grid-cols-[.6fr_1fr_auto]" onSubmit={(event) => void create(event, '/departments')}><Field label="Code" name="code" required maxLength={20} /><Field label="Department name" name="name" required maxLength={120} /><button className={`${primaryButton} self-end`}>Add</button></form><ul className="mt-4 divide-y divide-[#edf0ed]">{departments.map((d) => <li key={d.id} className="py-2.5 text-sm"><strong>{d.code}</strong><span className="ml-2 text-[#71827c]">{d.name}</span></li>)}</ul></Card>
      <Card><h2 className="mb-4 font-semibold">Academic years</h2><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void create(event, '/academic-years', (v) => ({ label: v.label, starts_on: v.starts_on, ends_on: v.ends_on, is_current: v.is_current === 'on' }))}><Field label="Label" name="label" placeholder="2026–27" required /><Field label="Starts" name="starts_on" type="date" required /><Field label="Ends" name="ends_on" type="date" required /><label className="flex items-center gap-2 self-center text-sm text-[#445650]"><input name="is_current" type="checkbox" /> Set as current</label><button className={`${primaryButton} sm:col-span-2`}>Add academic year</button></form><ul className="mt-4 divide-y divide-[#edf0ed]">{years.map((year) => <li key={year.id} className="py-2.5 text-sm">{year.label} <span className="ml-2 text-[#82908a]">{year.starts_on} — {year.ends_on}{year.is_current ? ' · Current' : ''}</span></li>)}</ul></Card>
      <Card><h2 className="mb-4 font-semibold">Semesters</h2><form className="grid gap-3 sm:grid-cols-[.4fr_1fr_auto]" onSubmit={(event) => void create(event, '/semesters', (v) => ({ number: Number(v.number), name: v.name }))}><Field label="Number" name="number" type="number" min={1} max={12} required /><Field label="Name" name="name" placeholder="Semester 1" required /><button className={`${primaryButton} self-end`}>Add</button></form><ul className="mt-4 divide-y divide-[#edf0ed]">{semesters.map((s) => <li key={s.id} className="py-2.5 text-sm">{s.name}</li>)}</ul></Card>
      <Card><h2 className="mb-4 font-semibold">Divisions</h2><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void create(event, '/divisions')}><SelectField label="Department" name="department_id" required defaultValue=""><option value="" disabled>Select department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</SelectField><Field label="Division name" name="name" placeholder="A" required /><SelectField label="Academic year" name="academic_year_id" required defaultValue=""><option value="" disabled>Select year</option>{years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}</SelectField><SelectField label="Semester" name="semester_id" required defaultValue=""><option value="" disabled>Select semester</option>{semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</SelectField><button className={`${primaryButton} sm:col-span-2`}>Add division</button></form><ul className="mt-4 divide-y divide-[#edf0ed]">{divisions.map((d) => <li key={d.id} className="py-2.5 text-sm">Division {d.name}<span className="ml-2 text-[#82908a]">{departmentNames.get(d.department_id)} · {yearNames.get(d.academic_year_id)}</span></li>)}</ul></Card>
      <Card><h2 className="mb-4 font-semibold">Subjects</h2><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void create(event, '/subjects')}><SelectField label="Department" name="department_id" required defaultValue=""><option value="" disabled>Select department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</SelectField><Field label="Subject code" name="code" required /><Field label="Subject name" name="name" required className="sm:col-span-2" /><button className={`${primaryButton} sm:col-span-2`}>Add subject</button></form><ul className="mt-4 divide-y divide-[#edf0ed]">{subjects.map((s) => <li key={s.id} className="py-2.5 text-sm"><strong>{s.code}</strong><span className="ml-2">{s.name}</span></li>)}</ul></Card>
      <Card><h2 className="mb-4 font-semibold">Faculty teaching assignments</h2><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void create(event, '/faculty-assignments')}><SelectField label="Faculty" name="faculty_id" required defaultValue=""><option value="" disabled>Select faculty</option>{faculty.map((f) => <option key={f.id} value={f.id}>{f.full_name} · {f.employee_id}</option>)}</SelectField><SelectField label="Subject" name="subject_id" required defaultValue=""><option value="" disabled>Select subject</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</SelectField><SelectField label="Division" name="division_id" required defaultValue=""><option value="" disabled>Select division</option>{divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</SelectField><SelectField label="Academic year" name="academic_year_id" required defaultValue=""><option value="" disabled>Select year</option>{years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}</SelectField><button className={`${primaryButton} sm:col-span-2`}>Assign faculty</button></form><ul className="mt-4 divide-y divide-[#edf0ed]">{assignments.map((a) => <li key={a.id} className="py-2.5 text-sm">{facultyNames.get(a.faculty_id) ?? 'Faculty'} · {subjectNames.get(a.subject_id) ?? 'Subject'}<span className="ml-2 text-[#82908a]">{divisionNames.get(a.division_id) ?? 'Division'} · {yearNames.get(a.academic_year_id) ?? ''}</span></li>)}</ul></Card>
    </div>}
  </>
}
