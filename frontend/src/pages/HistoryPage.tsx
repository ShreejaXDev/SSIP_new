import { useQuery } from '@tanstack/react-query'
import { FlaskConical, History } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, Field, Notice, SelectField, secondaryButton } from '../components/FormBits'
import {
  DataTable,
  EmptyState,
  FilterPanel,
  PageHeader,
  Pagination,
  SearchBar,
  StatusBadge,
  TablePageSkeleton,
  statusToneFor,
} from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { errorMessage } from '../services/errors'
import { DIRECTORY_STALE_MS, REFERENCE_STALE_MS, SUMMARY_STALE_MS, fetchGet, queryKeys } from '../services/queries'
import { useSessionPolicy, type TimetableItem } from './FacultyDashboardPage'

const PAGE_SIZE = 15

type HistoryRecord = {
  id: string
  lecture_date: string
  subject_id: string
  subject: string
  division_id: string
  division: string
  academic_year_id: string | null
  topic: string | null
  duration_minutes: number | null
  total_students: number
  present_students: number
  absent_students: number
  attendance_percentage: number | null
  average_engagement: number | null
  status: string
}

type RecognizedTestingStudent = {
  student_id: string
  enrollment_number: string
  roll_number: string
  full_name: string
  division_name: string
  batch_name: string | null
  detections: number
  best_confidence: number | null
  latest_confidence: number | null
  first_seen_at: string | null
  last_seen_at: string | null
}

type TestingSessionSummary = {
  id: string
  timetable_entry_id: string
  faculty_name: string | null
  subject_id: string
  subject_code: string | null
  subject_name: string
  division_id: string
  division_name: string
  batch: string | null
  room: string | null
  session_type: string
  status: string
  topic: string | null
  scheduled_day_of_week: number | null
  scheduled_starts_at: string | null
  scheduled_ends_at: string | null
  started_at: string | null
  ended_at: string | null
  duration_seconds: number
  enrolled_students_count: number
  recognized_students_count: number
  recognized_students: RecognizedTestingStudent[]
  unknown_faces_count: number
  uncertain_faces_count: number
  total_events: number
  engagement_status: string | {
    configured: boolean
    status: string
    category: string
    confidence: number | null
    message: string
  }
  classroom_engagement?: {
    combined_score: number | null
    orientation_index: number | null
    total_observations: number
    status: string
  }
}

type AcademicYear = { id: string; label: string }

function formatDuration(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`
  if (mins > 0) return `${mins}m ${secs}s`
  return `${secs}s`
}

function formatTime(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export default function HistoryPage() {
  const policy = useSessionPolicy()
  const [activeTab, setActiveTab] = useState<'testing' | 'official'>(() =>
    policy.testing_mode ? 'testing' : 'official',
  )
  const [search, setSearch] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [divisionId, setDivisionId] = useState('')
  const [yearId, setYearId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  const navigate = useNavigate()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'

  const filterParams = useMemo(() => {
    const p: Record<string, string> = {}
    if (subjectId) p.subject_id = subjectId
    if (divisionId) p.division_id = divisionId
    if (yearId) p.academic_year_id = yearId
    if (dateFrom) p.date_from = dateFrom
    if (dateTo) p.date_to = dateTo
    return p
  }, [subjectId, divisionId, yearId, dateFrom, dateTo])

  const timetableQ = useQuery({
    queryKey: queryKeys.facultyTimetable,
    queryFn: () => fetchGet<TimetableItem[]>('/faculty/timetable'),
    staleTime: DIRECTORY_STALE_MS,
  })
  const yearsQ = useQuery({
    queryKey: queryKeys.academicYears,
    queryFn: () => fetchGet<AcademicYear[]>('/academic-years'),
    staleTime: REFERENCE_STALE_MS,
  })
  const historyQ = useQuery({
    queryKey: queryKeys.facultyHistory(filterParams),
    queryFn: () => fetchGet<HistoryRecord[]>('/faculty/history', filterParams),
    staleTime: SUMMARY_STALE_MS,
  })
  const testingQ = useQuery({
    queryKey: queryKeys.testingSessions,
    queryFn: () => fetchGet<TestingSessionSummary[]>('/faculty/testing-sessions'),
    staleTime: SUMMARY_STALE_MS,
  })
  const records = historyQ.data ?? []
  const testingSessions = testingQ.data ?? []
  const timetable = timetableQ.data ?? []
  const years = yearsQ.data ?? []
  const loading =
    activeTab === 'testing'
      ? testingQ.isPending && !testingQ.data
      : historyQ.isPending && !historyQ.data
  const firstErr =
    (activeTab === 'testing' ? testingQ.error : historyQ.error) || timetableQ.error || yearsQ.error
  const error = firstErr ? errorMessage(firstErr) : ''

  const subjectOptions = useMemo(
    () => [...new Map(timetable.map((item) => [item.subject_id, { id: item.subject_id, name: item.subject_name }])).values()],
    [timetable],
  )
  const divisionOptions = useMemo(
    () => [...new Map(timetable.map((item) => [item.division_id, { id: item.division_id, name: item.division_name }])).values()],
    [timetable],
  )

  const filteredOfficial = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return records
    return records.filter(
      (r) =>
        r.subject.toLowerCase().includes(q) ||
        r.division.toLowerCase().includes(q) ||
        (r.topic ?? '').toLowerCase().includes(q),
    )
  }, [records, search])

  const filteredTesting = useMemo(() => {
    const q = search.trim().toLowerCase()
    return testingSessions.filter((s) => {
      if (subjectId && s.subject_id !== subjectId) return false
      if (divisionId && s.division_id !== divisionId) return false
      if (dateFrom && s.started_at && s.started_at.slice(0, 10) < dateFrom) return false
      if (dateTo && s.started_at && s.started_at.slice(0, 10) > dateTo) return false
      if (!q) return true
      return (
        s.subject_name.toLowerCase().includes(q) ||
        (s.subject_code ?? '').toLowerCase().includes(q) ||
        s.division_name.toLowerCase().includes(q) ||
        (s.batch ?? '').toLowerCase().includes(q) ||
        (s.topic ?? '').toLowerCase().includes(q)
      )
    })
  }, [testingSessions, subjectId, divisionId, dateFrom, dateTo, search])

  const activeList = activeTab === 'testing' ? filteredTesting : filteredOfficial
  const totalPages = Math.max(1, Math.ceil(activeList.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginatedOfficial = filteredOfficial.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const paginatedTesting = filteredTesting.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Session Archive"
        eyebrowIcon={History}
        title="Lecture & Testing Session History"
        detail="Official scheduled lecture reports and isolated live-analysis Testing Sessions are stored and displayed separately."
      />

      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('testing')
            setPage(1)
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
            activeTab === 'testing'
              ? 'bg-[#800020] text-white shadow-xs'
              : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#FAF9F6]'
          }`}
        >
          <FlaskConical className="size-4" />
          Testing Sessions ({testingSessions.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('official')
            setPage(1)
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
            activeTab === 'official'
              ? 'bg-[#800020] text-white shadow-xs'
              : 'border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#FAF9F6]'
          }`}
        >
          <History className="size-4" />
          Official Lecture History ({records.length})
        </button>
      </div>

      <FilterPanel>
        <SearchBar
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder="Search subject, division, batch, topic…"
          className="min-w-[200px] flex-1"
        />
        <SelectField
          label="Subject"
          value={subjectId}
          onChange={(e) => {
            setSubjectId(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-44"
        >
          <option value="">All subjects</option>
          {subjectOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Division"
          value={divisionId}
          onChange={(e) => {
            setDivisionId(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-40"
        >
          <option value="">All divisions</option>
          {divisionOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        {activeTab === 'official' && (
          <SelectField
            label="Academic year"
            value={yearId}
            onChange={(e) => {
              setYearId(e.target.value)
              setPage(1)
            }}
            className="w-full sm:w-36"
          >
            <option value="">All years</option>
            {years.map((year) => (
              <option key={year.id} value={year.id}>
                {year.label}
              </option>
            ))}
          </SelectField>
        )}
        <Field
          label="From"
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-40"
        />
        <Field
          label="To"
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-40"
        />
      </FilterPanel>

      {error && <Notice tone="error">{error}</Notice>}

      {loading ? (
        <TablePageSkeleton rows={6} />
      ) : activeTab === 'testing' ? (
        filteredTesting.length === 0 ? (
          <EmptyState
            icon={FlaskConical}
            title="No testing sessions recorded yet"
            description="Open any lecture in your timetable and click Start Live Analysis to capture camera & recognition test results."
          />
        ) : (
          <Card>
            <DataTable
              minWidth="min-w-[1060px]"
              headers={
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Division</th>
                  <th className="px-4 py-3">Session Type</th>
                  <th className="px-4 py-3">Start Time</th>
                  <th className="px-4 py-3">End Time</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Recognized</th>
                  <th className="px-4 py-3">Unknown</th>
                  <th className="px-4 py-3">Engagement</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              }
            >
              {paginatedTesting.map((item) => (
                <tr key={item.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3 text-xs font-medium text-[#475569]">
                    {item.started_at ? new Date(item.started_at).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#1E293B]">
                    {item.subject_code ? `${item.subject_code} · ` : ''}
                    {item.subject_name}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#334155]">
                    Div {item.division_name}
                    {item.batch ? ` · ${item.batch}` : ''}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone="gold">Testing Session</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569]">{formatTime(item.started_at)}</td>
                  <td className="px-4 py-3 text-xs text-[#475569]">{formatTime(item.ended_at)}</td>
                  <td className="px-4 py-3 text-xs font-medium text-[#1E293B]">
                    {formatDuration(item.duration_seconds)}
                  </td>
                  <td className="px-4 py-3 text-xs font-bold text-emerald-700">{item.recognized_students_count}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-rose-700">{item.unknown_faces_count}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#1E293B]">
                    {(item.classroom_engagement?.combined_score ?? item.classroom_engagement?.orientation_index) != null
                      ? `${item.classroom_engagement?.combined_score ?? item.classroom_engagement?.orientation_index} / 100`
                      : 'Insufficient evidence'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge tone={statusToneFor(item.status)}>{item.status.replaceAll('_', ' ')}</StatusBadge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        className={secondaryButton}
                        onClick={() => navigate(`${base}/history/testing/${item.id}`)}
                      >
                        Review Results
                      </button>
                      {!['completed', 'report_generated', 'interrupted'].includes(item.status) && (
                        <button
                          type="button"
                          className={secondaryButton}
                          onClick={() => navigate(`${base}/classroom/${item.timetable_entry_id}`)}
                        >
                          Open Live
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
            <Pagination
              page={currentPage}
              totalPages={totalPages}
              totalItems={filteredTesting.length}
              onPageChange={setPage}
            />
          </Card>
        )
      ) : filteredOfficial.length === 0 ? (
        <EmptyState
          icon={History}
          title="No official lectures match these filters"
          description="Official scheduled lecture sessions will appear here without mixing Testing Sessions."
        />
      ) : (
        <Card>
          <DataTable
            minWidth="min-w-[980px]"
            headers={
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Division</th>
                <th className="px-4 py-3">Topic</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Present / Absent</th>
                <th className="px-4 py-3">Attendance</th>
                <th className="px-4 py-3">Engagement</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Report</th>
              </tr>
            }
          >
            {paginatedOfficial.map((record) => (
              <tr key={record.id} className="hover:bg-[#FAF9F6]">
                <td className="px-4 py-3 text-xs font-medium text-[#475569]">
                  {new Date(record.lecture_date).toLocaleDateString()}
                </td>
                <td className="px-4 py-3 font-semibold text-[#1E293B]">{record.subject}</td>
                <td className="px-4 py-3 text-xs font-semibold text-[#334155]">Div {record.division}</td>
                <td className="px-4 py-3 text-xs text-[#475569]">{record.topic ?? '—'}</td>
                <td className="px-4 py-3 text-xs text-[#475569]">
                  {record.duration_minutes == null ? '—' : `${record.duration_minutes} min`}
                </td>
                <td className="px-4 py-3 text-xs font-medium text-[#1E293B]">
                  {record.present_students} / {record.absent_students}
                </td>
                <td className="px-4 py-3 text-xs font-bold text-[#1E293B]">
                  {record.attendance_percentage == null ? '—' : `${record.attendance_percentage}%`}
                </td>
                <td className="px-4 py-3 text-xs text-[#475569]">
                  {record.average_engagement == null
                    ? 'Insufficient evidence'
                    : `${(record.average_engagement * 100).toFixed(1)}%`}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge tone={statusToneFor(record.status)}>{record.status.replaceAll('_', ' ')}</StatusBadge>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    className={secondaryButton}
                    disabled={!['report_generated', 'completed'].includes(record.status)}
                    onClick={() => navigate(`${base}/reports/${record.id}`)}
                  >
                    Open Report
                  </button>
                </td>
              </tr>
            ))}
          </DataTable>
          <Pagination
            page={currentPage}
            totalPages={totalPages}
            totalItems={filteredOfficial.length}
            onPageChange={setPage}
          />
        </Card>
      )}


    </div>
  )
}
