import { useEffect, useState } from 'react'
import { Card, Notice, PageTitle } from '../components/FormBits'
import { api } from '../services/api'
import { errorMessage } from '../services/errors'

type Counts = { total_faculty: number; total_hods: number; total_students: number; total_departments: number; total_divisions: number; registered_classes: number }
const cards: [keyof Counts, string][] = [
  ['total_faculty', 'Faculty'], ['total_hods', 'HODs'], ['total_students', 'Students'],
  ['total_departments', 'Departments'], ['total_divisions', 'Divisions'], ['registered_classes', 'Registered classes'],
]

export default function DashboardPage() {
  const [counts, setCounts] = useState<Counts | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => { api.get<Counts>('/admin/dashboard').then(({ data }) => setCounts(data)).catch((reason) => setError(errorMessage(reason))).finally(() => setLoading(false)) }, [])

  return <>
    <PageTitle title="Overview" detail="A live summary of the institution's registered academic structure." />
    {error && <Notice tone="error">{error}</Notice>}
    {loading ? <p className="text-sm text-[#71827c]">Loading dashboard…</p> : counts && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards.map(([key, label]) => <Card key={key}><p className="text-sm text-[#71827c]">{label}</p><p className="mt-3 text-4xl font-semibold tracking-tight">{counts[key].toLocaleString()}</p></Card>)}</div>}
  </>
}
