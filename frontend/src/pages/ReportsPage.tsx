import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Notice, PageTitle } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { useAuth } from '../contexts/AuthContext'

type ReportStudent = { student_id: string; student_name: string; enrollment_number: string; roll_number: string; profile_photo_url: string | null; status: string; engagement_score: number | null; engagement_category: string }
type LectureReport = { lecture_session_id: string; subject_id: string; subject_name: string; division_id: string; division_name: string; scheduled_at: string; topic: string | null; total_enrolled: number; total_present: number; total_absent: number; attendance_percentage: number; average_classroom_engagement: number | null; engagement_distribution: Record<string, number>; students: ReportStudent[] }

const chartColors = ['#8B1E2D', '#B45309', '#ba7065', '#aab5ae']

export default function ReportsPage() {
  const [reports, setReports] = useState<LectureReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'
  useEffect(() => { api.get<LectureReport[]>('/faculty/reports').then(({ data }) => setReports(data)).catch((reason) => setError(errorMessage(reason))).finally(() => setLoading(false)) }, [])

  const aggregate = useMemo(() => {
    const totalPresent = reports.reduce((sum, report) => sum + report.total_present, 0)
    const totalAbsent = reports.reduce((sum, report) => sum + report.total_absent, 0)
    const attendance = reports.filter((report) => report.total_enrolled > 0).map((report) => report.attendance_percentage)
    const validEngagement = reports.flatMap((report) => report.average_classroom_engagement == null ? [] : [report.average_classroom_engagement])
    const distribution = ['high', 'moderate', 'low', 'insufficient_evidence'].map((category, index) => ({ name: category.replaceAll('_', ' '), count: reports.reduce((sum, report) => sum + (report.engagement_distribution[category] ?? 0), 0), color: chartColors[index] }))
    const trend = [...reports].reverse().filter((report) => report.average_classroom_engagement != null).map((report) => ({ date: new Date(report.scheduled_at).toLocaleDateString(), score: report.average_classroom_engagement! }))
    return { totalPresent, totalAbsent, attendance: attendance.length ? Math.round(attendance.reduce((a, b) => a + b, 0) / attendance.length) : null, engagement: validEngagement.length ? validEngagement.reduce((a, b) => a + b, 0) / validEngagement.length : null, distribution, attendanceBars: [{ name: 'Students', Present: totalPresent, Absent: totalAbsent }], trend }
  }, [reports])

  return <>
    <PageTitle title="Reports & analytics" detail="Lecture reports and student metrics calculated from saved attendance and engagement records." />
    {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}
    {loading ? <Card><p className="text-sm text-[#64748B]">Loading reports…</p></Card> : reports.length === 0 ? <Card><h2 className="font-semibold">No completed lecture reports yet</h2><p className="mt-2 text-sm text-[#64748B]">Reports will appear here after you end a lecture. Missing AI observations are shown as insufficient evidence.</p></Card> : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><Metric label="Lecture reports" value={reports.length.toString()} /><Metric label="Present records" value={aggregate.totalPresent.toString()} /><Metric label="Absent records" value={aggregate.totalAbsent.toString()} /><Metric label="Average attendance" value={aggregate.attendance == null ? '—' : `${aggregate.attendance}%`} /><Metric label="Average engagement" value={aggregate.engagement == null ? 'No evidence' : `${(aggregate.engagement * 100).toFixed(1)}%`} /></div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3"><Card className="min-h-72"><h2 className="font-semibold">Attendance overview</h2><div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={aggregate.attendanceBars}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Legend /><Bar dataKey="Present" fill="#8B1E2D" radius={[5,5,0,0]} /><Bar dataKey="Absent" fill="#c77b6e" radius={[5,5,0,0]} /></BarChart></ResponsiveContainer></div></Card><Card className="min-h-72"><h2 className="font-semibold">Engagement distribution</h2>{aggregate.distribution.every((item) => item.count === 0) ? <p className="mt-5 text-sm text-[#64748B]">No students in these reports had engagement evidence.</p> : <div className="mt-2 h-60"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={aggregate.distribution} dataKey="count" nameKey="name" outerRadius={82} label>{aggregate.distribution.map((item) => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>}</Card><Card className="min-h-72"><h2 className="font-semibold">Class engagement trend</h2>{aggregate.trend.length < 2 ? <p className="mt-5 text-sm text-[#64748B]">At least two lectures with measured observations are needed for a trend.</p> : <div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><LineChart data={aggregate.trend}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis domain={[0,1]} /><Tooltip /><Line type="monotone" dataKey="score" stroke="#8B1E2D" strokeWidth={2} dot /></LineChart></ResponsiveContainer></div>}</Card></div>
      <Card className="mt-5"><h2 className="mb-3 font-semibold">Completed lecture reports</h2><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="border-b border-[#E2E8F0] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="py-3 pr-3">Date</th><th className="py-3 pr-3">Subject</th><th className="py-3 pr-3">Division</th><th className="py-3 pr-3">Attendance</th><th className="py-3 pr-3">Engagement</th><th className="py-3" /></tr></thead><tbody>{reports.map((report) => <tr key={report.lecture_session_id} className="border-b border-[#E2E8F0]"><td className="py-3 pr-3">{new Date(report.scheduled_at).toLocaleDateString()}</td><td className="py-3 pr-3">{report.subject_name}</td><td className="py-3 pr-3">{report.division_name}</td><td className="py-3 pr-3">{report.total_present}/{report.total_enrolled} · {report.attendance_percentage}%</td><td className="py-3 pr-3">{report.average_classroom_engagement == null ? 'Insufficient evidence' : `${(report.average_classroom_engagement * 100).toFixed(1)}%`}</td><td className="py-3"><button className="font-medium text-[#800020]" onClick={() => navigate(`${base}/reports/${report.lecture_session_id}`)}>Open report</button></td></tr>)}</tbody></table></div></Card>
      <Card className="mt-5"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-semibold">Student-wise lecture results</h2><p className="mt-1 text-sm text-[#64748B]">Select a student to see observations and historical comparison.</p></div></div><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="border-b border-[#E2E8F0] text-xs uppercase tracking-wide text-[#64748B]"><tr><th className="py-3 pr-3">Student</th><th className="py-3 pr-3">Roll</th><th className="py-3 pr-3">Enrollment</th><th className="py-3 pr-3">Lecture</th><th className="py-3 pr-3">Attendance</th><th className="py-3 pr-3">Score</th><th className="py-3 pr-3">Category</th></tr></thead><tbody>{reports.flatMap((report) => report.students.map((student) => <tr key={`${report.lecture_session_id}-${student.student_id}`} className="cursor-pointer border-b border-[#E2E8F0] hover:bg-[#f8faf8]" onClick={() => navigate(`${base}/reports/${report.lecture_session_id}/students/${student.student_id}`)}><td className="py-3 pr-3"><div className="flex items-center gap-2">{student.profile_photo_url ? <img src={student.profile_photo_url} alt="" className="size-8 rounded-full object-cover" /> : <span className="grid size-8 place-items-center rounded-full bg-[#FDF2F4] text-xs text-[#800020]">{student.student_name.slice(0,1)}</span>}{student.student_name}</div></td><td className="py-3 pr-3">{student.roll_number}</td><td className="py-3 pr-3">{student.enrollment_number}</td><td className="py-3 pr-3">{new Date(report.scheduled_at).toLocaleDateString()}</td><td className="py-3 pr-3 capitalize">{student.status.replaceAll('_',' ')}</td><td className="py-3 pr-3">{student.engagement_score == null ? '—' : `${(student.engagement_score * 100).toFixed(1)}%`}</td><td className="py-3 pr-3 capitalize">{student.engagement_category.replaceAll('_',' ')}</td></tr>))}</tbody></table></div></Card>
    </>}
  </>
}

function Metric({ label, value }: { label: string; value: string }) {
  return <Card><p className="text-sm text-[#64748B]">{label}</p><p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p></Card>
}
