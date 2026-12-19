import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

export function Pagination({
  page,
  totalPages,
  totalItems,
  onPageChange,
}: {
  page: number
  totalPages: number
  totalItems: number
  onPageChange: (nextPage: number) => void
}) {
  if (totalPages <= 1) return null
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
      <span>
        Page <strong className="text-[#1E293B]">{page}</strong> of <strong className="text-[#1E293B]">{totalPages}</strong> ·{' '}
        {totalItems} total
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-semibold text-[#334155] hover:bg-[#FDF2F4] disabled:opacity-40"
        >
          <ChevronLeft className="size-3.5" /> Prev
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-semibold text-[#334155] hover:bg-[#FDF2F4] disabled:opacity-40"
        >
          Next <ChevronRight className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

export function DataTable({
  headers,
  children,
  minWidth = 'min-w-[720px]',
}: {
  headers: ReactNode
  children: ReactNode
  minWidth?: string
}) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${minWidth} text-left text-sm`}>
        <thead className="border-b border-[#E2E8F0] bg-[#FAF9F6] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
          {headers}
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  )
}
