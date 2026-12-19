import { History } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, Field, Notice, SelectField, secondaryButton } from '../components/FormBits'
import {
  DataTable,
  EmptyState,
  FilterPanel,
  LoadingState,
  PageHeader,
  SearchBar,
  StatusBadge,
  statusToneFor,
} from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import type { TimetableItem } from './FacultyDashboardPage'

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
type AcademicYear = { id: string; label: string }

export default function HistoryPage() {
  const [records, setRecords] = useState<HistoryRecord[]>([])
  const [timetable, setTimetable] = useState<TimetableItem[]>([])
  const [years, setYears] = useState<AcademicYear[]>([])
  const [search, setSearch] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [divisionId, setDivisionId] = useState('')
  const [yearId, setYearId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'

  const subjectOptions = useMemo(
    () => [...new Map(timetable.map((item) => [item.subject_id, { id: item.subject_id, name: item.subject_name }])).values()],
    [timetable],
  )
  const divisionOptions = useMemo(
    () => [...new Map(timetable.map((item) => [item.division_id, { id: item.division_id, name: item.division_name }])).values()],
    [timetable],
  )

  async function load() {
    setLoading(true)
    setError('')
    try {
      const params: Record<string, string> = {}
      if (subjectId) params.subject_id = subjectId
      if (divisionId) params.division_id = divisionId
      if (yearId) params.academic_year_id = yearId
      if (dateFrom) params.date_from = dateFrom
      if (dateTo) params.date_to = dateTo
      const { data } = await api.get<HistoryRecord[]>('/faculty/history', { params })
      setRecords(data)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    Promise.all([api.get<TimetableItem[]>('/faculty/timetable'), api.get<AcademicYear[]>('/academic-years')])
      .then(([t, y]) => {
        setTimetable(t.data)
        setYears(y.data)
      })
      .catch((reason) => setError(errorMessage(reason)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    void load()
  }, [subjectId, divisionId, yearId, dateFrom, dateTo])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return records
    return records.filter(
      (r) =>
        r.subject.toLowerCase().includes(q) ||
        r.division.toLowerCase().includes(q) ||
        (r.topic ?? '').toLowerCase().includes(q),
    )
  }, [records, search])

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Session Archive"
        eyebrowIcon={History}
        title="Lecture History"
        detail="Completed and interrupted lecture sessions saved for your assigned timetable."
      />

      <FilterPanel>
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search subject, division, topic…"
          className="min-w-[200px] flex-1"
        />
        <SelectField label="Subject" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="w-full sm:w-44">
          <option value="">All subjects</option>
          {subjectOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Division" value={divisionId} onChange={(e) => setDivisionId(e.target.value)} className="w-full sm:w-40">
          <option value="">All divisions</option>
          {divisionOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Academic year" value={yearId} onChange={(e) => setYearId(e.target.value)} className="w-full sm:w-36">
          <option value="">All years</option>
          {years.map((year) => (
            <option key={year.id} value={year.id}>
              {year.label}
            </option>
          ))}
        </SelectField>
        <Field label="From" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full sm:w-40" />
        <Field label="To" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full sm:w-40" />
      </FilterPanel>

      {error && <Notice tone="error">{error}</Notice>}

      {loading ? (
        <LoadingState message="Loading lecture history…" rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={History}
          title="No lectures match these filters"
          description="Completed or interrupted lecture sessions will appear here."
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
            {filtered.map((record) => (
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
        </Card>
      )}
    </div>
  )
}
