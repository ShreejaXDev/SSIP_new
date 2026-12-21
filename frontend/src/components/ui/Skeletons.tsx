import { useIsFetching } from '@tanstack/react-query'

export function TopFetchingBar() {
  const fetching = useIsFetching()
  if (fetching === 0) return null
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-0.5 overflow-hidden bg-[#FDF2F4]"
    >
      <div className="h-full w-1/3 animate-[shimmer_1s_ease-in-out_infinite] bg-[#800020]" />
    </div>
  )
}

export function DashboardSkeleton({ cards = 6, charts = 2 }: { cards?: number; charts?: number }) {
  return (
    <div role="status" aria-label="Loading dashboard" className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2.5 flex-1">
                <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
                <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-200" />
                <div className="h-3 w-36 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="size-10 animate-pulse rounded-xl bg-[#FDF2F4]" />
            </div>
          </div>
        ))}
      </div>

      {charts > 0 && (
        <div className={`grid gap-5 ${charts === 3 ? 'xl:grid-cols-3' : 'lg:grid-cols-2'}`}>
          {Array.from({ length: charts }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="mb-4 space-y-2">
                <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-64 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="h-60 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-3">
        <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-11 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  )
}

export function TablePageSkeleton({ rows = 6, withSummary = false }: { rows?: number; withSummary?: boolean }) {
  return (
    <div role="status" aria-label="Loading records" className="space-y-5">
      {withSummary && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-xs space-y-2">
              <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
              <div className="h-7 w-14 animate-pulse rounded-lg bg-slate-200" />
            </div>
          ))}
        </div>
      )}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap gap-3">
          <div className="h-10 min-w-[220px] flex-1 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-10 w-44 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-10 w-40 animate-pulse rounded-xl bg-slate-100" />
        </div>
      </div>
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-3">
        <div className="h-10 animate-pulse rounded-xl bg-[#FAF9F6] border border-[#E2E8F0]" />
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  )
}

export function TimetableSkeleton() {
  return (
    <div role="status" aria-label="Loading timetable" className="space-y-5">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-3">
        <div className="h-9 animate-pulse rounded-xl bg-[#800020]/15" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="grid grid-cols-7 gap-2">
            {Array.from({ length: 7 }).map((_, j) => (
              <div key={j} className="h-14 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export function CardGridSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div role="status" aria-label="Loading cards" className="grid gap-5 md:grid-cols-2">
      {Array.from({ length: cards }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="size-14 animate-pulse rounded-2xl bg-[#FDF2F4]" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
              <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="h-4 animate-pulse rounded bg-slate-100" />
            <div className="h-4 animate-pulse rounded bg-slate-100" />
          </div>
          <div className="h-8 animate-pulse rounded-lg bg-slate-100" />
        </div>
      ))}
    </div>
  )
}

export function AppShellSkeleton() {
  return (
    <div role="status" aria-label="Checking session" className="min-h-screen bg-[#FAFAFA] md:pl-64">
      <aside className="hidden md:flex fixed left-0 top-0 h-screen w-64 flex-col border-r border-[#E2E8F0] bg-white p-5 space-y-5">
        <div className="h-10 w-44 animate-pulse rounded-xl bg-slate-200" />
        <div className="space-y-2.5 pt-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      </aside>
      <header className="h-16 border-b border-[#E2E8F0] bg-white px-6 flex items-center justify-between">
        <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
        <div className="h-6 w-20 animate-pulse rounded-full bg-[#FDF2F4]" />
      </header>
      <div className="mx-auto max-w-7xl p-6">
        <DashboardSkeleton cards={3} charts={0} />
      </div>
    </div>
  )
}
