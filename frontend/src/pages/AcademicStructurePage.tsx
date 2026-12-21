import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Building2, Calendar, GraduationCap, Layers, ListOrdered } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Card, Field, Notice, SelectField, primaryButton } from '../components/FormBits'
import { CardGridSkeleton, DataTable, EmptyState, PageHeader, StatusBadge } from '../components/ui'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { DIRECTORY_STALE_MS, REFERENCE_STALE_MS, fetchGet, queryKeys } from '../services/queries'

type Department = { id: string; code: string; name: string }
type Year = { id: string; label: string; starts_on: string; ends_on: string; is_current: boolean }
type Semester = { id: string; number: number; name: string }
type Division = { id: string; name: string; department_id: string; academic_year_id: string; semester_id: string }
type Subject = { id: string; code: string; name: string; department_id: string }
type Faculty = { id: string; full_name: string; employee_id: string }
type Assignment = { id: string; faculty_id: string; subject_id: string; division_id: string; academic_year_id: string }

type TabId = 'departments' | 'years' | 'semesters' | 'divisions' | 'subjects' | 'assignments'

const ENDPOINT_KEY_MAP: Record<string, readonly unknown[]> = {
  '/departments': queryKeys.departments,
  '/academic-years': queryKeys.academicYears,
  '/semesters': queryKeys.semesters,
  '/divisions': queryKeys.divisions,
  '/subjects': queryKeys.subjects,
  '/faculty-assignments': queryKeys.facultyAssignments,
}

export default function AcademicStructurePage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<TabId>('departments')
  const [notice, setNotice] = useState('')
  const [mutationError, setMutationError] = useState('')

  const deptQ = useQuery({ queryKey: queryKeys.departments, queryFn: () => fetchGet<Department[]>('/departments'), staleTime: REFERENCE_STALE_MS })
  const yearQ = useQuery({ queryKey: queryKeys.academicYears, queryFn: () => fetchGet<Year[]>('/academic-years'), staleTime: REFERENCE_STALE_MS })
  const semQ = useQuery({ queryKey: queryKeys.semesters, queryFn: () => fetchGet<Semester[]>('/semesters'), staleTime: REFERENCE_STALE_MS })
  const divQ = useQuery({ queryKey: queryKeys.divisions, queryFn: () => fetchGet<Division[]>('/divisions'), staleTime: REFERENCE_STALE_MS })
  const subjQ = useQuery({ queryKey: queryKeys.subjects, queryFn: () => fetchGet<Subject[]>('/subjects'), staleTime: REFERENCE_STALE_MS })
  const facQ = useQuery({ queryKey: queryKeys.adminFaculty, queryFn: () => fetchGet<Faculty[]>('/admin/faculty'), staleTime: DIRECTORY_STALE_MS })
  const assignQ = useQuery({ queryKey: queryKeys.facultyAssignments, queryFn: () => fetchGet<Assignment[]>('/faculty-assignments'), staleTime: DIRECTORY_STALE_MS })

  const departments = deptQ.data ?? []
  const years = yearQ.data ?? []
  const semesters = semQ.data ?? []
  const divisions = divQ.data ?? []
  const subjects = subjQ.data ?? []
  const faculty = facQ.data ?? []
  const assignments = assignQ.data ?? []

  const loading =
    (deptQ.isPending && !deptQ.data) ||
    (yearQ.isPending && !yearQ.data) ||
    (semQ.isPending && !semQ.data) ||
    (divQ.isPending && !divQ.data) ||
    (subjQ.isPending && !subjQ.data)
  const firstErr = deptQ.error || yearQ.error || semQ.error || divQ.error || subjQ.error || facQ.error || assignQ.error
  const error = mutationError || (firstErr ? errorMessage(firstErr) : '')

  async function create(
    event: FormEvent<HTMLFormElement>,
    endpoint: string,
    transform?: (value: Record<string, FormDataEntryValue>) => Record<string, unknown>,
  ) {
    event.preventDefault()
    setNotice('')
    setMutationError('')
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    const body = transform ? transform(values) : values
    try {
      await api.post(endpoint, body)
      form.reset()
      setNotice('Academic record created successfully.')
      const targetKey = ENDPOINT_KEY_MAP[endpoint]
      await Promise.all([
        targetKey ? queryClient.invalidateQueries({ queryKey: targetKey }) : Promise.resolve(),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.hodDashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.hodFaculty }),
      ])
    } catch (reason) {
      setMutationError(errorMessage(reason))
    }
  }

  const departmentNames = useMemo(() => new Map(departments.map((d) => [d.id, `${d.code} · ${d.name}`])), [departments])
  const facultyNames = useMemo(() => new Map(faculty.map((f) => [f.id, f.full_name])), [faculty])
  const subjectNames = useMemo(() => new Map(subjects.map((s) => [s.id, `${s.code} · ${s.name}`])), [subjects])
  const divisionNames = useMemo(() => new Map(divisions.map((d) => [d.id, d.name])), [divisions])
  const yearNames = useMemo(() => new Map(years.map((y) => [y.id, y.label])), [years])
  const semesterNames = useMemo(() => new Map(semesters.map((s) => [s.id, s.name])), [semesters])

  const tabs: { id: TabId; label: string; count: number; icon: typeof Building2 }[] = [
    { id: 'departments', label: 'Departments', count: departments.length, icon: Building2 },
    { id: 'years', label: 'Academic Years', count: years.length, icon: Calendar },
    { id: 'semesters', label: 'Semesters', count: semesters.length, icon: ListOrdered },
    { id: 'divisions', label: 'Divisions', count: divisions.length, icon: Layers },
    { id: 'subjects', label: 'Subjects', count: subjects.length, icon: BookOpen },
    { id: 'assignments', label: 'Faculty Assignments', count: assignments.length, icon: GraduationCap },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Institution Configuration"
        eyebrowIcon={Building2}
        title="Academic Structure"
        detail="Configure departments, academic years, semesters, divisions, subjects, and faculty teaching assignments."
      />

      {error && <Notice tone="error">{error}</Notice>}
      {notice && <Notice tone="success">{notice}</Notice>}

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tabs.map((t) => {
          const Icon = t.icon
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                active
                  ? 'border-[#800020] bg-[#FDF2F4] ring-2 ring-[#F8C8D1]'
                  : 'border-[#E2E8F0] bg-white hover:border-[#F8C8D1] hover:bg-[#FAF9F6]'
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`size-4 ${active ? 'text-[#800020]' : 'text-[#64748B]'}`} />
                <span className="text-lg font-extrabold text-[#1E293B]">{t.count}</span>
              </div>
              <p className={`mt-2 text-xs font-bold ${active ? 'text-[#800020]' : 'text-[#475569]'}`}>{t.label}</p>
            </button>
          )
        })}
      </div>

      {loading ? (
        <CardGridSkeleton cards={2} />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <Card>
            {tab === 'departments' && (
              <>
                <h2 className="mb-1 text-base font-bold text-[#1E293B]">Add Department</h2>
                <p className="mb-4 text-xs text-[#64748B]">Register a new academic department.</p>
                <form className="space-y-4" onSubmit={(e) => void create(e, '/departments')}>
                  <Field label="Department code" name="code" placeholder="CE" required maxLength={20} />
                  <Field label="Department name" name="name" placeholder="Computer Engineering" required maxLength={120} />
                  <button className={`${primaryButton} w-full`}>Add Department</button>
                </form>
              </>
            )}

            {tab === 'years' && (
              <>
                <h2 className="mb-1 text-base font-bold text-[#1E293B]">Add Academic Year</h2>
                <p className="mb-4 text-xs text-[#64748B]">Define academic session boundaries.</p>
                <form
                  className="space-y-4"
                  onSubmit={(e) =>
                    void create(e, '/academic-years', (v) => ({
                      label: v.label,
                      starts_on: v.starts_on,
                      ends_on: v.ends_on,
                      is_current: v.is_current === 'on',
                    }))
                  }
                >
                  <Field label="Label" name="label" placeholder="2026–27" required />
                  <Field label="Starts on" name="starts_on" type="date" required />
                  <Field label="Ends on" name="ends_on" type="date" required />
                  <label className="flex items-center gap-2 text-sm font-medium text-[#334155]">
                    <input name="is_current" type="checkbox" className="accent-[#800020]" /> Set as current year
                  </label>
                  <button className={`${primaryButton} w-full`}>Add Academic Year</button>
                </form>
              </>
            )}

            {tab === 'semesters' && (
              <>
                <h2 className="mb-1 text-base font-bold text-[#1E293B]">Add Semester</h2>
                <p className="mb-4 text-xs text-[#64748B]">Configure semester numbers and labels.</p>
                <form
                  className="space-y-4"
                  onSubmit={(e) =>
                    void create(e, '/semesters', (v) => ({ number: Number(v.number), name: v.name }))
                  }
                >
                  <Field label="Semester number" name="number" type="number" min={1} max={12} required />
                  <Field label="Semester name" name="name" placeholder="Semester 1" required />
                  <button className={`${primaryButton} w-full`}>Add Semester</button>
                </form>
              </>
            )}

            {tab === 'divisions' && (
              <>
                <h2 className="mb-1 text-base font-bold text-[#1E293B]">Add Division</h2>
                <p className="mb-4 text-xs text-[#64748B]">Link a division to department, year, and semester.</p>
                <form className="space-y-4" onSubmit={(e) => void create(e, '/divisions')}>
                  <SelectField label="Department" name="department_id" required defaultValue="">
                    <option value="" disabled>
                      Select department
                    </option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} · {d.name}
                      </option>
                    ))}
                  </SelectField>
                  <Field label="Division name" name="name" placeholder="A" required />
                  <SelectField label="Academic year" name="academic_year_id" required defaultValue="">
                    <option value="" disabled>
                      Select year
                    </option>
                    {years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.label}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField label="Semester" name="semester_id" required defaultValue="">
                    <option value="" disabled>
                      Select semester
                    </option>
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </SelectField>
                  <button className={`${primaryButton} w-full`}>Add Division</button>
                </form>
              </>
            )}

            {tab === 'subjects' && (
              <>
                <h2 className="mb-1 text-base font-bold text-[#1E293B]">Add Subject</h2>
                <p className="mb-4 text-xs text-[#64748B]">Create a course subject under a department.</p>
                <form className="space-y-4" onSubmit={(e) => void create(e, '/subjects')}>
                  <SelectField label="Department" name="department_id" required defaultValue="">
                    <option value="" disabled>
                      Select department
                    </option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} · {d.name}
                      </option>
                    ))}
                  </SelectField>
                  <Field label="Subject code" name="code" placeholder="CE301" required />
                  <Field label="Subject name" name="name" placeholder="Database Management Systems" required />
                  <button className={`${primaryButton} w-full`}>Add Subject</button>
                </form>
              </>
            )}

            {tab === 'assignments' && (
              <>
                <h2 className="mb-1 text-base font-bold text-[#1E293B]">Assign Faculty</h2>
                <p className="mb-4 text-xs text-[#64748B]">Link faculty to a subject, division, and year.</p>
                <form className="space-y-4" onSubmit={(e) => void create(e, '/faculty-assignments')}>
                  <SelectField label="Faculty" name="faculty_id" required defaultValue="">
                    <option value="" disabled>
                      Select faculty
                    </option>
                    {faculty.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.full_name} · {f.employee_id}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField label="Subject" name="subject_id" required defaultValue="">
                    <option value="" disabled>
                      Select subject
                    </option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} · {s.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField label="Division" name="division_id" required defaultValue="">
                    <option value="" disabled>
                      Select division
                    </option>
                    {divisions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField label="Academic year" name="academic_year_id" required defaultValue="">
                    <option value="" disabled>
                      Select year
                    </option>
                    {years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.label}
                      </option>
                    ))}
                  </SelectField>
                  <button className={`${primaryButton} w-full`}>Assign Faculty</button>
                </form>
              </>
            )}
          </Card>

          <Card>
            {tab === 'departments' && (
              <>
                <h2 className="mb-4 text-base font-bold text-[#1E293B]">Registered Departments</h2>
                {departments.length === 0 ? (
                  <EmptyState title="No departments yet" description="Add your first department using the form." />
                ) : (
                  <DataTable
                    minWidth="min-w-[420px]"
                    headers={
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Department Name</th>
                      </tr>
                    }
                  >
                    {departments.map((d) => (
                      <tr key={d.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-4 py-3">
                          <StatusBadge tone="maroon">{d.code}</StatusBadge>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#1E293B]">{d.name}</td>
                      </tr>
                    ))}
                  </DataTable>
                )}
              </>
            )}

            {tab === 'years' && (
              <>
                <h2 className="mb-4 text-base font-bold text-[#1E293B]">Academic Years</h2>
                {years.length === 0 ? (
                  <EmptyState title="No academic years yet" description="Add an academic year using the form." />
                ) : (
                  <DataTable
                    minWidth="min-w-[460px]"
                    headers={
                      <tr>
                        <th className="px-4 py-3">Label</th>
                        <th className="px-4 py-3">Duration</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    }
                  >
                    {years.map((y) => (
                      <tr key={y.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-4 py-3 font-semibold text-[#1E293B]">{y.label}</td>
                        <td className="px-4 py-3 text-xs text-[#64748B]">
                          {y.starts_on} → {y.ends_on}
                        </td>
                        <td className="px-4 py-3">
                          {y.is_current ? <StatusBadge tone="green">Current</StatusBadge> : <StatusBadge>Archived</StatusBadge>}
                        </td>
                      </tr>
                    ))}
                  </DataTable>
                )}
              </>
            )}

            {tab === 'semesters' && (
              <>
                <h2 className="mb-4 text-base font-bold text-[#1E293B]">Semesters</h2>
                {semesters.length === 0 ? (
                  <EmptyState title="No semesters yet" description="Add a semester using the form." />
                ) : (
                  <DataTable
                    minWidth="min-w-[360px]"
                    headers={
                      <tr>
                        <th className="px-4 py-3">Number</th>
                        <th className="px-4 py-3">Name</th>
                      </tr>
                    }
                  >
                    {semesters.map((s) => (
                      <tr key={s.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-4 py-3 font-mono font-bold text-[#800020]">{s.number}</td>
                        <td className="px-4 py-3 font-semibold text-[#1E293B]">{s.name}</td>
                      </tr>
                    ))}
                  </DataTable>
                )}
              </>
            )}

            {tab === 'divisions' && (
              <>
                <h2 className="mb-4 text-base font-bold text-[#1E293B]">Divisions</h2>
                {divisions.length === 0 ? (
                  <EmptyState title="No divisions yet" description="Add a division using the form." />
                ) : (
                  <DataTable
                    minWidth="min-w-[520px]"
                    headers={
                      <tr>
                        <th className="px-4 py-3">Division</th>
                        <th className="px-4 py-3">Department</th>
                        <th className="px-4 py-3">Academic Year</th>
                        <th className="px-4 py-3">Semester</th>
                      </tr>
                    }
                  >
                    {divisions.map((d) => (
                      <tr key={d.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-4 py-3 font-bold text-[#1E293B]">Division {d.name}</td>
                        <td className="px-4 py-3 text-xs text-[#475569]">{departmentNames.get(d.department_id) ?? '—'}</td>
                        <td className="px-4 py-3 text-xs text-[#475569]">{yearNames.get(d.academic_year_id) ?? '—'}</td>
                        <td className="px-4 py-3 text-xs text-[#475569]">{semesterNames.get(d.semester_id) ?? '—'}</td>
                      </tr>
                    ))}
                  </DataTable>
                )}
              </>
            )}

            {tab === 'subjects' && (
              <>
                <h2 className="mb-4 text-base font-bold text-[#1E293B]">Subjects</h2>
                {subjects.length === 0 ? (
                  <EmptyState title="No subjects yet" description="Add a subject using the form." />
                ) : (
                  <DataTable
                    minWidth="min-w-[500px]"
                    headers={
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Subject Name</th>
                        <th className="px-4 py-3">Department</th>
                      </tr>
                    }
                  >
                    {subjects.map((s) => (
                      <tr key={s.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[#800020]">{s.code}</td>
                        <td className="px-4 py-3 font-semibold text-[#1E293B]">{s.name}</td>
                        <td className="px-4 py-3 text-xs text-[#475569]">{departmentNames.get(s.department_id) ?? '—'}</td>
                      </tr>
                    ))}
                  </DataTable>
                )}
              </>
            )}

            {tab === 'assignments' && (
              <>
                <h2 className="mb-4 text-base font-bold text-[#1E293B]">Faculty Teaching Assignments</h2>
                {assignments.length === 0 ? (
                  <EmptyState title="No assignments yet" description="Assign a faculty member to a subject and division." />
                ) : (
                  <DataTable
                    minWidth="min-w-[560px]"
                    headers={
                      <tr>
                        <th className="px-4 py-3">Faculty</th>
                        <th className="px-4 py-3">Subject</th>
                        <th className="px-4 py-3">Division</th>
                        <th className="px-4 py-3">Year</th>
                      </tr>
                    }
                  >
                    {assignments.map((a) => (
                      <tr key={a.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-4 py-3 font-semibold text-[#1E293B]">
                          {facultyNames.get(a.faculty_id) ?? 'Faculty'}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#475569]">{subjectNames.get(a.subject_id) ?? '—'}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#334155]">
                          Div {divisionNames.get(a.division_id) ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#64748B]">{yearNames.get(a.academic_year_id) ?? '—'}</td>
                      </tr>
                    ))}
                  </DataTable>
                )}
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}
