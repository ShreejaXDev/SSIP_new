import { Fragment, memo, useMemo } from 'react'

export type GridEntry = {
  id: string
  day_of_week: number
  starts_at: string
  ends_at: string
  room: string | null
  lecture_type?: string | null
  batch?: string | null
  notes?: string | null
  faculty_name?: string | null
  faculty_abbreviation?: string | null
  subject_code?: string | null
  subject_name?: string | null
  division_name?: string | null
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const COLUMNS = [
  { key: 's1', label: '9:10 AM – 10:10 AM', start: '09:10', end: '10:10', kind: 'slot' as const },
  { key: 's2', label: '10:10 AM – 11:10 AM', start: '10:10', end: '11:10', kind: 'slot' as const },
  { key: 's3', label: '11:10 AM – 12:10 PM', start: '11:10', end: '12:10', kind: 'slot' as const },
  { key: 'lunch', label: 'Lunch Break', start: '12:10', end: '13:10', kind: 'break' as const },
  { key: 's4', label: '12:10 PM – 01:10 PM', start: '12:10', end: '13:10', kind: 'slot' as const },
  { key: 's5', label: '01:10 PM – 02:10 PM', start: '13:10', end: '14:10', kind: 'slot' as const },
  { key: 'short', label: 'Short Break', start: '14:10', end: '14:20', kind: 'break' as const },
  { key: 's6', label: '02:20 PM – 03:20 PM', start: '14:20', end: '15:20', kind: 'slot' as const },
  { key: 's7', label: '03:20 PM – 04:20 PM', start: '15:20', end: '16:20', kind: 'slot' as const },
]

const SLOT_COLUMNS = COLUMNS.filter((c) => c.kind === 'slot')
const START_TO_COL_IDX = new Map(COLUMNS.map((c, idx) => (c.kind === 'slot' ? [c.start, idx] : ['', -1])))
const END_TO_COL_IDX = new Map(COLUMNS.map((c, idx) => (c.kind === 'slot' ? [c.end, idx] : ['', -1])))

function hhmm(value: string) {
  return value.slice(0, 5)
}

function spanCount(entry: GridEntry) {
  const start = START_TO_COL_IDX.get(hhmm(entry.starts_at)) ?? -1
  const end = END_TO_COL_IDX.get(hhmm(entry.ends_at)) ?? -1
  if (start < 0 || end < 0) return 1
  return COLUMNS.slice(start, end + 1).filter((column) => column.kind === 'slot').length
}

function typeLabel(value?: string | null) {
  if (!value || value === 'theory') return 'Theory'
  if (value === 'practical') return 'Practical'
  if (value === 'laboratory') return 'Laboratory'
  return 'Other'
}

const WeeklyTimetableGrid = memo(function WeeklyTimetableGrid({
  entries,
  caption,
}: {
  entries: GridEntry[]
  caption?: string
}) {
  const indexed = useMemo(() => {
    const byDay = new Map<number, Map<string, GridEntry[]>>()
    for (const entry of entries) {
      let dayMap = byDay.get(entry.day_of_week)
      if (!dayMap) {
        dayMap = new Map<string, GridEntry[]>()
        byDay.set(entry.day_of_week, dayMap)
      }
      const startKey = hhmm(entry.starts_at)
      const list = dayMap.get(startKey)
      if (list) list.push(entry)
      else dayMap.set(startKey, [entry])
    }
    return byDay
  }, [entries])

  return (
    <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
      {caption && <p className="border-b border-[#E2E8F0] px-4 py-3 text-sm font-semibold text-[#1E293B]">{caption}</p>}
      <table className="min-w-[1180px] w-full border-collapse text-left">
        <thead>
          <tr className="bg-[#800020] text-white">
            <th className="sticky left-0 z-10 bg-[#800020] px-3 py-3 text-xs font-bold uppercase tracking-wide">Day / Time</th>
            {COLUMNS.map((column) => (
              <th key={column.key} className={`px-2 py-3 text-center text-[11px] font-bold ${column.kind === 'break' ? 'bg-[#5C0018] w-16' : ''}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DAYS.map((day, dayIndex) => {
            const dayMap = indexed.get(dayIndex)
            const occupied = new Set<string>()
            return (
              <tr key={day} className="align-top">
                <th className="sticky left-0 z-10 border border-[#E2E8F0] bg-[#FAF9F6] px-3 py-3 text-sm font-bold text-[#1E293B]">{day}</th>
                {COLUMNS.map((column, columnIndex) => {
                  if (column.kind === 'break') {
                    if (dayIndex > 0) return null
                    return (
                      <td
                        key={column.key}
                        rowSpan={DAYS.length}
                        className="border border-[#E2E8F0] bg-[#F8E8C8] px-1 py-3 text-center text-[11px] font-bold uppercase tracking-wide text-[#800020]"
                        style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                      >
                        {column.label}
                      </td>
                    )
                  }
                  if (occupied.has(`${dayIndex}-${column.key}`)) return null
                  const starting = dayMap?.get(column.start)
                  if (!starting || starting.length === 0) {
                    return <td key={column.key} className="border border-[#E2E8F0] bg-white px-2 py-3 text-center text-xs text-[#94A3B8]">—</td>
                  }
                  const span = Math.max(...starting.map(spanCount))
                  const startSlotPos = SLOT_COLUMNS.findIndex((s) => s.key === column.key)
                  for (let offset = 0; offset < span; offset += 1) {
                    const next = SLOT_COLUMNS[startSlotPos + offset]
                    if (next) occupied.add(`${dayIndex}-${next.key}`)
                  }
                  void columnIndex
                  return (
                    <td key={column.key} colSpan={span} className="border border-[#E2E8F0] bg-[#FFFDFB] px-2 py-2">
                      <div className="space-y-2">
                        {starting.map((entry) => (
                          <Fragment key={entry.id}>
                            <div className="rounded-lg border border-[#F8C8D1] bg-[#FDF2F4] px-2 py-1.5">
                              <p className="text-[11px] font-bold text-[#800020]">
                                {entry.subject_code ?? ''} {entry.subject_name ? `· ${entry.subject_name}` : ''}
                              </p>
                              <p className="text-[11px] text-[#334155]">
                                {typeLabel(entry.lecture_type)}
                                {entry.batch ? ` · Batch ${entry.batch}` : ''}
                              </p>
                              <p className="text-[11px] text-[#475569]">
                                {entry.faculty_abbreviation ? `${entry.faculty_abbreviation} · ` : ''}
                                {entry.faculty_name ?? 'Faculty to be confirmed'}
                              </p>
                              <p className="text-[11px] text-[#64748B]">
                                {entry.room ? `Room ${entry.room}` : 'Room not listed'}
                                {entry.division_name ? ` · ${entry.division_name}` : ''}
                              </p>
                              {entry.notes && <p className="mt-1 text-[10px] text-[#B45309]">{entry.notes}</p>}
                            </div>
                          </Fragment>
                        ))}
                      </div>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
})

export default WeeklyTimetableGrid
