import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  Pencil,
  PlusCircle,
  Power,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import FaceEnrollmentPanel, { type CapturedFaceSample } from '../components/FaceEnrollmentPanel'
import { Field, Notice, SelectField, primaryButton, secondaryButton } from '../components/FormBits'
import {
  ConfirmationDialog,
  DataTable,
  EmptyState,
  FilterPanel,
  FormSection,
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

type Department = { id: string; code: string; name: string }
type Division = { id: string; name: string; department_id: string; academic_year_id: string; semester_id: string }
type Batch = { id: string; division_id: string; name: string }
type AcademicYear = { id: string; label: string; is_current?: boolean }
type Semester = { id: string; number: number; name: string }
type Student = {
  id: string
  full_name: string
  enrollment_number: string
  roll_number: string
  division_id: string
  division_name?: string | null
  batch_id?: string | null
  batch_name?: string | null
  department_id?: string | null
  department_code?: string | null
  department_name?: string | null
  academic_year_id?: string | null
  academic_year_label?: string | null
  semester_id?: string | null
  semester_number?: number | null
  semester_name?: string | null
  email: string | null
  contact_number: string | null
  date_of_birth: string | null
  profile_photo_url: string | null
  is_active: boolean
  face_enrollment_status: string
  consent_given?: boolean | null
  consent_recorded_at?: string | null
  face_enrolled_at?: string | null
  face_sample_count?: number | null
  face_quality_score?: number | null
  face_model_version?: string | null
}

type RegistrationForm = {
  full_name: string
  enrollment_number: string
  roll_number: string
  email: string
  contact_number: string
  date_of_birth: string
  profile_photo_url: string
  department_id: string
  academic_year_id: string
  semester_id: string
  division_id: string
  batch_id: string
}

const PAGE_SIZE = 10

const EMPTY_FORM: RegistrationForm = {
  full_name: '',
  enrollment_number: '',
  roll_number: '',
  email: '',
  contact_number: '',
  date_of_birth: '',
  profile_photo_url: '',
  department_id: '',
  academic_year_id: '',
  semester_id: '',
  division_id: '',
  batch_id: '',
}

function faceStatusLabel(status: string): string {
  switch (status) {
    case 'enrolled':
      return 'Enrolled'
    case 'consented_pending':
      return 'Pending'
    case 'failed':
      return 'Failed'
    case 're_enrollment_required':
      return 'Re-enrollment required'
    case 'consent_declined':
      return 'Consent declined'
    default:
      return 'Not enrolled'
  }
}

export default function StudentsPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [filterDept, setFilterDept] = useState('')
  const [filterDivision, setFilterDivision] = useState('')
  const [filterYear, setFilterYear] = useState('')
  const [filterSemester, setFilterSemester] = useState('')
  const [filterBatch, setFilterBatch] = useState('')
  const [filterFaceStatus, setFilterFaceStatus] = useState('')
  const [page, setPage] = useState(1)
  const [message, setMessage] = useState('')
  const [mutationError, setMutationError] = useState('')
  const [busy, setBusy] = useState(false)

  // Two-step registration modal state
  const [createOpen, setCreateOpen] = useState(false)
  const [regStep, setRegStep] = useState<1 | 2>(1)
  const [regForm, setRegForm] = useState<RegistrationForm>(EMPTY_FORM)
  const [regError, setRegError] = useState('')
  const [regSamples, setRegSamples] = useState<CapturedFaceSample[]>([])
  const [regConsent, setRegConsent] = useState(false)
  const [createdStudentId, setCreatedStudentId] = useState<string | null>(null)
  const [regEnrollFailed, setRegEnrollFailed] = useState(false)

  // Student action modals
  const [viewTarget, setViewTarget] = useState<Student | null>(null)
  const [editTarget, setEditTarget] = useState<Student | null>(null)
  const [editForm, setEditForm] = useState<RegistrationForm>(EMPTY_FORM)
  const [faceModalTarget, setFaceModalTarget] = useState<Student | null>(null)
  const [faceModalSamples, setFaceModalSamples] = useState<CapturedFaceSample[]>([])
  const [faceModalConsent, setFaceModalConsent] = useState(true)
  const [faceModalError, setFaceModalError] = useState('')
  const [deleteFaceTarget, setDeleteFaceTarget] = useState<Student | null>(null)
  const [toggleTarget, setToggleTarget] = useState<Student | null>(null)

  const studentsQuery = useQuery({
    queryKey: queryKeys.students(),
    queryFn: () => fetchGet<Student[]>('/students'),
    staleTime: DIRECTORY_STALE_MS,
  })
  const departmentsQuery = useQuery({
    queryKey: queryKeys.departments,
    queryFn: () => fetchGet<Department[]>('/departments'),
    staleTime: REFERENCE_STALE_MS,
  })
  const divisionsQuery = useQuery({
    queryKey: queryKeys.divisions,
    queryFn: () => fetchGet<Division[]>('/divisions'),
    staleTime: REFERENCE_STALE_MS,
  })
  const batchesQuery = useQuery({
    queryKey: queryKeys.batches,
    queryFn: () => fetchGet<Batch[]>('/batches'),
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
  const departments = departmentsQuery.data ?? []
  const divisions = divisionsQuery.data ?? []
  const batches = batchesQuery.data ?? []
  const years = yearsQuery.data ?? []
  const semesters = semestersQuery.data ?? []

  const loading =
    (studentsQuery.isPending && !studentsQuery.data) ||
    (divisionsQuery.isPending && !divisionsQuery.data)
  const firstQueryError =
    studentsQuery.error ||
    departmentsQuery.error ||
    divisionsQuery.error ||
    batchesQuery.error ||
    yearsQuery.error ||
    semestersQuery.error
  const error = mutationError || (firstQueryError ? errorMessage(firstQueryError) : '')

  const departmentMap = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments])
  const divisionObjMap = useMemo(() => new Map(divisions.map((d) => [d.id, d])), [divisions])
  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches])
  const yearMap = useMemo(() => new Map(years.map((y) => [y.id, y])), [years])
  const semesterMap = useMemo(() => new Map(semesters.map((s) => [s.id, s])), [semesters])

  async function invalidateStudents() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['students'] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.hodDashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.facultyDashboard }),
    ])
  }

  function buildInitialRegForm(): RegistrationForm {
    const defaultDept = departments.length === 1 ? departments[0].id : ''
    const currentYear = years.find((y) => y.is_current) ?? years[0]
    const defaultYear = currentYear?.id ?? ''
    const defaultSem = semesters.length === 1 ? semesters[0].id : ''
    const matchingDivs = divisions.filter(
      (d) =>
        (!defaultDept || d.department_id === defaultDept) &&
        (!defaultYear || d.academic_year_id === defaultYear) &&
        (!defaultSem || d.semester_id === defaultSem),
    )
    const defaultDiv = matchingDivs.length === 1 ? matchingDivs[0].id : ''
    return {
      ...EMPTY_FORM,
      department_id: defaultDept,
      academic_year_id: defaultYear,
      semester_id: defaultSem,
      division_id: defaultDiv,
      batch_id: '',
    }
  }

  function openRegistrationModal() {
    setMutationError('')
    setRegError('')
    setRegStep(1)
    setRegSamples([])
    setRegConsent(false)
    setCreatedStudentId(null)
    setRegEnrollFailed(false)
    setRegForm(buildInitialRegForm())
    setCreateOpen(true)
  }

  function closeRegistrationModal() {
    setCreateOpen(false)
    setRegError('')
    if (searchParams.get('register')) {
      const next = new URLSearchParams(searchParams)
      next.delete('register')
      setSearchParams(next, { replace: true })
    }
  }

  useEffect(() => {
    if (searchParams.get('register') === '1' && !createOpen && !loading) {
      openRegistrationModal()
    }
  }, [searchParams, loading])

  const regAvailableDivisions = useMemo(
    () =>
      divisions.filter(
        (d) =>
          (!regForm.department_id || d.department_id === regForm.department_id) &&
          (!regForm.academic_year_id || d.academic_year_id === regForm.academic_year_id) &&
          (!regForm.semester_id || d.semester_id === regForm.semester_id),
      ),
    [divisions, regForm.department_id, regForm.academic_year_id, regForm.semester_id],
  )

  const regAvailableBatches = useMemo(
    () => batches.filter((b) => b.division_id === regForm.division_id),
    [batches, regForm.division_id],
  )

  const editAvailableDivisions = useMemo(
    () =>
      divisions.filter(
        (d) =>
          (!editForm.department_id || d.department_id === editForm.department_id) &&
          (!editForm.academic_year_id || d.academic_year_id === editForm.academic_year_id) &&
          (!editForm.semester_id || d.semester_id === editForm.semester_id),
      ),
    [divisions, editForm.department_id, editForm.academic_year_id, editForm.semester_id],
  )

  const editAvailableBatches = useMemo(
    () => batches.filter((b) => b.division_id === editForm.division_id),
    [batches, editForm.division_id],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students.filter((student) => {
      const division = divisionObjMap.get(student.division_id)
      const deptId = student.department_id ?? division?.department_id ?? ''
      const yearId = student.academic_year_id ?? division?.academic_year_id ?? ''
      const semId = student.semester_id ?? division?.semester_id ?? ''
      if (filterDept && deptId !== filterDept) return false
      if (filterDivision && student.division_id !== filterDivision) return false
      if (filterYear && yearId !== filterYear) return false
      if (filterSemester && semId !== filterSemester) return false
      if (filterBatch && student.batch_id !== filterBatch) return false
      if (filterFaceStatus && student.face_enrollment_status !== filterFaceStatus) return false
      if (!q) return true
      return (
        student.full_name.toLowerCase().includes(q) ||
        student.enrollment_number.toLowerCase().includes(q) ||
        student.roll_number.toLowerCase().includes(q) ||
        (student.email ?? '').toLowerCase().includes(q)
      )
    })
  }, [
    students,
    divisionObjMap,
    search,
    filterDept,
    filterDivision,
    filterYear,
    filterSemester,
    filterBatch,
    filterFaceStatus,
  ])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function validateStep1(): string | null {
    if (!regForm.full_name.trim()) return 'Full name is required.'
    if (!regForm.enrollment_number.trim()) return 'Enrollment number / Student ID is required.'
    if (!regForm.roll_number.trim()) return 'Roll number is required.'
    if (!regForm.department_id) return 'Please select a department.'
    if (!regForm.academic_year_id) return 'Please select an academic year.'
    if (!regForm.semester_id) return 'Please select a semester.'
    if (!regForm.division_id) return 'Please select a division.'
    if (regAvailableBatches.length > 0 && !regForm.batch_id) return 'Please select a batch for this division.'
    return null
  }

  function proceedToFaceStep(event: FormEvent) {
    event.preventDefault()
    const issue = validateStep1()
    if (issue) {
      setRegError(issue)
      return
    }
    setRegError('')
    setRegStep(2)
  }

  async function ensureStudentCreated(consentOverride?: boolean): Promise<string> {
    if (createdStudentId) return createdStudentId
    const body: Record<string, unknown> = {
      full_name: regForm.full_name.trim(),
      enrollment_number: regForm.enrollment_number.trim(),
      roll_number: regForm.roll_number.trim(),
      division_id: regForm.division_id,
      batch_id: regForm.batch_id || null,
      email: regForm.email.trim() || null,
      contact_number: regForm.contact_number.trim() || null,
      date_of_birth: regForm.date_of_birth || null,
      profile_photo_url: regForm.profile_photo_url.trim() || null,
      consent_given: consentOverride ?? null,
    }
    const { data } = await api.post<Student>('/students', body)
    setCreatedStudentId(data.id)
    return data.id
  }

  async function completeWithFaceEnrollment() {
    setRegError('')
    const issue = validateStep1()
    if (issue) {
      setRegError(issue)
      setRegStep(1)
      return
    }
    if (!regConsent) {
      setRegError('Confirm biometric consent before completing face enrollment.')
      return
    }
    if (regSamples.length === 0) {
      setRegError('Capture at least one valid face sample before submitting.')
      return
    }
    setBusy(true)
    try {
      const studentId = await ensureStudentCreated(true)
      await api.post(`/students/${studentId}/face-enroll`, {
        consent_given: true,
        frames: regSamples.map((s) => s.dataUrl),
      })
      await invalidateStudents()
      setMessage(`Student ${regForm.full_name.trim()} registered and face enrolled successfully.`)
      closeRegistrationModal()
    } catch (reason) {
      setRegEnrollFailed(true)
      setRegError(errorMessage(reason))
      await invalidateStudents()
    } finally {
      setBusy(false)
    }
  }

  async function saveWithoutFaceEnrollment() {
    setRegError('')
    const issue = validateStep1()
    if (issue) {
      setRegError(issue)
      setRegStep(1)
      return
    }
    setBusy(true)
    try {
      const studentId = await ensureStudentCreated(regConsent)
      if (createdStudentId) {
        await api.post(`/students/${studentId}/face-consent`, { consent_given: regConsent })
      }
      await invalidateStudents()
      setMessage(
        `Student ${regForm.full_name.trim()} saved without face enrollment. Manual attendance or later face enrollment can be used.`,
      )
      closeRegistrationModal()
    } catch (reason) {
      setRegError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  function openEditModal(student: Student) {
    setMutationError('')
    const div = divisionObjMap.get(student.division_id)
    setEditForm({
      full_name: student.full_name,
      enrollment_number: student.enrollment_number,
      roll_number: student.roll_number,
      email: student.email ?? '',
      contact_number: student.contact_number ?? '',
      date_of_birth: student.date_of_birth ?? '',
      profile_photo_url: student.profile_photo_url ?? '',
      department_id: student.department_id ?? div?.department_id ?? '',
      academic_year_id: student.academic_year_id ?? div?.academic_year_id ?? '',
      semester_id: student.semester_id ?? div?.semester_id ?? '',
      division_id: student.division_id,
      batch_id: student.batch_id ?? '',
    })
    setEditTarget(student)
  }

  async function updateStudent(event: FormEvent) {
    event.preventDefault()
    if (!editTarget) return
    setMutationError('')
    setMessage('')
    setBusy(true)
    try {
      await api.patch(`/students/${editTarget.id}`, {
        full_name: editForm.full_name.trim(),
        enrollment_number: editForm.enrollment_number.trim(),
        roll_number: editForm.roll_number.trim(),
        division_id: editForm.division_id,
        batch_id: editForm.batch_id || null,
        email: editForm.email.trim() || null,
        contact_number: editForm.contact_number.trim() || null,
        date_of_birth: editForm.date_of_birth || null,
        profile_photo_url: editForm.profile_photo_url.trim() || null,
      })
      setEditTarget(null)
      setMessage('Student record updated.')
      await invalidateStudents()
    } catch (reason) {
      setMutationError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  function openFaceModal(student: Student) {
    setFaceModalError('')
    setFaceModalSamples([])
    setFaceModalConsent(student.consent_given !== false)
    setFaceModalTarget(student)
  }

  async function submitFaceModal() {
    if (!faceModalTarget) return
    setFaceModalError('')
    if (!faceModalConsent) {
      setFaceModalError('Student biometric consent is required before enrolling face data.')
      return
    }
    if (faceModalSamples.length === 0) {
      setFaceModalError('Capture at least one valid face sample.')
      return
    }
    setBusy(true)
    try {
      const endpoint =
        faceModalTarget.face_enrollment_status === 'enrolled' ||
        faceModalTarget.face_enrollment_status === 're_enrollment_required'
          ? `/students/${faceModalTarget.id}/face-reenroll`
          : `/students/${faceModalTarget.id}/face-enroll`
      await api.post(endpoint, {
        consent_given: true,
        frames: faceModalSamples.map((s) => s.dataUrl),
      })
      await invalidateStudents()
      setMessage(`Face enrollment updated for ${faceModalTarget.full_name}.`)
      setFaceModalTarget(null)
    } catch (reason) {
      setFaceModalError(errorMessage(reason))
      await invalidateStudents()
    } finally {
      setBusy(false)
    }
  }

  async function confirmDeleteFaceData() {
    if (!deleteFaceTarget) return
    setBusy(true)
    setMutationError('')
    setMessage('')
    try {
      await api.delete(`/students/${deleteFaceTarget.id}/face-data`)
      setMessage(`Biometric face data deleted for ${deleteFaceTarget.full_name}.`)
      setDeleteFaceTarget(null)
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

  const regStepLabel =
    regSamples.length > 0
      ? `${regSamples.length} sample${regSamples.length > 1 ? 's' : ''} ready`
      : regEnrollFailed
        ? 'Failed'
        : regConsent
          ? 'Consented · awaiting capture'
          : 'Not enrolled'

  const regStepTone: 'green' | 'amber' | 'red' | 'slate' =
    regSamples.length > 0 ? 'green' : regEnrollFailed ? 'red' : regConsent ? 'amber' : 'slate'

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student Registry"
        eyebrowIcon={Users}
        title="Student Management"
        detail="Register students with academic details, batch assignment, consent, and encrypted live face enrollment."
        actions={
          <button
            type="button"
            onClick={openRegistrationModal}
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
          className="min-w-[220px] flex-1"
        />
        <SelectField
          label="Department"
          value={filterDept}
          onChange={(e) => {
            setFilterDept(e.target.value)
            setFilterDivision('')
            setFilterBatch('')
            setPage(1)
          }}
          className="w-full sm:w-44"
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} · {d.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Academic year"
          value={filterYear}
          onChange={(e) => {
            setFilterYear(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-36"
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
          className="w-full sm:w-36"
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
            setFilterBatch('')
            setPage(1)
          }}
          className="w-full sm:w-36"
        >
          <option value="">All divisions</option>
          {divisions
            .filter((d) => (!filterDept || d.department_id === filterDept) && (!filterYear || d.academic_year_id === filterYear) && (!filterSemester || d.semester_id === filterSemester))
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </SelectField>
        <SelectField
          label="Batch"
          value={filterBatch}
          onChange={(e) => {
            setFilterBatch(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-32"
        >
          <option value="">All batches</option>
          {batches
            .filter((b) => !filterDivision || b.division_id === filterDivision)
            .map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
        </SelectField>
        <SelectField
          label="Face status"
          value={filterFaceStatus}
          onChange={(e) => {
            setFilterFaceStatus(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-44"
        >
          <option value="">All face statuses</option>
          <option value="enrolled">Enrolled</option>
          <option value="consented_pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="re_enrollment_required">Re-enrollment required</option>
          <option value="consent_declined">Consent declined</option>
          <option value="not_enrolled">Not enrolled</option>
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
              <button type="button" onClick={openRegistrationModal} className={primaryButton}>
                <PlusCircle className="size-4" />
                Register Student
              </button>
            )
          }
        />
      ) : (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <DataTable
            minWidth="min-w-[1060px]"
            headers={
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Enrollment / Roll</th>
                <th className="px-4 py-3">Department · Sem</th>
                <th className="px-4 py-3">Division · Batch</th>
                <th className="px-4 py-3">Face Enrollment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            }
          >
            {paginated.map((student) => {
              const div = divisionObjMap.get(student.division_id)
              const dept = student.department_code
                ? { code: student.department_code, name: student.department_name }
                : div
                  ? departmentMap.get(div.department_id)
                  : undefined
              const sem = student.semester_name
                ? { name: student.semester_name, number: student.semester_number }
                : div
                  ? semesterMap.get(div.semester_id)
                  : undefined
              const batch = student.batch_name
                ? { name: student.batch_name }
                : student.batch_id
                  ? batchMap.get(student.batch_id)
                  : undefined
              const isEnrolled = student.face_enrollment_status === 'enrolled'
              return (
                <tr key={student.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      {student.profile_photo_url ? (
                        <img
                          loading="lazy"
                          decoding="async"
                          src={student.profile_photo_url}
                          alt=""
                          className="size-10 rounded-full object-cover"
                        />
                      ) : (
                        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FDF2F4] text-xs font-bold text-[#800020] border border-[#F8C8D1]">
                          {student.full_name.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-[#1E293B]">{student.full_name}</p>
                        <p className="text-xs text-[#64748B]">{student.email || student.contact_number || 'No contact'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <p className="font-mono font-bold text-[#1E293B]">{student.enrollment_number}</p>
                    <p className="text-[#64748B]">Roll {student.roll_number}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#334155]">
                    <p className="font-semibold">{dept ? dept.code : '—'}</p>
                    <p className="text-[#64748B]">{sem ? sem.name : '—'}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <p className="font-semibold text-[#1E293B]">
                      {student.division_name ?? div?.name ?? '—'}
                    </p>
                    <p className="text-[#64748B]">{batch ? `Batch ${batch.name}` : 'No batch'}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge tone={statusToneFor(student.face_enrollment_status)} dot>
                      {faceStatusLabel(student.face_enrollment_status)}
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
                        title="View student"
                        onClick={() => setViewTarget(student)}
                        className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
                      >
                        <Eye className="size-4" />
                      </button>
                      <button
                        type="button"
                        title={isEnrolled ? 'Re-enroll face' : 'Enroll face'}
                        onClick={() => openFaceModal(student)}
                        className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
                      >
                        {isEnrolled ? <RefreshCw className="size-4" /> : <Camera className="size-4" />}
                      </button>
                      <button
                        type="button"
                        title="Edit student"
                        onClick={() => openEditModal(student)}
                        className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-[#F8C8D1] hover:bg-[#FDF2F4] hover:text-[#800020] cursor-pointer"
                      >
                        <Pencil className="size-4" />
                      </button>
                      {isEnrolled && (
                        <button
                          type="button"
                          title="Delete face data"
                          onClick={() => setDeleteFaceTarget(student)}
                          className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        title={student.is_active ? 'Deactivate student' : 'Reactivate student'}
                        onClick={() => setToggleTarget(student)}
                        className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                      >
                        <Power className="size-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </DataTable>

          <Pagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </section>
      )}

      {/* Two-step Student Registration Modal */}
      <Modal
        open={createOpen}
        onClose={closeRegistrationModal}
        title="Register Student"
        subtitle="Complete student academic details and live webcam biometric face enrollment."
        maxWidth="max-w-4xl"
      >
        {!divisions.length ? (
          <Notice tone="error">
            No academic divisions are configured yet. Create a Department, Academic Year, Semester, and Division in
            Academic Structure first.
          </Notice>
        ) : (
          <div className="space-y-5">
            {/* Progress Bar */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#E2E8F0] bg-[#FAF9F6] p-3">
              <button
                type="button"
                onClick={() => setRegStep(1)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition cursor-pointer ${
                  regStep === 1
                    ? 'bg-white shadow-xs ring-1 ring-[#F8C8D1]'
                    : 'hover:bg-white/60'
                }`}
              >
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    regStep === 1 || validateStep1() === null
                      ? 'bg-[#800020] text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {regStep === 2 && validateStep1() === null ? <CheckCircle2 className="size-4" /> : '1'}
                </span>
                <div>
                  <p className="text-xs font-bold text-[#1E293B]">Step 1 · Student Information</p>
                  <p className="text-[11px] text-[#64748B]">Personal, department, division &amp; batch</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  const issue = validateStep1()
                  if (issue) setRegError(issue)
                  else {
                    setRegError('')
                    setRegStep(2)
                  }
                }}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition cursor-pointer ${
                  regStep === 2
                    ? 'bg-white shadow-xs ring-1 ring-[#F8C8D1]'
                    : 'hover:bg-white/60'
                }`}
              >
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    regStep === 2
                      ? 'bg-[#800020] text-white'
                      : regSamples.length > 0
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  2
                </span>
                <div>
                  <p className="text-xs font-bold text-[#1E293B]">Step 2 · Face Enrollment</p>
                  <p className="text-[11px] text-[#64748B]">Live webcam capture &amp; consent</p>
                </div>
              </button>
            </div>

            {regError && <Notice tone="error">{regError}</Notice>}

            {regStep === 1 ? (
              <form onSubmit={proceedToFaceStep} className="space-y-4">
                <FormSection title="Personal & Identification">
                  <Field
                    label="Full name *"
                    required
                    maxLength={160}
                    value={regForm.full_name}
                    onChange={(e) => setRegForm({ ...regForm, full_name: e.target.value })}
                    placeholder="e.g., Aarav K. Patel"
                  />
                  <Field
                    label="Enrollment number / Student ID *"
                    required
                    maxLength={60}
                    value={regForm.enrollment_number}
                    onChange={(e) => setRegForm({ ...regForm, enrollment_number: e.target.value })}
                    placeholder="e.g., 23CE001"
                  />
                  <Field
                    label="Roll number *"
                    required
                    maxLength={30}
                    value={regForm.roll_number}
                    onChange={(e) => setRegForm({ ...regForm, roll_number: e.target.value })}
                    placeholder="e.g., 1"
                  />
                  <Field
                    label="Email address"
                    type="email"
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="student@charusat.edu.in"
                  />
                  <Field
                    label="Contact number"
                    type="tel"
                    maxLength={40}
                    value={regForm.contact_number}
                    onChange={(e) => setRegForm({ ...regForm, contact_number: e.target.value })}
                  />
                  <Field
                    label="Date of birth"
                    type="date"
                    value={regForm.date_of_birth}
                    onChange={(e) => setRegForm({ ...regForm, date_of_birth: e.target.value })}
                  />
                  <Field
                    label="Profile photo URL (optional)"
                    type="url"
                    maxLength={500}
                    value={regForm.profile_photo_url}
                    onChange={(e) => setRegForm({ ...regForm, profile_photo_url: e.target.value })}
                    className="sm:col-span-2 lg:col-span-3"
                  />
                </FormSection>

                <FormSection title="Academic Placement">
                  <SelectField
                    label="Department *"
                    required
                    value={regForm.department_id}
                    onChange={(e) =>
                      setRegForm({ ...regForm, department_id: e.target.value, division_id: '', batch_id: '' })
                    }
                  >
                    <option value="">Select department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} · {d.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    label="Academic year *"
                    required
                    value={regForm.academic_year_id}
                    onChange={(e) =>
                      setRegForm({ ...regForm, academic_year_id: e.target.value, division_id: '', batch_id: '' })
                    }
                  >
                    <option value="">Select year</option>
                    {years.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.label}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    label="Semester *"
                    required
                    value={regForm.semester_id}
                    onChange={(e) =>
                      setRegForm({ ...regForm, semester_id: e.target.value, division_id: '', batch_id: '' })
                    }
                  >
                    <option value="">Select semester</option>
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    label="Division *"
                    required
                    value={regForm.division_id}
                    onChange={(e) => setRegForm({ ...regForm, division_id: e.target.value, batch_id: '' })}
                  >
                    <option value="">Select division</option>
                    {regAvailableDivisions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    label={regAvailableBatches.length > 0 ? 'Batch *' : 'Batch'}
                    required={regAvailableBatches.length > 0}
                    value={regForm.batch_id}
                    disabled={!regForm.division_id || regAvailableBatches.length === 0}
                    onChange={(e) => setRegForm({ ...regForm, batch_id: e.target.value })}
                  >
                    <option value="">
                      {!regForm.division_id
                        ? 'Select division first'
                        : regAvailableBatches.length === 0
                          ? 'No batches configured'
                          : 'Select batch'}
                    </option>
                    {regAvailableBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        Batch {b.name}
                      </option>
                    ))}
                  </SelectField>
                </FormSection>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={closeRegistrationModal} className={secondaryButton}>
                    Cancel
                  </button>
                  <button type="submit" className={primaryButton}>
                    Next: Face Enrollment
                    <ArrowRight className="size-4" />
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] px-4 py-3 text-xs">
                  <div>
                    <span className="font-bold text-[#1E293B]">{regForm.full_name}</span>{' '}
                    <span className="font-mono text-[#64748B]">({regForm.enrollment_number})</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[#475569]">
                    <span>{departmentMap.get(regForm.department_id)?.code}</span>
                    <span>·</span>
                    <span>{semesterMap.get(regForm.semester_id)?.name}</span>
                    <span>·</span>
                    <span>Div {divisionObjMap.get(regForm.division_id)?.name}</span>
                    {regForm.batch_id && (
                      <>
                        <span>·</span>
                        <span>Batch {batchMap.get(regForm.batch_id)?.name}</span>
                      </>
                    )}
                  </div>
                </div>

                <FaceEnrollmentPanel
                  samples={regSamples}
                  onSamplesChange={(next) => {
                    setRegSamples(next)
                    setRegEnrollFailed(false)
                  }}
                  consentGiven={regConsent}
                  onConsentChange={setRegConsent}
                  enrollmentStatusLabel={regStepLabel}
                  enrollmentTone={regStepTone}
                  disabled={busy}
                />

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRegStep(1)}
                    className={secondaryButton}
                  >
                    <ArrowLeft className="size-4" />
                    Back to Details
                  </button>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void saveWithoutFaceEnrollment()}
                      className={secondaryButton}
                    >
                      Save Without Face Enrollment
                    </button>
                    <button
                      type="button"
                      disabled={busy || !regConsent || regSamples.length === 0}
                      onClick={() => void completeWithFaceEnrollment()}
                      className={primaryButton}
                    >
                      <CheckCircle2 className="size-4" />
                      {busy ? 'Enrolling & Saving…' : 'Complete Registration & Enroll Face'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* View Student Details Modal */}
      <Modal
        open={!!viewTarget}
        onClose={() => setViewTarget(null)}
        title={viewTarget?.full_name ?? 'Student Details'}
        subtitle={viewTarget ? `${viewTarget.enrollment_number} · Roll ${viewTarget.roll_number}` : ''}
      >
        {viewTarget && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-[#FAF9F6] p-4">
              <div className="flex items-center gap-3.5">
                {viewTarget.profile_photo_url ? (
                  <img src={viewTarget.profile_photo_url} alt="" className="size-14 rounded-2xl object-cover" />
                ) : (
                  <div className="grid size-14 place-items-center rounded-2xl bg-[#800020] text-lg font-bold text-white">
                    {viewTarget.full_name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-base font-bold text-[#1E293B]">{viewTarget.full_name}</p>
                  <p className="font-mono text-xs text-[#64748B]">{viewTarget.enrollment_number}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={statusToneFor(viewTarget.face_enrollment_status)} dot>
                  {faceStatusLabel(viewTarget.face_enrollment_status)}
                </StatusBadge>
                <StatusBadge tone={viewTarget.is_active ? 'green' : 'red'} dot>
                  {viewTarget.is_active ? 'Active' : 'Inactive'}
                </StatusBadge>
              </div>
            </div>

            <div className="grid gap-3 text-sm sm:grid-cols-2">
              {[
                ['Department', viewTarget.department_name ?? departmentMap.get(divisionObjMap.get(viewTarget.division_id)?.department_id ?? '')?.name ?? '—'],
                ['Academic Year', viewTarget.academic_year_label ?? yearMap.get(divisionObjMap.get(viewTarget.division_id)?.academic_year_id ?? '')?.label ?? '—'],
                ['Semester', viewTarget.semester_name ?? semesterMap.get(divisionObjMap.get(viewTarget.division_id)?.semester_id ?? '')?.name ?? '—'],
                ['Division', viewTarget.division_name ?? divisionObjMap.get(viewTarget.division_id)?.name ?? '—'],
                ['Batch', viewTarget.batch_name ?? (viewTarget.batch_id ? batchMap.get(viewTarget.batch_id)?.name : null) ?? '—'],
                ['Roll Number', viewTarget.roll_number],
                ['Email', viewTarget.email ?? '—'],
                ['Contact Number', viewTarget.contact_number ?? '—'],
                ['Date of Birth', viewTarget.date_of_birth ?? '—'],
                [
                  'Consent Status',
                  viewTarget.consent_given === true
                    ? `Granted (${viewTarget.consent_recorded_at ? new Date(viewTarget.consent_recorded_at).toLocaleDateString() : 'Recorded'})`
                    : viewTarget.consent_given === false
                      ? 'Declined / Withdrawn'
                      : 'Not recorded',
                ],
                [
                  'Biometric Enrollment',
                  viewTarget.face_enrollment_status === 'enrolled'
                    ? `${viewTarget.face_model_version ?? 'sface-2021dec'} · ${viewTarget.face_sample_count ?? 1} sample(s) · ${viewTarget.face_quality_score != null ? `${Math.round(viewTarget.face_quality_score * 100)}% quality` : 'Encrypted'}`
                    : faceStatusLabel(viewTarget.face_enrollment_status),
                ],
                [
                  'Enrolled Timestamp',
                  viewTarget.face_enrolled_at ? new Date(viewTarget.face_enrolled_at).toLocaleString() : '—',
                ],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-xl border border-[#E2E8F0] p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{k}</p>
                  <p className="mt-1 font-medium text-[#1E293B]">{v}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Student Modal */}
      <Modal
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        title={`Edit ${editTarget?.full_name ?? 'Student'}`}
        maxWidth="max-w-3xl"
      >
        {editTarget && (
          <form onSubmit={(e) => void updateStudent(e)} className="space-y-4">
            <FormSection title="Personal & Identification">
              <Field
                label="Full name *"
                required
                value={editForm.full_name}
                onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
              />
              <Field
                label="Enrollment number *"
                required
                value={editForm.enrollment_number}
                onChange={(e) => setEditForm({ ...editForm, enrollment_number: e.target.value })}
              />
              <Field
                label="Roll number *"
                required
                value={editForm.roll_number}
                onChange={(e) => setEditForm({ ...editForm, roll_number: e.target.value })}
              />
              <Field
                label="Email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              />
              <Field
                label="Contact number"
                value={editForm.contact_number}
                onChange={(e) => setEditForm({ ...editForm, contact_number: e.target.value })}
              />
              <Field
                label="Date of birth"
                type="date"
                value={editForm.date_of_birth}
                onChange={(e) => setEditForm({ ...editForm, date_of_birth: e.target.value })}
              />
              <Field
                label="Profile photo URL"
                type="url"
                value={editForm.profile_photo_url}
                onChange={(e) => setEditForm({ ...editForm, profile_photo_url: e.target.value })}
                className="sm:col-span-2 lg:col-span-3"
              />
            </FormSection>

            <FormSection title="Academic Placement">
              <SelectField
                label="Department"
                value={editForm.department_id}
                onChange={(e) =>
                  setEditForm({ ...editForm, department_id: e.target.value, division_id: '', batch_id: '' })
                }
              >
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} · {d.name}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Academic year"
                value={editForm.academic_year_id}
                onChange={(e) =>
                  setEditForm({ ...editForm, academic_year_id: e.target.value, division_id: '', batch_id: '' })
                }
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
                value={editForm.semester_id}
                onChange={(e) =>
                  setEditForm({ ...editForm, semester_id: e.target.value, division_id: '', batch_id: '' })
                }
              >
                <option value="">All semesters</option>
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Division *"
                required
                value={editForm.division_id}
                onChange={(e) => setEditForm({ ...editForm, division_id: e.target.value, batch_id: '' })}
              >
                <option value="">Select division</option>
                {editAvailableDivisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Batch"
                value={editForm.batch_id}
                disabled={!editForm.division_id || editAvailableBatches.length === 0}
                onChange={(e) => setEditForm({ ...editForm, batch_id: e.target.value })}
              >
                <option value="">
                  {editAvailableBatches.length === 0 ? 'No batches' : 'Select batch'}
                </option>
                {editAvailableBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    Batch {b.name}
                  </option>
                ))}
              </SelectField>
            </FormSection>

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

      {/* Enroll / Re-enroll Face Modal */}
      <Modal
        open={!!faceModalTarget}
        onClose={() => setFaceModalTarget(null)}
        title={
          faceModalTarget?.face_enrollment_status === 'enrolled'
            ? `Re-enroll Face · ${faceModalTarget.full_name}`
            : `Enroll Face · ${faceModalTarget?.full_name ?? 'Student'}`
        }
        subtitle={
          faceModalTarget
            ? `${faceModalTarget.enrollment_number} · Div ${faceModalTarget.division_name ?? divisionObjMap.get(faceModalTarget.division_id)?.name ?? ''}`
            : ''
        }
        maxWidth="max-w-4xl"
      >
        {faceModalTarget && (
          <div className="space-y-4">
            {faceModalError && <Notice tone="error">{faceModalError}</Notice>}
            <FaceEnrollmentPanel
              samples={faceModalSamples}
              onSamplesChange={setFaceModalSamples}
              consentGiven={faceModalConsent}
              onConsentChange={setFaceModalConsent}
              enrollmentStatusLabel={
                faceModalSamples.length > 0
                  ? `${faceModalSamples.length} sample(s) ready`
                  : faceStatusLabel(faceModalTarget.face_enrollment_status)
              }
              enrollmentTone={
                faceModalSamples.length > 0
                  ? 'green'
                  : statusToneFor(faceModalTarget.face_enrollment_status) === 'green'
                    ? 'green'
                    : 'amber'
              }
              disabled={busy}
            />
            <div className="flex justify-end gap-3 border-t border-[#E2E8F0] pt-4">
              <button type="button" onClick={() => setFaceModalTarget(null)} className={secondaryButton}>
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !faceModalConsent || faceModalSamples.length === 0}
                onClick={() => void submitFaceModal()}
                className={primaryButton}
              >
                <CheckCircle2 className="size-4" />
                {busy
                  ? 'Saving Biometric Enrollment…'
                  : faceModalTarget.face_enrollment_status === 'enrolled'
                    ? 'Save Re-enrolled Face'
                    : 'Save Face Enrollment'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmationDialog
        open={!!deleteFaceTarget}
        onClose={() => setDeleteFaceTarget(null)}
        onConfirm={() => void confirmDeleteFaceData()}
        busy={busy}
        title="Delete Biometric Face Data"
        message={
          deleteFaceTarget
            ? `Permanently delete the encrypted face embedding for ${deleteFaceTarget.full_name} (${deleteFaceTarget.enrollment_number})? This action is audited and manual attendance remains available.`
            : ''
        }
        confirmLabel="Delete Face Data"
        tone="danger"
      />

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
    </div>
  )
}
