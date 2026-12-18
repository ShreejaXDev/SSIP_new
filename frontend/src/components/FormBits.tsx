import type { InputHTMLAttributes, ReactNode } from 'react'

export function PageTitle({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-semibold tracking-tight">{title}</h1><p className="mt-2 text-sm text-[#72817b]">{detail}</p></div>{action}</div>
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm ${className}`}>{children}</section>
}

export function Field({ label, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className={`block text-sm font-medium text-[#334155] ${className}`}>{label}<input {...props} className="mt-1.5 block w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 text-sm text-[#1E293B] outline-none transition focus:border-[#800020] focus:ring-2 focus:ring-[#FDF2F4]" /></label>
}

export function SelectField({ label, children, className = '', ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return <label className={`block text-sm font-medium text-[#334155] ${className}`}>{label}<select {...props} className="mt-1.5 block w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 text-sm text-[#1E293B] outline-none focus:border-[#800020]">{children}</select></label>
}

export function Notice({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'error' | 'success' }) {
  const style = tone === 'error' ? 'border-rose-200 bg-rose-50 text-rose-800' : tone === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-[#E2E8F0] bg-[#f7f8f6] text-[#657671]'
  return <p role="status" className={`rounded-lg border px-3.5 py-3 text-sm ${style}`}>{children}</p>
}

export const primaryButton = 'rounded-lg bg-[#800020] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#5A0B1A] disabled:cursor-not-allowed disabled:opacity-50'
export const secondaryButton = 'rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#FDF2F4] disabled:opacity-50'
