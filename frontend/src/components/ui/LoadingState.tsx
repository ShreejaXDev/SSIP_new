export function LoadingState({ message = 'Loading data…', rows = 3 }: { message?: string; rows?: number }) {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
      <div className="mb-4 flex items-center gap-3 text-sm font-medium text-[#64748B]">
        <span className="inline-block size-4 animate-spin rounded-full border-2 border-[#F8C8D1] border-t-[#800020]" />
        <span>{message}</span>
      </div>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
    </div>
  )
}
