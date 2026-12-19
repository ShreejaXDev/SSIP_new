import { Search, X } from 'lucide-react'
import type { ReactNode } from 'react'

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search…',
  className = '',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#64748B]" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2.5 pl-9 pr-8 text-sm text-[#1E293B] outline-none transition focus:border-[#800020] focus:ring-2 focus:ring-[#FDF2F4]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#64748B] hover:bg-slate-100 hover:text-[#1E293B]"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

export function FilterPanel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs ${className}`}>
      <div className="flex flex-wrap items-end gap-3">{children}</div>
    </div>
  )
}
