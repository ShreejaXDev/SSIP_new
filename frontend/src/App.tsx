import { AcademicStructurePage, AdminTimetablePage, ClassroomPage, DashboardPage, DepartmentTimetablePage, FacultyDashboardPage, HistoryPage, HodDashboardPage, HodFacultyPage, HodStudentsPage, LectureReportPage, ProfilePage, ReportsPage, StaffPage, StudentReportPage, StudentsPage } from './routePages'
import { Suspense, type ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import AdminLayout from './layouts/AdminLayout'
import FacultyLayout from './layouts/FacultyLayout'
import FacultyLoginPage from './pages/FacultyLoginPage'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'

function AdminRoutes() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#FAFAFA] text-sm text-[#64748B]">
        Checking your session…
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') {
    return (
      <div className="grid min-h-screen place-items-center bg-[#FAFAFA] p-6 text-center text-[#1E293B]">
        <div>
          <h1 className="font-academic text-2xl font-bold">Admin access required</h1>
          <p className="mt-2 text-sm text-[#64748B]">Your account does not have access to this panel.</p>
        </div>
      </div>
    )
  }
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={page(<DashboardPage />)} />
        <Route path="faculty" element={page(<StaffPage kind="faculty" />)} />
        <Route path="hods" element={page(<StaffPage kind="hod" />)} />
        <Route path="students" element={page(<StudentsPage />)} />
        <Route path="academic-structure" element={page(<AcademicStructurePage />)} />
        <Route path="timetable" element={page(<AdminTimetablePage />)} />
        <Route path="profile" element={page(<ProfilePage />)} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  )
}

function FacultyRoutes() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#FAFAFA] text-sm text-[#64748B]">
        Checking your session…
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'faculty') {
    return (
      <div className="grid min-h-screen place-items-center bg-[#FAFAFA] p-6 text-center text-[#1E293B]">
        <div>
          <h1 className="font-academic text-2xl font-bold">Faculty access required</h1>
          <p className="mt-2 text-sm text-[#64748B]">Your account does not have access to this workspace.</p>
        </div>
      </div>
    )
  }
  return (
    <Routes>
      <Route element={<FacultyLayout />}>
        <Route index element={page(<FacultyDashboardPage />)} />
        <Route path="timetable" element={page(<FacultyDashboardPage showGreeting={false} />)} />
        <Route path="classroom/:entryId" element={page(<ClassroomPage />)} />
        <Route path="reports" element={page(<ReportsPage />)} />
        <Route path="reports/:sessionId" element={page(<LectureReportPage />)} />
        <Route path="reports/:sessionId/students/:studentId" element={page(<StudentReportPage />)} />
        <Route path="history" element={page(<HistoryPage />)} />
        <Route path="profile" element={page(<ProfilePage />)} />
        <Route path="*" element={<Navigate to="/faculty" replace />} />
      </Route>
    </Routes>
  )
}

function HodRoutes() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#FAFAFA] text-sm text-[#64748B]">
        Checking your session…
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'hod') {
    return (
      <div className="grid min-h-screen place-items-center bg-[#FAFAFA] p-6 text-center text-[#1E293B]">
        <div>
          <h1 className="font-academic text-2xl font-bold">HOD access required</h1>
          <p className="mt-2 text-sm text-[#64748B]">Your account does not have access to this workspace.</p>
        </div>
      </div>
    )
  }
  return (
    <Routes>
      <Route element={<FacultyLayout />}>
        <Route index element={page(<HodDashboardPage />)} />
        <Route path="timetable" element={page(<FacultyDashboardPage showGreeting={false} />)} />
        <Route path="classroom/:entryId" element={page(<ClassroomPage />)} />
        <Route path="reports" element={page(<ReportsPage />)} />
        <Route path="reports/:sessionId" element={page(<LectureReportPage />)} />
        <Route path="reports/:sessionId/students/:studentId" element={page(<StudentReportPage />)} />
        <Route path="history" element={page(<HistoryPage />)} />
        <Route path="department-timetable" element={page(<DepartmentTimetablePage />)} />
        <Route path="students" element={page(<HodStudentsPage />)} />
        <Route path="faculty" element={page(<HodFacultyPage />)} />
        <Route path="profile" element={page(<ProfilePage />)} />
        <Route path="*" element={<Navigate to="/hod" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/faculty/login" element={<FacultyLoginPage />} />
        <Route path="/hod/login" element={<FacultyLoginPage intendedRole="hod" />} />
        <Route path="/admin/*" element={<AdminRoutes />} />
        <Route path="/faculty/*" element={<FacultyRoutes />} />
        <Route path="/hod/*" element={<HodRoutes />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  )
}

function PageLoading() {
  return <div role="status" aria-label="Loading page" className="mx-auto max-w-7xl space-y-4 p-6">
    <div className="h-7 w-56 animate-pulse rounded-lg bg-slate-200" />
    <div className="h-4 w-80 max-w-full animate-pulse rounded bg-slate-100" />
    <div className="grid gap-4 sm:grid-cols-3">{[0,1,2].map(i => <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-100" />)}</div>
  </div>
}

function page(element: ReactElement) { return <Suspense fallback={<PageLoading />}>{element}</Suspense> }
