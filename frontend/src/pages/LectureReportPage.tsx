import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Notice, PageTitle, secondaryButton } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { useAuth } from '../contexts/AuthContext'

type Student = { student_id: string; student_name: string; enrollment_number: string; roll_number: string; profile_photo_url: string | null; recognition_status: string; status: string; engagement_score: number | null; engagement_category: string }
type LectureReport = { lecture_session_id: string; subject_id: string; subject_name: string; division_id: string; division_name: string; faculty_id: string; scheduled_at: string; started_at: string | null; ended_at: string | null; topic: string | null; status: string; total_enrolled: number; total_present: number; total_absent: number; attendance_percentage: number; average_classroom_engagement: number | null; engagement_distribution: Record<string,number>; students: Student[]; absent_students: Student[] }
type HistoryItem = { id: string; lecture_date: string; average_engagement: number | null }

const colors = ['#8B1E2D', '#B45309', '#ba7065', '#aab5ae']

export default function LectureReportPage() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'
  const [report, setReport] = useState<LectureReport | null>(null)
  const [history, setHistory] = useState<HistoryItem[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)

  const reload = async () => {
    if (!sessionId) return
    const [{ data: result }, { data: previous }] = await Promise.all([
      api.get<LectureReport>(`/faculty/lectures/${sessionId}/report`),
      api.get<HistoryItem[]>('/faculty/history'),
    ])
    setReport(result)
    setHistory(previous.filter((item) => item.id !== sessionId && item.average_engagement != null))
  }
  useEffect(() => { reload().catch((reason) => setError(errorMessage(reason))).finally(() => setLoading(false)) }, [sessionId])

  const trend = useMemo(() => [...history].reverse().map((item) => ({ date: new Date(item.lecture_date).toLocaleDateString(), score: item.average_engagement })), [history])
  const attendanceChart = report ? [{ name: 'Attendance', Present: report.total_present, Absent: report.total_absent }] : []
  const distribution = report ? ['high','moderate','low','insufficient_evidence'].map((category, index) => ({ name: category.replaceAll('_',' '), count: report.engagement_distribution[category] ?? 0, color: colors[index] })) : []

  async function correct(studentId: string, status: 'present' | 'absent') {
    if (!report || !sessionId) return
    setError(''); setNotice('')
    try {
      await api.put(`/faculty/lectures/${sessionId}/attendance/${studentId}`, { status })
      await reload()
      setNotice('Attendance correction saved.')
    } catch (reason) { setError(errorMessage(reason)) }
  }

  return <>
    <PageTitle title="Lecture report" detail={report ? `${report.subject_name} · Division ${report.division_name} · ${new Date(report.scheduled_at).toLocaleString()}` : 'Attendance and engagement summary.'} action={<button className={secondaryButton} onClick={() => navigate(`${base}/reports`)}>All reports</button>} />
    {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}{notice && <div className="mb-4"><Notice tone="success">{notice}</Notice></div>}
    {loading ? <Card><p className="text-sm text-[#64748B]">Loading lecture report…</p></Card> : !report ? <Card><h2 className="font-semibold">Report unavailable</h2><p className="mt-2 text-sm text-[#64748B]">This lecture may be incomplete or outside your assigned timetable.</p></Card> : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><Metric label="Total enrolled" value={report.total_enrolled.toString()} /><Metric label="Present" value={report.total_present.toString()} /><Metric label="Absent" value={report.total_absent.toString()} /><Metric label="Attendance" value={`${report.attendance_percentage}%`} /><Metric label="Average engagement" value={report.average_classroom_engagement == null ? 'Insufficient evidence' : `${(report.average_classroom_engagement * 100).toFixed(1)}%`} /></div>
      {report.topic && <p className="mt-4 text-sm text-[#64748B]">Topic: {report.topic}</p>}
      <div className="mt-5 grid gap-5 xl:grid-cols-3"><Card className="min-h-72"><h2 className="font-semibold">Attendance overview</h2><div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={attendanceChart}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="Present" fill="#8B1E2D" radius={[5,5,0,0]} /><Bar dataKey="Absent" fill="#c77b6e" radius={[5,5,0,0]} /></BarChart></ResponsiveContainer></div></Card><Card className="min-h-72"><h2 className="font-semibold">Engagement distribution</h2><div className="mt-2 h-60"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={distribution} dataKey="count" nameKey="name" outerRadius={82} label>{distribution.map((item) => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div></Card><Card className="min-h-72"><h2 className="font-semibold">Class engagement trend</h2>{trend.length < 2 ? <p className="mt-5 text-sm text-[#64748B]">Historical observations are not available for a comparison trend.</p> : <div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={trend}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis domain={[0,1]} /><Tooltip /><Line type="monotone" dataKey="score" stroke="#8B1E2D" strokeWidth={2} dot /></LineChart></ResponsiveContainer></div>}</Card></div>
      <Card className="mt-5"><div className="mb-4"><h2 className="font-semibold">Present students</h2><p className="mt-1 text-sm text-[#64748B]">Select a student for individual observations. Attendance can be corrected by the assigned Faculty.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="border-b border-[#E2E8F0] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="py-3 pr-3">Student</th><th className="py-3 pr-3">Roll</th><th className="py-3 pr-3">Enrollment</th><th className="py-3 pr-3">Status</th><th className="py-3 pr-3">Engagement</th><th className="py-3 pr-3">Category</th><th className="py-3" /></tr></thead><tbody>{report.students.map((student) => <tr key={student.student_id} className="border-b border-[#E2E8F0]"><td className="py-3 pr-3"><button className="flex items-center gap-2 text-left hover:text-[#800020]" onClick={() => navigate(`${base}/reports/${sessionId}/students/${student.student_id}`)}>{student.profile_photo_url ? <img src={student.profile_photo_url} alt="" className="size-8 rounded-full object-cover" /> : <span className="grid size-8 place-items-center rounded-full bg-[#FDF2F4] text-xs text-[#800020]">{student.student_name.slice(0,1)}</span>}{student.student_name}</button></td><td className="py-3 pr-3">{student.roll_number}</td><td className="py-3 pr-3">{student.enrollment_number}</td><td className="py-3 pr-3 capitalize">{student.status.replaceAll('_',' ')}</td><td className="py-3 pr-3">{student.engagement_score == null ? '—' : `${(student.engagement_score * 100).toFixed(1)}%`}</td><td className="py-3 pr-3 capitalize">{student.engagement_category.replaceAll('_',' ')}</td><td className="py-3"><button className="text-xs font-medium text-rose-800" onClick={() => void correct(student.student_id,'absent')}>Mark absent</button></td></tr>)}</tbody></table></div></Card>
      <Card className="mt-5"><h2 className="font-semibold">Absent students</h2>{report.absent_students.length === 0 ? <p className="mt-3 text-sm text-[#64748B]">No absent students in this report.</p> : <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="border-b border-[#E2E8F0] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="py-3 pr-3">Student</th><th className="py-3 pr-3">Roll</th><th className="py-3 pr-3">Enrollment</th><th className="py-3" /></tr></thead><tbody>{report.absent_students.map((student) => <tr key={student.student_id} className="border-b border-[#E2E8F0]"><td className="py-3 pr-3">{student.student_name}</td><td className="py-3 pr-3">{student.roll_number}</td><td className="py-3 pr-3">{student.enrollment_number}</td><td className="py-3"><button className="text-xs font-medium text-[#800020]" onClick={() => void correct(student.student_id,'present')}>Mark present</button></td></tr>)}</tbody></table></div>}</Card>
    </>}
  </>
}

function Metric({ label, value }: { label: string; value: string }) { return <Card><p className="text-sm text-[#64748B]">{label}</p><p className="mt-3 text-xl font-semibold tracking-tight">{value}</p></Card> }
