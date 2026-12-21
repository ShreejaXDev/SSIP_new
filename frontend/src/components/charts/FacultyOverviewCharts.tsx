import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartCard } from '../ui'

export type TrendPoint = {
  date: string
  subject: string
  division: string
  attendance_percentage: number
  engagement_score: number | null
}

export type DivisionDistributionPoint = {
  division_id: string
  division_name: string
  weekly_lectures: number
  students: number
}

export default function FacultyOverviewCharts({
  attendanceTrend,
  divisionDistribution,
}: {
  attendanceTrend: TrendPoint[]
  divisionDistribution: DivisionDistributionPoint[]
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <ChartCard
        title="Attendance & Engagement Trend"
        subtitle="Recent completed lectures (%)"
        empty={attendanceTrend.length === 0}
        emptyMessage="Complete at least one lecture to see attendance and engagement trends."
      >
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={attendanceTrend} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="attendance_percentage"
                name="Attendance %"
                stroke="#800020"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="engagement_score"
                name="Engagement %"
                stroke="#B45309"
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard
        title="Assigned Divisions Overview"
        subtitle="Weekly lectures and student strength per division"
        empty={divisionDistribution.length === 0}
        emptyMessage="No divisions assigned to your timetable yet."
      >
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={divisionDistribution} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis dataKey="division_name" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="students" name="Students" fill="#800020" radius={[6, 6, 0, 0]} />
              <Bar dataKey="weekly_lectures" name="Weekly Lectures" fill="#B45309" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
    </div>
  )
}
