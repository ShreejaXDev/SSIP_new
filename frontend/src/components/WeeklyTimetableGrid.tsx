import { memo, useMemo, useState } from 'react'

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
const SLOTS = [
  ['09:10', '10:10', '9:10 – 10:10 AM', '', ''],
  ['10:10', '11:10', '10:10 – 11:10 AM', '', ''],
  ['11:10', '12:10', '11:10 AM – 12:10 PM', 'break', 'Lunch Break'],
  ['12:10', '13:10', '12:10 – 1:10 PM', '', ''],
  ['13:10', '14:10', '1:10 – 2:10 PM', '', ''],
  ['14:10', '14:20', '2:10 – 2:20 PM', 'break', 'Short Break'],
  ['14:20', '15:20', '2:20 – 3:20 PM', '', ''],
  ['15:20', '16:20', '3:20 – 4:20 PM', '', ''],
]

// Display abbreviations for the supplied course catalog. Unknown courses use their title initials.
const SHORT_FORMS: Record<string, string> = {
  CSUC303: 'MCC', CSUE305: 'NLP', CSUC307: 'ISE', ITUC307: 'WIS',
  ITUC305: 'CC', CSUC305: 'CBT', CEUP303: 'SGP',
}
function initials(name?: string | null) {
  return name?.trim().split(/[\s.]+/).filter(Boolean).map(part => part[0].toUpperCase()).join('') || '—'
}
function shortForm(entry: GridEntry) {
  return (entry.subject_code && SHORT_FORMS[entry.subject_code]) || initials(entry.subject_name)
}
function facultyShort(entry: GridEntry) {
  return entry.faculty_abbreviation || initials(entry.faculty_name)
}
function matches(entry: GridEntry, day: number, start: string, end: string) {
  return entry.day_of_week === day && entry.starts_at.slice(0, 5) < end && entry.ends_at.slice(0, 5) > start
}
function SessionCell({
  entry,
  start,
  onSelect,
}: {
  entry: GridEntry
  start: string
  onSelect?: (entry: GridEntry) => void
}) {
  const practical = ['practical', 'laboratory'].includes(entry.lecture_type ?? '')
  const continued = entry.starts_at.slice(0, 5) < start
  const cardClasses = `w-full text-left rounded-md border px-1.5 py-1.5 text-[11px] leading-[1.3] sm:text-xs transition ${
    practical ? 'border-[#cbded1] bg-[#edf5ef]' : 'border-[#ead3da] bg-[#fbf0f3]'
  } ${onSelect ? 'cursor-pointer hover:ring-2 hover:ring-[#800020]/35 hover:shadow-xs' : ''}`

  const content = (
    <>
      <div className="break-words font-bold text-[#800020]">{entry.subject_code || '—'}</div>
      <div className="font-semibold text-[#263b31]">{shortForm(entry)}{practical ? ' (P)' : ''}</div>
      <div className="text-[#475569]">{entry.room || '—'}</div>
      <div className="font-medium text-[#334155]">{entry.batch ? `${entry.batch} — ` : ''}{facultyShort(entry)}</div>
      {continued && <div className="text-[10px] text-[#64748B]">Continued</div>}
    </>
  )

  if (onSelect) {
    return (
      <button type="button" onClick={() => onSelect(entry)} className={cardClasses}>
        {content}
      </button>
    )
  }
  return <div className={cardClasses}>{content}</div>
}

const WeeklyTimetableGrid = memo(function WeeklyTimetableGrid({
  entries,
  caption,
  onSelectEntry,
}: {
  entries: GridEntry[]
  caption?: string
  onSelectEntry?: (entry: GridEntry) => void
}) {
  const [day, setDay] = useState(0)
  const subjects = useMemo(
    () =>
      [...new Map(entries.filter(e => e.subject_code || e.subject_name).map(e => [e.subject_code || e.subject_name!, e])).values()]
        .sort((a, b) => (a.subject_code ?? '').localeCompare(b.subject_code ?? '')),
    [entries],
  )
  const faculty = useMemo(
    () =>
      [...new Map(entries.filter(e => e.faculty_name || e.faculty_abbreviation).map(e => [facultyShort(e) + '|' + (e.faculty_name ?? ''), e])).values()]
        .sort((a, b) => facultyShort(a).localeCompare(facultyShort(b))),
    [entries],
  )
  const slotGrid = useMemo(() => {
    const map = new Map<string, GridEntry[]>()
    for (const [start, end, , kind] of SLOTS) {
      if (kind) continue
      for (let d = 0; d < DAYS.length; d += 1) {
        map.set(`${d}-${start}`, entries.filter(e => matches(e, d, start, end)))
      }
    }
    return map
  }, [entries])

  function table(days: number[]) {
    return <table className="w-full table-fixed border-collapse text-left">
      <thead><tr className="bg-[#800020] text-white">
        <th scope="col" className="w-[18%] border border-[#a84b60] px-1.5 py-2 text-xs sm:w-[13%]">Time</th>
        {days.map(d => <th key={d} scope="col" className="border border-[#a84b60] px-1 py-2 text-center text-xs font-bold tracking-wide" title={DAYS[d]}>{DAYS[d].slice(0, 3).toUpperCase()}</th>)}
      </tr></thead>
      <tbody>{SLOTS.map(([start, , label, kind, breakLabel]) => <tr key={start}>
        <th scope="row" className={`border border-[#dce3df] px-1.5 py-2 text-[11px] font-semibold leading-tight sm:text-xs ${kind ? 'bg-[#f8edcf] text-[#75541e]' : 'bg-[#f4f6f3] text-[#334155]'}`}>{label}</th>
        {kind ? <td colSpan={days.length} className="border border-[#e9d9aa] bg-[#fbf1d9] px-2 py-2 text-center text-xs font-bold text-[#76551e]">{breakLabel || label}</td> :
          days.map(d => {
            const sessions = slotGrid.get(`${d}-${start}`) ?? []
            return <td key={d} className="border border-[#dce3df] bg-white p-1 align-top">
              {sessions.length ? <div className="space-y-1">{sessions.map(entry => <SessionCell key={entry.id} entry={entry} start={start} onSelect={onSelectEntry} />)}</div> :
                <div className="py-2 text-center text-xs text-[#a1aaa5]">—</div>}
            </td>
          })}
      </tr>)}</tbody>
    </table>
  }

  return <section className="space-y-5">
    <div className="overflow-hidden rounded-xl border border-[#dce3df] bg-white">
      {caption && <p className="border-b border-[#dce3df] px-3 py-2 text-sm font-semibold text-[#1E293B]">{caption}</p>}
      <div className="hidden md:block">{table([0, 1, 2, 3, 4, 5])}</div>
      <div className="md:hidden">
        <div className="grid grid-cols-3 gap-1 border-b border-[#dce3df] p-2" aria-label="Select day">
          {DAYS.map((name, index) => <button key={name} type="button" aria-pressed={day === index} onClick={() => setDay(index)}
            className={`rounded-md px-2 py-2 text-xs font-semibold ${day === index ? 'bg-[#800020] text-white' : 'bg-[#f4f6f3] text-[#475569]'}`}>{name.slice(0, 3)}</button>)}
        </div>
        {table([day])}
      </div>
    </div>
    <div className="rounded-xl border border-[#dce3df] bg-white p-4 sm:p-5">
      <h2 className="text-sm font-bold tracking-wide text-[#800020]">SUBJECT &amp; FACULTY REFERENCE</h2>
      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div><h3 className="mb-2 text-sm font-semibold text-[#334155]">Subject mapping</h3>
          <table className="w-full border-collapse text-left text-xs"><thead><tr className="bg-[#f4f6f3] text-[#475569]">
            <th className="border border-[#dce3df] p-2">Course Code</th><th className="border border-[#dce3df] p-2">Short Form</th><th className="border border-[#dce3df] p-2">Full Subject Name</th>
          </tr></thead><tbody>{subjects.map(e => <tr key={e.subject_code || e.subject_name}>
            <td className="border border-[#dce3df] p-2 font-semibold">{e.subject_code || '—'}</td><td className="border border-[#dce3df] p-2">{shortForm(e)}</td><td className="border border-[#dce3df] p-2">{e.subject_name || '—'}</td>
          </tr>)}</tbody></table>
        </div>
        <div><h3 className="mb-2 text-sm font-semibold text-[#334155]">Faculty mapping</h3>
          <table className="w-full border-collapse text-left text-xs"><thead><tr className="bg-[#f4f6f3] text-[#475569]">
            <th className="border border-[#dce3df] p-2">Faculty Abbreviation</th><th className="border border-[#dce3df] p-2">Full Faculty Name</th>
          </tr></thead><tbody>{faculty.map(e => <tr key={facultyShort(e) + '|' + e.faculty_name}>
            <td className="border border-[#dce3df] p-2 font-semibold">{facultyShort(e)}</td><td className="border border-[#dce3df] p-2">{e.faculty_name || '—'}</td>
          </tr>)}</tbody></table>
        </div>
      </div>
    </div>
  </section>
})

export default WeeklyTimetableGrid
