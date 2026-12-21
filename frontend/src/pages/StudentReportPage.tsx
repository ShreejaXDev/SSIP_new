import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, BarChart3, User } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, Notice, secondaryButton } from '../components/FormBits'
import { ChartCard, DashboardSkeleton, PageHeader, StatusBadge, statusToneFor } from '../components/ui'
import { useAuth } from '../contexts/AuthContext'
import { errorMessage } from '../services/errors'
import { SUMMARY_STALE_MS, fetchGet, queryKeys } from '../services/queries'

type Observation = {
  observed_at: string
  lecture_minutes: number
  score: number | null
  confidence: number | null
  quality: number | null
  indicators: Record<string, unknown>
  tracker_id: string | null
}
type StudentBreakdown = {
  student: {
    id: string
    full_name: string
    enrollment_number: string
    roll_number: string
    profile_photo_url: string | null
  }
  lecture_session_id: string
  subject_name: string
  division_name: string
  lecture_date: string
  attendance_status: string
  engagement_score: number | null
  engagement_category: string
  observations: Observation[]
  previous_lecture_engagement: number | null
  average_historical_engagement: number | null
}

export default function StudentReportPage() {
  const { sessionId, studentId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const base = user?.role === 'hod' ? '/hod' : '/faculty'
  const [selected, setSelected] = useState<Observation | null>(null)

  const engagementQ = useQuery({
    queryKey: queryKeys.studentEngagement(sessionId ?? '', studentId ?? ''),
    queryFn: () => fetchGet<StudentBreakdown>(`/faculty/lectures/${sessionId}/students/${studentId}/engagement`),
    enabled: !!sessionId && !!studentId,
    staleTime: SUMMARY_STALE_MS,
  })
  const data = engagementQ.data ?? null
  const loading = engagementQ.isPending && !engagementQ.data
  const error = engagementQ.error ? errorMessage(engagementQ.error) : ''

  const difference =
    data?.engagement_score != null && data.previous_lecture_engagement != null
      ? data.engagement_score - data.previous_lecture_engagement
      : null

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Student Breakdown"
        eyebrowIcon={User}
        title={data ? data.student.full_name : 'Individual Student Report'}
        detail="Lecture-relative observations and historical comparison based strictly on saved records."
        actions={
          <button
            type="button"
            className={secondaryButton}
            onClick={() => navigate(`${base}/reports/${sessionId}`)}
          >
            <ArrowLeft className="size-4" />
            Back to Lecture Report
          </button>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}
      {loading && <DashboardSkeleton cards={4} charts={1} />}

      {data && (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <Card className="md:col-span-2">
              <div className="flex items-center gap-4">
                {data.student.profile_photo_url ? (
                  <img loading="lazy" decoding="async" src={data.student.profile_photo_url} alt="" className="size-14 rounded-2xl object-cover" />
                ) : (
                  <div className="grid size-14 place-items-center rounded-2xl bg-[#FDF2F4] text-lg font-bold text-[#800020] border border-[#F8C8D1]">
                    {data.student.full_name.slice(0, 1)}
                  </div>
                )}
                <div>
                  <h2 className="text-lg font-bold text-[#1E293B]">{data.student.full_name}</h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Roll {data.student.roll_number} · <span className="font-mono">{data.student.enrollment_number}</span>
                  </p>
                </div>
              </div>
            </Card>

            <Card>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Division · Subject</p>
              <p className="mt-2 font-semibold text-[#1E293B]">
                {data.division_name} · {data.subject_name}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">{new Date(data.lecture_date).toLocaleDateString()}</p>
            </Card>

            <Card>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Attendance</p>
              <div className="mt-2">
                <StatusBadge tone={statusToneFor(data.attendance_status)}>
                  {data.attendance_status.replaceAll('_', ' ')}
                </StatusBadge>
              </div>
            </Card>

            <Card>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Engagement</p>
              <p className="mt-2 text-lg font-bold text-[#1E293B]">
                {data.engagement_score == null ? 'Insufficient evidence' : `${(data.engagement_score * 100).toFixed(1)}%`}
              </p>
              <StatusBadge tone={statusToneFor(data.engagement_category)} className="mt-1">
                {data.engagement_category.replaceAll('_', ' ')}
              </StatusBadge>
            </Card>
          </div>

          <div className="grid items-start gap-5 xl:grid-cols-[1.4fr_.8fr]">
            <ChartCard
              title="Observation Timeline"
              subtitle="Click any plotted point to inspect its recorded indicators"
              empty={data.observations.filter((o) => o.score != null).length === 0}
              emptyMessage="No scored observations are available for this lecture."
            >
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data.observations.filter((o) => o.score != null)}
                    onClick={(state) => {
                      const payload = state?.activePayload?.[0]?.payload as Observation | undefined
                      if (payload) setSelected(payload)
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="lecture_minutes"
                      type="number"
                      domain={['dataMin', 'dataMax']}
                      tickFormatter={(v) => `${v}m`}
                    />
                    <YAxis domain={[0, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
                    <Tooltip
                      labelFormatter={(v) => `${v} minutes`}
                      formatter={(v: number) => [`${(v * 100).toFixed(1)}%`, 'Score']}
                    />
                    {[15, 30, 45, 60]
                      .filter((minute) => data.observations.some((o) => Math.floor(o.lecture_minutes / 15) * 15 === minute - 15))
                      .map((minute) => (
                        <ReferenceLine key={minute} x={minute} stroke="#CBD5E1" strokeDasharray="4 4" />
                      ))}
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke="#800020"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                      activeDot={{ r: 7 }}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <div className="space-y-5">
              <Card>
                <div className="mb-3 flex items-center gap-2">
                  <BarChart3 className="size-4 text-[#800020]" />
                  <h2 className="text-base font-bold text-[#1E293B]">Previous Lecture Comparison</h2>
                </div>
                <dl className="space-y-3 text-sm">
                  <Comparison label="Current lecture" value={data.engagement_score} />
                  <Comparison label="Previous lecture" value={data.previous_lecture_engagement} />
                  <Comparison label="Historical average" value={data.average_historical_engagement} />
                </dl>
                {difference != null && (
                  <p className={`mt-4 text-sm font-semibold ${difference >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {difference >= 0 ? 'Improvement' : 'Decline'}: {Math.abs(difference * 100).toFixed(1)} percentage points
                  </p>
                )}
              </Card>

              <Card>
                <h2 className="text-base font-bold text-[#1E293B]">Selected Observation</h2>
                {!selected ? (
                  <p className="mt-2 text-sm text-[#64748B]">Click a chart point to inspect its supporting indicators.</p>
                ) : (
                  <>
                    <p className="mt-2 text-xs text-[#64748B]">
                      {selected.lecture_minutes.toFixed(1)} minutes · {new Date(selected.observed_at).toLocaleTimeString()}
                    </p>
                    <dl className="mt-4 space-y-2 text-sm">
                      <Comparison label="Confidence" value={selected.confidence} />
                      <Comparison label="Observation quality" value={selected.quality} />
                    </dl>
                    <div className="mt-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Supported Indicators</p>
                      {Object.keys(selected.indicators).length === 0 ? (
                        <p className="mt-2 text-xs text-[#64748B]">No indicator details stored.</p>
                      ) : (
                        <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-[#FAF9F6] p-3 text-xs leading-5 border border-[#E2E8F0]">
                          {JSON.stringify(selected.indicators, null, 2)}
                        </pre>
                      )}
                    </div>
                  </>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function Comparison({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-[#64748B]">{label}</dt>
      <dd className="font-semibold text-[#1E293B]">{value == null ? 'No data' : `${(value * 100).toFixed(1)}%`}</dd>
    </div>
  )
}
