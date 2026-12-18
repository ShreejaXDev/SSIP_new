import { Link, Route, Routes } from 'react-router-dom'

function Foundation() {
  return <main className="min-h-screen bg-[#f4f5f0] text-[#203330]">
    <header className="border-b border-[#dce3dd] bg-white/80">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-3 font-semibold tracking-tight">
          <span className="grid size-10 place-items-center rounded-xl bg-[#193d38] text-sm text-white">VD</span>
          <span>VargDarpan <span className="font-normal text-[#71827c]">2.0</span></span>
        </Link>
        <span className="rounded-full border border-[#dce3dd] px-3 py-1 text-xs text-[#63756f]">Foundation setup</span>
      </div>
    </header>
    <section className="mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-[1.2fr_.8fr] md:items-center">
      <div>
        <p className="mb-4 text-sm font-semibold uppercase tracking-[.18em] text-[#51756b]">Classroom intelligence platform</p>
        <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight md:text-6xl">A clear view of every classroom.</h1>
        <p className="mt-6 max-w-xl text-lg leading-8 text-[#657671]">VargDarpan brings attendance and academic insight into one thoughtful workspace. The application foundation is ready for the next development phase.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <span className="rounded-lg bg-[#193d38] px-5 py-3 text-sm font-medium text-white">Backend API configured</span>
          <span className="rounded-lg border border-[#d6dfd9] bg-white px-5 py-3 text-sm text-[#52635e]">Role-based foundation</span>
        </div>
      </div>
      <aside className="rounded-3xl border border-[#dce3dd] bg-white p-8 shadow-[0_20px_70px_-45px_#27423b]">
        <p className="text-sm font-medium text-[#61746d]">Project setup</p>
        <div className="mt-6 space-y-5">
          {[['01', 'React + TypeScript', 'Vite, Tailwind CSS, routing and charting'], ['02', 'FastAPI + SQLAlchemy', 'Typed API and relational data foundation'], ['03', 'Neon-ready PostgreSQL', 'Connection configured through environment']].map(([n, title, detail]) => <div key={n} className="flex gap-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#eef3ef] text-xs font-semibold text-[#45665c]">{n}</span>
            <div><h2 className="font-medium">{title}</h2><p className="mt-1 text-sm leading-6 text-[#7b8984]">{detail}</p></div>
          </div>)}
        </div>
      </aside>
    </section>
    <footer className="mx-auto max-w-6xl px-6 pb-8 text-xs text-[#89958f]">VargDarpan 2.0 · Application foundation</footer>
  </main>
}

export default function App() {
  return <Routes><Route path="*" element={<Foundation />} /></Routes>
}
