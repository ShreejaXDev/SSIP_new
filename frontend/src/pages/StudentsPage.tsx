import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Card, Field, Notice, PageTitle, SelectField, primaryButton, secondaryButton } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

type Division = { id: string; name: string; department_id: string; academic_year_id: string; semester_id: string }
type AcademicYear = { id: string; label: string }
type Semester = { id: string; number: number; name: string }
type Student = { id: string; full_name: string; enrollment_number: string; roll_number: string; division_id: string; email: string | null; contact_number: string | null; date_of_birth: string | null; profile_photo_url: string | null; is_active: boolean; face_enrollment_status: string }

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([])
  const [divisions, setDivisions] = useState<Division[]>([])
  const [filter, setFilter] = useState('')
  const [filterYear, setFilterYear] = useState('')
  const [filterSemester, setFilterSemester] = useState('')
  const [years, setYears] = useState<AcademicYear[]>([])
  const [semesters, setSemesters] = useState<Semester[]>([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [consented, setConsented] = useState<Record<string, boolean>>({})
  const divisionMap = useMemo(() => new Map(divisions.map((division) => [division.id, division.name])), [divisions])

  async function refresh() {
    setLoading(true); setError('')
    try {
      const [studentResult, divisionResult, yearResult, semesterResult] = await Promise.all([api.get<Student[]>('/students'), api.get<Division[]>('/divisions'), api.get<AcademicYear[]>('/academic-years'), api.get<Semester[]>('/semesters')])
      setStudents(studentResult.data); setDivisions(divisionResult.data); setYears(yearResult.data); setSemesters(semesterResult.data)
      setConsented(Object.fromEntries(studentResult.data.map((student) => [student.id, student.face_enrollment_status === 'consented_pending'])))
    } catch (reason) { setError(errorMessage(reason)) } finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [])

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(''); setError('')
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form)) as Record<string, string>
    for (const key of ['email', 'contact_number', 'date_of_birth', 'profile_photo_url']) if (!body[key]) delete body[key]
    try { await api.post('/students', body); form.reset(); setMessage('Student registered.'); await refresh() }
    catch (reason) { setError(errorMessage(reason)) }
  }

  async function recordConsent(student: Student, consentGiven: boolean) {
    const instruction = consentGiven
      ? `Record that consent was provided for ${student.full_name}'s future face enrollment? No image or embedding will be captured in this step.`
      : `Record that consent was declined or withdrawn for ${student.full_name}?`
    if (!window.confirm(instruction)) return
    setError(''); setMessage('')
    try {
      const { data } = await api.post(`/students/${student.id}/face-consent`, { consent_given: consentGiven })
      setConsented((current) => ({ ...current, [student.id]: data.consent_given }))
      setMessage(data.enrollment_status === 'pending_model_enrollment' ? 'Consent recorded. Face enrollment remains pending the Phase 6 recognition pipeline.' : 'Consent withdrawal recorded.')
      await refresh()
    } catch (reason) { setError(errorMessage(reason)) }
  }

  async function updateStudent(student: Student, event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setMessage('')
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form)) as Record<string, string>
    for (const key of ['email', 'contact_number', 'date_of_birth', 'profile_photo_url']) if (!body[key]) delete body[key]
    try { await api.patch(`/students/${student.id}`, body); setMessage('Student record updated.'); await refresh() }
    catch (reason) { setError(errorMessage(reason)) }
  }

  async function toggleStudent(student: Student) {
    const action = student.is_active ? 'deactivate' : 'reactivate'
    if (!window.confirm(`Are you sure you want to ${action} ${student.full_name}?`)) return
    try { await api.patch(`/students/${student.id}`, { is_active: !student.is_active }); setMessage(`Student ${action}d.`); await refresh() }
    catch (reason) { setError(errorMessage(reason)) }
  }

  const visible = students.filter((student) => {
    const division = divisions.find((item) => item.id === student.division_id)
    return (!filter || student.division_id === filter) && (!filterYear || division?.academic_year_id === filterYear) && (!filterSemester || division?.semester_id === filterSemester)
  })
  return <>
    <PageTitle title="Student management" detail="Register students and maintain division records. Biometric enrollment requires consent." />
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(350px,.72fr)]">
      <Card>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><h2 className="font-semibold">Students <span className="ml-1 text-sm font-normal text-[#64748B]">{visible.length}</span></h2><div className="grid gap-2 sm:grid-cols-3"><SelectField aria-label="Filter by year" label="Academic year" value={filterYear} onChange={(event) => setFilterYear(event.target.value)}><option value="">All years</option>{years.map((year) => <option key={year.id} value={year.id}>{year.label}</option>)}</SelectField><SelectField aria-label="Filter by semester" label="Semester" value={filterSemester} onChange={(event) => setFilterSemester(event.target.value)}><option value="">All semesters</option>{semesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.name}</option>)}</SelectField><SelectField aria-label="Filter by division" label="Division" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">All divisions</option>{divisions.map((division) => <option key={division.id} value={division.id}>{division.name}</option>)}</SelectField></div></div>
        {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}{message && <div className="mb-4"><Notice tone="success">{message}</Notice></div>}
        {loading ? <p className="text-sm text-[#64748B]">Loading students…</p> : visible.length === 0 ? <p className="text-sm text-[#64748B]">No student records in this view.</p> : <div className="space-y-3">{visible.map((student) => <article key={student.id} className="rounded-xl border border-[#e4e9e5] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3">{student.profile_photo_url ? <img src={student.profile_photo_url} alt="" className="size-11 rounded-full object-cover" /> : <div className="grid size-11 place-items-center rounded-full bg-[#FDF2F4] text-sm font-semibold text-[#800020]">{student.full_name.slice(0, 1).toUpperCase()}</div>}<div><h3 className="font-medium">{student.full_name}</h3><p className="mt-1 text-xs text-[#64748B]">Roll {student.roll_number} · {student.enrollment_number} · Division {divisionMap.get(student.division_id) ?? '—'}</p></div></div><span className={`rounded-full px-2.5 py-1 text-xs ${student.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-stone-100 text-stone-600'}`}>{student.is_active ? 'Active' : 'Inactive'}</span></div><div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3"><p className="text-xs text-[#64748B]">Face enrollment: {student.face_enrollment_status === 'enrolled' ? 'Enrolled' : student.face_enrollment_status === 'consented_pending' || consented[student.id] ? 'Consent recorded · awaiting model' : student.face_enrollment_status === 'consent_declined' ? 'Consent withdrawn' : 'Not enrolled'}</p><div className="flex flex-wrap gap-2"><button className={secondaryButton} onClick={() => void recordConsent(student, true)}>Record consent</button>{(consented[student.id] || student.face_enrollment_status === 'consented_pending') && <button className={secondaryButton} onClick={() => void recordConsent(student, false)}>Withdraw</button>}<button className="px-2 py-2 text-sm font-medium text-[#800020]" onClick={() => void toggleStudent(student)}>{student.is_active ? 'Deactivate' : 'Reactivate'}</button></div></div><details className="group mt-2"><summary className="cursor-pointer py-2 text-sm font-medium text-[#800020]">View / edit student record</summary><form onSubmit={(event) => void updateStudent(student, event)} className="grid gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2"><Field label="Full name" name="full_name" required defaultValue={student.full_name} /><Field label="Enrollment number" name="enrollment_number" required defaultValue={student.enrollment_number} /><Field label="Roll number" name="roll_number" required defaultValue={student.roll_number} /><SelectField label="Division" name="division_id" required defaultValue={student.division_id}>{divisions.map((division) => <option key={division.id} value={division.id}>{division.name}</option>)}</SelectField><Field label="Email" name="email" type="email" defaultValue={student.email ?? ''} /><Field label="Contact number" name="contact_number" defaultValue={student.contact_number ?? ''} /><Field label="Date of birth" name="date_of_birth" type="date" defaultValue={student.date_of_birth ?? ''} /><Field label="Profile photo URL" name="profile_photo_url" type="url" defaultValue={student.profile_photo_url ?? ''} /><button className={`${primaryButton} sm:col-span-2`}>Save student record</button></form></details></article>)}</div>}
      </Card>
      <Card>
        <h2 className="mb-1 font-semibold">Register student</h2><p className="mb-5 text-sm text-[#78867f]">Student enrollment numbers and roll numbers must be unique within the required scope.</p>
        <form onSubmit={register} className="space-y-4">
          <Field label="Full name" name="full_name" required maxLength={160} />
          <Field label="Enrollment number" name="enrollment_number" required maxLength={60} />
          <div className="grid grid-cols-2 gap-3"><Field label="Roll number" name="roll_number" required maxLength={30} /><SelectField label="Division" name="division_id" required defaultValue=""><option value="" disabled>Select division</option>{divisions.map((division) => <option key={division.id} value={division.id}>{division.name}</option>)}</SelectField></div>
          <Field label="Email" name="email" type="email" />
          <div className="grid grid-cols-2 gap-3"><Field label="Contact number" name="contact_number" type="tel" /><Field label="Date of birth" name="date_of_birth" type="date" /></div>
          <Field label="Profile photo URL" name="profile_photo_url" type="url" />
          <button className={primaryButton} disabled={!divisions.length}>Register student</button>
          {!divisions.length && <p className="text-sm text-amber-800">Create academic years, semesters, and divisions first.</p>}
        </form>
        <div className="mt-5"><Notice>For privacy, this phase records consent only. Camera capture, face detection, and encrypted embedding enrollment will be enabled with the evaluated recognition pipeline.</Notice></div>
      </Card>
    </div>
  </>
}
