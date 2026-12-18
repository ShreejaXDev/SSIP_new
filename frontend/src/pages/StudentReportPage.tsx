import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Notice, PageTitle, secondaryButton } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'
import { useAuth } from '../contexts/AuthContext'

type Observation = { observed_at: string; lecture_minutes: number; score: number | null; confidence: number | null; quality: number | null; indicators: Record<string, unknown>; tracker_id: string | null }
type StudentBreakdown = { student: { id: string; full_name: string; enrollment_number: string; roll_number: string; profile_photo_url: string | null }; lecture_session_id: string; subject_name: string; division_name: string; lecture_date: string; attendance_status: string; engagement_score: number | null; engagement_category: string; observations: Observation[]; previous_lecture_engagement: number | null; average_historical_engagement: number | null }

export default function StudentReportPage() {
  const { sessionId, studentId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'
  const [data, setData] = useState<StudentBreakdown | null>(null)
  const [selected, setSelected] = useState<Observation | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!sessionId || !studentId) return
    api.get<StudentBreakdown>(`/faculty/lectures/${sessionId}/students/${studentId}/engagement`).then(({ data: result }) => setData(result)).catch((reason) => setError(errorMessage(reason))).finally(() => setLoading(false))
  }, [sessionId, studentId])

  const difference = data?.engagement_score != null && data.previous_lecture_engagement != null ? data.engagement_score - data.previous_lecture_engagement : null
  return <>
    <PageTitle title="Individual student report" detail="Lecture-relative observations and comparison based only on recorded data." action={<button className={secondaryButton} onClick={() => navigate(`${base}/reports/${sessionId}`)}>Back to lecture report</button>} />
    {error && <Notice tone="error">{error}</Notice>}{loading && <p className="text-sm text-[#64748B]">Loading student report…</p>}
    {data && <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"><Card className="md:col-span-2"><div className="flex items-center gap-4">{data.student.profile_photo_url ? <img src={data.student.profile_photo_url} alt="" className="size-14 rounded-full object-cover" /> : <div className="grid size-14 place-items-center rounded-full bg-[#FDF2F4] text-lg font-semibold text-[#800020]">{data.student.full_name.slice(0,1)}</div>}<div><h2 className="font-semibold">{data.student.full_name}</h2><p className="mt-1 text-sm text-[#64748B]">Roll {data.student.roll_number} · {data.student.enrollment_number}</p></div></div></Card><Metric label="Division · subject" value={`${data.division_name} · ${data.subject_name}`} /><Metric label="Attendance" value={data.attendance_status.replaceAll('_',' ')} /><Metric label="Lecture date" value={new Date(data.lecture_date).toLocaleDateString()} /><Metric label="Engagement" value={data.engagement_score == null ? 'Insufficient evidence' : `${(data.engagement_score * 100).toFixed(1)}% · ${data.engagement_category.replaceAll('_',' ')}`} /></div>
      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.4fr_.8fr]"><Card><h2 className="font-semibold">Observation timeline</h2><p className="mt-1 text-sm text-[#64748B]">Each plotted point is a timestamped observation saved for this lecture. Select a point to inspect its indicators.</p>{data.observations.filter((observation) => observation.score != null).length === 0 ? <div className="mt-5"><Notice>No scored observations are available for this lecture. Missing values are left blank.</Notice></div> : <div className="mt-4 h-80"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.observations.filter((observation) => observation.score != null)} onClick={(state) => { const payload = state?.activePayload?.[0]?.payload as Observation | undefined; if (payload) setSelected(payload) }}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="lecture_minutes" type="number" domain={['dataMin','dataMax']} tickFormatter={(value) => `${value}m`} label={{ value: 'Minutes from lecture start', position: 'insideBottom', offset: -5 }} /><YAxis domain={[0,1]} tickFormatter={(value) => `${Math.round(value * 100)}%`} /><Tooltip labelFormatter={(value) => `${value} minutes`} formatter={(value: number) => [`${(value * 100).toFixed(1)}%`, 'Score']} />{[15,30,45,60].filter((minute) => data.observations.some((observation) => Math.floor(observation.lecture_minutes / 15) * 15 === minute - 15)).map((minute) => <ReferenceLine key={minute} x={minute} stroke="#d8dfd9" strokeDasharray="4 4" />)}<Line type="monotone" dataKey="score" stroke="#8B1E2D" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 7 }} connectNulls={false} /></LineChart></ResponsiveContainer></div>}<div className="mt-4 flex flex-wrap gap-2">{[15,30,45,60].filter((minute) => data.observations.some((observation) => Math.floor(observation.lecture_minutes / 15) * 15 === minute - 15)).map((minute) => <span key={minute} className="rounded-full bg-[#eef3ef] px-3 py-1 text-xs text-[#52675e]">{minute}-minute interval · observed</span>)}</div></Card>
        <div className="space-y-5"><Card><h2 className="font-semibold">Previous lecture comparison</h2><dl className="mt-4 space-y-3 text-sm"><Comparison label="Current lecture" value={data.engagement_score} /><Comparison label="Previous lecture" value={data.previous_lecture_engagement} /><Comparison label="Historical average" value={data.average_historical_engagement} /></dl>{difference != null && <p className={`mt-4 text-sm font-medium ${difference >= 0 ? 'text-emerald-800' : 'text-rose-800'}`}>{difference >= 0 ? 'Improvement' : 'Decline'}: {Math.abs(difference * 100).toFixed(1)} percentage points</p>}</Card><Card><h2 className="font-semibold">Selected observation</h2>{!selected ? <p className="mt-3 text-sm text-[#64748B]">Click a chart point to inspect its supporting indicators.</p> : <><p className="mt-2 text-sm text-[#64748B]">{selected.lecture_minutes.toFixed(1)} minutes · {new Date(selected.observed_at).toLocaleTimeString()}</p><dl className="mt-4 space-y-2 text-sm"><Comparison label="Confidence" value={selected.confidence} /><Comparison label="Observation quality" value={selected.quality} /></dl><div className="mt-4"><p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">Supported indicators</p>{Object.keys(selected.indicators).length === 0 ? <p className="mt-2 text-sm text-[#64748B]">No indicator details were stored with this observation.</p> : <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-[#f5f7f4] p-3 text-xs leading-5">{JSON.stringify(selected.indicators, null, 2)}</pre>}</div></>}</Card></div></div>
    </>}
  </>
}

function Metric({ label, value }: { label: string; value: string }) { return <Card><p className="text-xs uppercase tracking-wide text-[#64748B]">{label}</p><p className="mt-2 font-semibold capitalize">{value}</p></Card> }
function Comparison({ label, value }: { label: string; value: number | null }) { return <div className="flex justify-between gap-3"><dt className="text-[#64748B]">{label}</dt><dd className="font-medium">{value == null ? 'No data' : `${(value * 100).toFixed(1)}%`}</dd></div> }
