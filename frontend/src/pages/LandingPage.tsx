import { Link } from 'react-router-dom'

const features = [
  { icon: '01', title: 'Reliable attendance', text: 'Run a structured attendance window, review the class list, and make authorized corrections before finalizing.' },
  { icon: '02', title: 'Lecture insights', text: 'Bring attendance, lecture history, and available engagement evidence together in clear reports.' },
  { icon: '03', title: 'Department visibility', text: 'Give HODs department-scoped oversight of schedules, faculty, students, and lecture activity.' },
]

export default function LandingPage() {
  return <div className="min-h-screen overflow-hidden bg-[#fbfaf8] text-[#17241f]">
    <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
      <a href="#home" className="flex items-center gap-3"><img src="/logo.png" alt="VargDarpan" className="size-12 object-contain" /><span className="text-lg font-semibold tracking-tight">VargDarpan <span className="font-normal text-[#718078]">2.0</span></span></a>
      <nav className="hidden items-center gap-8 text-sm text-[#52625a] md:flex"><a className="hover:text-[#800020]" href="#home">Home</a><a className="hover:text-[#800020]" href="#features">Features</a><a className="hover:text-[#800020]" href="#about">About</a></nav>
      <Link to="/login" className="rounded-full bg-[#800020] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#5a0b1a]">Login <span aria-hidden="true">→</span></Link>
    </header>

    <main>
      <section id="home" className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-12 lg:grid-cols-[1.02fr_.98fr] lg:px-8 lg:pb-28 lg:pt-16">
        <div className="absolute -left-48 top-12 size-[28rem] rounded-full bg-[#e8eee9] blur-3xl" />
        <div className="relative z-[1]">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#dce5de] bg-white/80 px-3 py-1.5 text-xs font-semibold tracking-wide text-[#52685d]"><span className="size-2 rounded-full bg-[#8c223c]" /> CLASSROOMS, MADE CLEARER</div>
          <h1 className="mt-6 max-w-2xl text-5xl font-semibold leading-[1.08] tracking-[-.045em] sm:text-6xl lg:text-[4.35rem]">A clearer view of <span className="text-[#800020]">every classroom.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-[#596960] sm:text-lg">VargDarpan brings lecture attendance, academic coordination, and classroom reporting into one thoughtful workspace for institutions.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3"><Link to="/login" className="rounded-full bg-[#800020] px-6 py-3 text-sm font-semibold text-white shadow-md shadow-[#800020]/15 transition hover:-translate-y-0.5 hover:bg-[#5a0b1a]">Continue to login <span aria-hidden="true">→</span></Link><a href="#features" className="rounded-full border border-[#d6dfd8] bg-white px-6 py-3 text-sm font-semibold text-[#34463c] hover:bg-[#f3f6f3]">Explore platform</a></div>
          <div className="mt-10 flex items-center gap-3 text-sm text-[#697970]"><div className="flex -space-x-2"><span className="grid size-8 place-items-center rounded-full border-2 border-[#fbfaf8] bg-[#f0dfe3] text-xs">A</span><span className="grid size-8 place-items-center rounded-full border-2 border-[#fbfaf8] bg-[#e1e9e2] text-xs">H</span><span className="grid size-8 place-items-center rounded-full border-2 border-[#fbfaf8] bg-[#eee8dc] text-xs">F</span></div><span>One connected workspace for academic teams</span></div>
        </div>

        <div className="relative mx-auto w-full max-w-[600px] lg:ml-auto">
          <div className="absolute -right-8 -top-10 size-44 rounded-full bg-[#f2e4e8] blur-2xl" />
          <div className="relative rounded-[2rem] border border-white bg-gradient-to-br from-[#e5ede7] via-[#f4f1eb] to-[#eadde1] p-4 shadow-[0_30px_90px_-38px_rgba(60,37,43,.32)] sm:p-7">
            <div className="absolute right-10 top-9 size-20 rounded-full bg-[#f9f4e7] opacity-70 blur-sm" />
            <div className="relative overflow-hidden rounded-[1.4rem] border border-white/80 bg-white/90 shadow-xl shadow-[#30483b]/10 backdrop-blur">
              <div className="flex items-center justify-between border-b border-[#edf0ec] px-5 py-4"><div className="flex items-center gap-3"><img src="/logo.png" alt="" className="size-8 object-contain"/><div><p className="text-sm font-semibold">Class overview</p><p className="text-[11px] text-[#7c8981]">Academic workspace</p></div></div><span className="rounded-full bg-[#eef5ef] px-2.5 py-1 text-[10px] font-semibold text-[#486a52]">LIVE VIEW</span></div>
              <div className="grid grid-cols-3 gap-2.5 p-4 sm:gap-3 sm:p-5"><Metric label="Attendance" value="Tracked" color="burgundy"/><Metric label="Timetable" value="Organized" color="green"/><Metric label="Reports" value="Available" color="sand"/></div>
              <div className="px-4 pb-5 sm:px-5"><div className="rounded-xl border border-[#edf0ec] bg-[#fcfcfa] p-4"><div className="flex items-center justify-between"><div><p className="text-xs font-semibold">Lecture activity</p><p className="mt-1 text-[10px] text-[#8b968f]">A simple view of the day</p></div><span className="text-[10px] text-[#8b968f]">TODAY</span></div><div className="mt-5 flex h-28 items-end gap-2.5">{[42,68,51,82,62,94,72,58,78,48,65,86].map((height,i)=><div key={i} className="flex-1 rounded-t-md" style={{height:`${height}%`,background:i===5?'#800020':i%3===0?'#b7cabe':'#dce6dd'}} />)}</div><div className="mt-3 flex justify-between text-[9px] text-[#a0aaa3]"><span>08:00</span><span>10:00</span><span>12:00</span><span>14:00</span><span>16:00</span></div></div></div>
            </div>
            <div className="relative mt-3 grid grid-cols-2 gap-3"><div className="rounded-xl border border-white/80 bg-white/80 p-3 shadow-sm backdrop-blur"><p className="text-[10px] font-medium text-[#78867e]">ACADEMIC STRUCTURE</p><p className="mt-1 text-xs font-semibold">Departments · classes · subjects</p></div><div className="rounded-xl border border-white/80 bg-white/80 p-3 shadow-sm backdrop-blur"><p className="text-[10px] font-medium text-[#78867e]">ROLE-BASED ACCESS</p><p className="mt-1 text-xs font-semibold">Admin · HOD · Faculty</p></div></div>
          </div>
          <div className="absolute -bottom-5 -left-5 hidden rounded-xl border border-white bg-white px-4 py-3 shadow-lg sm:block"><p className="text-[10px] uppercase tracking-wide text-[#87938c]">Designed for</p><p className="mt-1 text-sm font-semibold">Connected academic teams</p></div>
        </div>
      </section>

      <section id="features" className="border-y border-[#e9ede8] bg-white py-16 sm:py-20"><div className="mx-auto max-w-7xl px-5 lg:px-8"><div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#800020]">One platform, clear workflows</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">The tools your academic day needs.</h2><p className="mt-3 leading-7 text-[#66746c]">Purpose-built workflows help teams coordinate classes and understand the records the institution actually has.</p></div><div className="mt-9 grid gap-4 md:grid-cols-3">{features.map((item)=><article key={item.title} className="rounded-2xl border border-[#e8ece8] bg-[#fcfcfa] p-6 transition hover:-translate-y-1 hover:shadow-lg hover:shadow-[#1e3528]/5"><span className="grid size-10 place-items-center rounded-xl bg-[#f7e9ed] text-xs font-bold text-[#800020]">{item.icon}</span><h3 className="mt-5 text-lg font-semibold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-[#6a776f]">{item.text}</p></article>)}</div></div></section>

      <section id="about" className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-16 sm:py-20 lg:grid-cols-[.8fr_1.2fr] lg:px-8"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#800020]">Built around the academic workflow</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">From scheduled class to useful report.</h2></div><div className="grid gap-3 sm:grid-cols-3">{[['01','Set up','Manage academic structure and role access.'],['02','Coordinate','Use assigned timetables and lecture sessions.'],['03','Review','Read attendance and available evidence in reports.']].map(([n,title,desc])=><div key={n} className="border-l-2 border-[#d8b7c0] pl-4"><span className="text-xs font-bold text-[#800020]">{n}</span><h3 className="mt-2 font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-[#718078]">{desc}</p></div>)}</div></section>
    </main>
    <footer className="border-t border-[#e5eae5] bg-[#f4f6f2]"><div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-7 text-sm sm:flex-row sm:items-center sm:justify-between lg:px-8"><a href="#home" className="flex items-center gap-2 font-semibold"><img src="/logo.png" alt="" className="size-8 object-contain"/>VargDarpan 2.0</a><p className="text-xs text-[#758179]">Classroom coordination and academic insight.</p><Link to="/login" className="font-semibold text-[#800020]">Choose your role and sign in →</Link></div></footer>
  </div>
}

function Metric({label,value,color}:{label:string;value:string;color:'burgundy'|'green'|'sand'}) {
  const styles={burgundy:'bg-[#f8edf0] text-[#800020]',green:'bg-[#eef4ef] text-[#46634e]',sand:'bg-[#f5f1e8] text-[#806c43]'}
  return <div className="rounded-xl border border-[#edf0ec] bg-white p-3"><span className={`grid size-7 place-items-center rounded-lg text-[10px] font-bold ${styles[color]}`}>✓</span><p className="mt-3 text-[10px] text-[#89948d]">{label}</p><p className="mt-1 text-xs font-semibold">{value}</p></div>
}
