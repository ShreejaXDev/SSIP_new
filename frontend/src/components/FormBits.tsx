import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

export function PageTitle({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-5">
      <div>
        <h1 className="font-academic text-2xl font-bold tracking-tight text-[#1E293B] sm:text-3xl">{title}</h1>
        <p className="mt-1.5 text-sm text-[#64748B]">{detail}</p>
      </div>
      {action}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs ${className}`}>{children}</section>
}

export function Field({ label, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className={`block text-xs font-semibold uppercase tracking-wide text-[#475569] ${className}`}>
      {label}
      <input
        {...props}
        className="mt-1.5 block w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-normal normal-case tracking-normal text-[#1E293B] outline-none transition focus:border-[#800020] focus:ring-2 focus:ring-[#FDF2F4]"
      />
    </label>
  )
}

export function SelectField({
  label,
  children,
  className = '',
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className={`block text-xs font-semibold uppercase tracking-wide text-[#475569] ${className}`}>
      {label}
      <select
        {...props}
        className="mt-1.5 block w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm font-normal normal-case tracking-normal text-[#1E293B] outline-none transition focus:border-[#800020] focus:ring-2 focus:ring-[#FDF2F4]"
      >
        {children}
      </select>
    </label>
  )
}

export function Notice({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'error' | 'success' }) {
  const style =
    tone === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : tone === 'success'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
        : 'border-[#E2E8F0] bg-[#FAF9F6] text-[#475569]'
  return (
    <p role="status" className={`rounded-xl border px-4 py-3 text-sm font-medium ${style}`}>
      {children}
    </p>
  )
}

export const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#800020] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#5A0B1A] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer'
export const secondaryButton =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#334155] transition hover:bg-[#FDF2F4] hover:border-[#F8C8D1] disabled:opacity-50 cursor-pointer'
