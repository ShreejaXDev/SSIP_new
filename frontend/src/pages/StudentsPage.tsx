import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, PlusCircle, Power, ShieldCheck, Users } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Field, Notice, SelectField, primaryButton, secondaryButton } from '../components/FormBits'
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  FilterPanel,
  Modal,
  PageHeader,
  Pagination,
  SearchBar,
  StatusBadge,
  TablePageSkeleton,
  statusToneFor,
} from '../components/ui'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { DIRECTORY_STALE_MS, REFERENCE_STALE_MS, fetchGet, queryKeys } from '../services/queries'

type Division = { id: string; name: string; department_id: string; academic_year_id: string; semester_id: string }
type AcademicYear = { id: string; label: string }
type Semester = { id: string; number: number; name: string }
type Student = {
  id: string
  full_name: string
  enrollment_number: string
  roll_number: string
  division_id: string
  email: string | null
  contact_number: string | null
  date_of_birth: string | null
  profile_photo_url: string | null
  is_active: boolean
  face_enrollment_status: string
}

const PAGE_SIZE = 10

export default function StudentsPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [filterDivision, setFilterDivision] = useState('')
  const [filterYear, setFilterYear] = useState('')
  const [filterSemester, setFilterSemester] = useState('')
  const [page, setPage] = useState(1)
  const [message, setMessage] = useState('')
  const [mutationError, setMutationError] = useState('')
  const [busy, setBusy] = useState(false)

  const [createOpen, setCreateOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Student | null>(null)
  const [toggleTarget, setToggleTarget] = useState<Student | null>(null)
  const [consentTarget, setConsentTarget] = useState<{ student: Student; consentGiven: boolean } | null>(null)

  const studentsQuery = useQuery({
    queryKey: queryKeys.students(),
    queryFn: () => fetchGet<Student[]>('/students'),
    staleTime: DIRECTORY_STALE_MS,
  })
  const divisionsQuery = useQuery({
    queryKey: queryKeys.divisions,
    queryFn: () => fetchGet<Division[]>('/divisions'),
    staleTime: REFERENCE_STALE_MS,
  })
  const yearsQuery = useQuery({
    queryKey: queryKeys.academicYears,
    queryFn: () => fetchGet<AcademicYear[]>('/academic-years'),
    staleTime: REFERENCE_STALE_MS,
  })
  const semestersQuery = useQuery({
    queryKey: queryKeys.semesters,
    queryFn: () => fetchGet<Semester[]>('/semesters'),
    staleTime: REFERENCE_STALE_MS,
  })

  const students = studentsQuery.data ?? []
  const divisions = divisionsQuery.data ?? []
  const years = yearsQuery.data ?? []
  const semesters = semestersQuery.data ?? []
  const loading =
    (studentsQuery.isPending && !studentsQuery.data) ||
    (divisionsQuery.isPending && !divisionsQuery.data)
  const firstQueryError = studentsQuery.error || divisionsQuery.error || yearsQuery.error || semestersQuery.error
  const error = mutationError || (firstQueryError ? errorMessage(firstQueryError) : '')

  const divisionObjMap = useMemo(() => new Map(divisions.map((d) => [d.id, d])), [divisions])
  const divisionMap = useMemo(() => new Map(divisions.map((d) => [d.id, d.name])), [divisions])

  async function invalidateStudents() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['students'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.hodDashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.facultyDashboard }),
    ])
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students.filter((student) => {
      const division = divisionObjMap.get(student.division_id)
      if (filterDivision && student.division_id !== filterDivision) return false
      if (filterYear && division?.academic_year_id !== filterYear) return false
      if (filterSemester && division?.semester_id !== filterSemester) return false
      if (!q) return true
      return (
        student.full_name.toLowerCase().includes(q) ||
        student.enrollment_number.toLowerCase().includes(q) ||
        student.roll_number.toLowerCase().includes(q) ||
        (student.email ?? '').toLowerCase().includes(q)
      )
    })
  }, [students, divisionObjMap, search, filterDivision, filterYear, filterSemester])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setMutationError('')
    setBusy(true)
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form)) as Record<string, string>
    for (const key of ['email', 'contact_number', 'date_of_birth', 'profile_photo_url']) {
      if (!body[key]) delete body[key]
    }
    try {
      await api.post('/students', body)
      form.reset()
      setCreateOpen(false)
      setMessage('Student registered successfully.')
      await invalidateStudents()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function updateStudent(student: Student, event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMutationError('')
    setMessage('')
    setBusy(true)
    const body = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
    for (const key of ['email', 'contact_number', 'date_of_birth', 'profile_photo_url']) {
      if (!body[key]) delete body[key]
    }
    try {
      await api.patch(`/students/${student.id}`, body)
      setEditTarget(null)
      setMessage('Student record updated.')
      await invalidateStudents()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function confirmConsent() {
    if (!consentTarget) return
    setBusy(true)
    setMutationError('')
    setMessage('')
    try {
      const { data } = await api.post(`/students/${consentTarget.student.id}/face-consent`, {
        consent_given: consentTarget.consentGiven,
      })
      setMessage(
        data.enrollment_status === 'pending_model_enrollment'
          ? 'Consent recorded. Face enrollment remains pending the recognition pipeline.'
          : 'Consent withdrawal recorded.',
      )
      setConsentTarget(null)
      await invalidateStudents()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  async function confirmToggle() {
    if (!toggleTarget) return
    setBusy(true)
    setMutationError('')
    try {
      await api.patch(`/students/${toggleTarget.id}`, { is_active: !toggleTarget.is_active })
      setMessage(`Student ${toggleTarget.is_active ? 'deactivated' : 'reactivated'}.`)
      setToggleTarget(null)
      await invalidateStudents()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student Registry"
        eyebrowIcon={Users}
        title="Student Management"
        detail="Register students, manage division enrollments, and track biometric consent records."
        actions={
          <button
            type="button"
            onClick={() => {
              setMutationError('')
              setCreateOpen(true)
            }}
            disabled={!divisions.length}
            className={primaryButton}
          >
            <PlusCircle className="size-4" />
            Register Student
          </button>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}</Notice>}
      {!divisions.length && !loading && (
        <Notice>Create academic years, semesters, and divisions in Academic Structure before registering students.</Notice>
      )}

      <FilterPanel>
        <SearchBar
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder="Search by name, enrollment no, roll no…"
          className="min-w-[240px] flex-1"
        />
        <SelectField
          label="Academic year"
          value={filterYear}
          onChange={(e) => {
            setFilterYear(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-40"
        >
          <option value="">All years</option>
          {years.map((y) => (
            <option key={y.id} value={y.id}>
              {y.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Semester"
          value={filterSemester}
          onChange={(e) => {
            setFilterSemester(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-40"
        >
          <option value="">All semesters</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Division"
          value={filterDivision}
          onChange={(e) => {
            setFilterDivision(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-40"
        >
          <option value="">All divisions</option>
          {divisions.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </SelectField>
      </FilterPanel>

      {loading ? (
        <TablePageSkeleton rows={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No student records found"
          description="Try clearing your filters or register a new student."
          action={
            divisions.length > 0 && (
              <button type="button" onClick={() => setCreateOpen(true)} className={primaryButton}>
                <PlusCircle className="size-4" />
                Register Student
              </button>
            )
          }
        />
      ) : (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <DataTable
            minWidth="min-w-[920px]"
            headers={
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Roll / Enrollment</th>
                <th className="px-4 py-3">Division</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Face Consent</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            }
          >
            {paginated.map((student) => (
              <tr key={student.id} className="hover:bg-[#FAF9F6]">
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    {student.profile_photo_url ? (
                      <img loading="lazy" decoding="async" src={student.profile_photo_url} alt="" className="size-10 rounded-full object-cover" />
                    ) : (
                      <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FDF2F4] text-xs font-bold text-[#800020] border border-[#F8C8D1]">
                        {student.full_name.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="font-semibold text-[#1E293B]">{student.full_name}</p>
                      <p className="text-xs text-[#64748B]">{student.email || 'No email'}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5 text-xs">
                  <p className="font-bold text-[#1E293B]">Roll {student.roll_number}</p>
                  <p className="font-mono text-[#64748B]">{student.enrollment_number}</p>
                </td>
                <td className="px-4 py-3.5 text-xs font-semibold text-[#334155]">
                  Div {divisionMap.get(student.division_id) ?? '—'}
                </td>
                <td className="px-4 py-3.5 text-xs text-[#475569]">{student.contact_number || '—'}</td>
                <td className="px-4 py-3.5">
                  <StatusBadge tone={statusToneFor(student.face_enrollment_status)}>
                    {student.face_enrollment_status.replaceAll('_', ' ')}
                  </StatusBadge>
                </td>
                <td className="px-4 py-3.5">
                  <StatusBadge tone={student.is_active ? 'green' : 'red'} dot>
                    {student.is_active ? 'Active' : 'Inactive'}
                  </StatusBadge>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      title="Record / update consent"
                      onClick={() =>
                        setConsentTarget({
                          student,
                          consentGiven: student.face_enrollment_status !== 'consented_pending',
                        })
                      }
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
                    >
                      <ShieldCheck className="size-4" />
                    </button>
                    <button
                      type="button"
                      title="Edit student"
                      onClick={() => setEditTarget(student)}
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      title={student.is_active ? 'Deactivate' : 'Reactivate'}
                      onClick={() => setToggleTarget(student)}
                      className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Power className="size-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </DataTable>

          <Pagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </section>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register Student">
        <form onSubmit={register} className="space-y-4">
          <Field label="Full name" name="full_name" required maxLength={160} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Enrollment number" name="enrollment_number" required maxLength={60} />
            <Field label="Roll number" name="roll_number" required maxLength={30} />
          </div>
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
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Email" name="email" type="email" />
            <Field label="Contact number" name="contact_number" type="tel" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date of birth" name="date_of_birth" type="date" />
            <Field label="Profile photo URL" name="profile_photo_url" type="url" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={secondaryButton}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={primaryButton}>
              {busy ? 'Registering…' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!editTarget} onClose={() => setEditTarget(null)} title={`Edit ${editTarget?.full_name ?? 'Student'}`}>
        {editTarget && (
          <form onSubmit={(e) => void updateStudent(editTarget, e)} className="space-y-4">
            <Field label="Full name" name="full_name" required defaultValue={editTarget.full_name} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Enrollment number" name="enrollment_number" required defaultValue={editTarget.enrollment_number} />
              <Field label="Roll number" name="roll_number" required defaultValue={editTarget.roll_number} />
            </div>
            <SelectField label="Division" name="division_id" required defaultValue={editTarget.division_id}>
              {divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </SelectField>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Email" name="email" type="email" defaultValue={editTarget.email ?? ''} />
              <Field label="Contact number" name="contact_number" defaultValue={editTarget.contact_number ?? ''} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Date of birth" name="date_of_birth" type="date" defaultValue={editTarget.date_of_birth ?? ''} />
              <Field label="Profile photo URL" name="profile_photo_url" type="url" defaultValue={editTarget.profile_photo_url ?? ''} />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className={secondaryButton}>
                Cancel
              </button>
              <button type="submit" disabled={busy} className={primaryButton}>
                {busy ? 'Saving…' : 'Save Student'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmationDialog
        open={!!toggleTarget}
        onClose={() => setToggleTarget(null)}
        onConfirm={() => void confirmToggle()}
        busy={busy}
        title={toggleTarget?.is_active ? 'Deactivate Student' : 'Reactivate Student'}
        message={
          toggleTarget
            ? `Are you sure you want to ${toggleTarget.is_active ? 'deactivate' : 'reactivate'} ${toggleTarget.full_name}?`
            : ''
        }
        confirmLabel={toggleTarget?.is_active ? 'Deactivate' : 'Reactivate'}
        tone={toggleTarget?.is_active ? 'danger' : 'primary'}
      />

      <ConfirmationDialog
        open={!!consentTarget}
        onClose={() => setConsentTarget(null)}
        onConfirm={() => void confirmConsent()}
        busy={busy}
        title={consentTarget?.consentGiven ? 'Record Face Enrollment Consent' : 'Withdraw Consent'}
        message={
          consentTarget?.consentGiven
            ? `Record that consent was provided for ${consentTarget.student.full_name}'s future face enrollment? No image or embedding will be captured in this step.`
            : `Record that consent was declined or withdrawn for ${consentTarget?.student.full_name}?`
        }
        confirmLabel={consentTarget?.consentGiven ? 'Record Consent' : 'Withdraw Consent'}
        tone={consentTarget?.consentGiven ? 'primary' : 'danger'}
      />
    </div>
  )
}
