import { Navigate, Route, Routes } from 'react-router-dom'
import AdminLayout from './layouts/AdminLayout'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import AcademicStructurePage from './pages/AcademicStructurePage'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/LoginPage'
import ProfilePage from './pages/ProfilePage'
import StaffPage from './pages/StaffPage'
import StudentsPage from './pages/StudentsPage'
import FacultyLayout from './layouts/FacultyLayout'
import FacultyDashboardPage from './pages/FacultyDashboardPage'
import ClassroomPage from './pages/ClassroomPage'
import ReportsPage from './pages/ReportsPage'
import StudentReportPage from './pages/StudentReportPage'
import HistoryPage from './pages/HistoryPage'
import LectureReportPage from './pages/LectureReportPage'
import HodDashboardPage from './pages/HodDashboardPage'
import DepartmentTimetablePage from './pages/DepartmentTimetablePage'
import HodStudentsPage from './pages/HodStudentsPage'
import HodFacultyPage from './pages/HodFacultyPage'
import LandingPage from './pages/LandingPage'

function AdminRoutes() {
  const { user, loading } = useAuth()
  if (loading) return <div className="grid min-h-screen place-items-center bg-[#FAFAFA] text-sm text-[#64748B]">Checking your session…</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') return <div className="grid min-h-screen place-items-center bg-[#FAFAFA] p-6 text-center text-[#1E293B]"><div><h1 className="text-2xl font-semibold">Admin access required</h1><p className="mt-2 text-sm text-[#64748B]">Your account does not have access to this panel.</p></div></div>
  return <Routes>
    <Route element={<AdminLayout />}>
      <Route index element={<DashboardPage />} />
      <Route path="faculty" element={<StaffPage kind="faculty" />} />
      <Route path="hods" element={<StaffPage kind="hod" />} />
      <Route path="students" element={<StudentsPage />} />
      <Route path="academic-structure" element={<AcademicStructurePage />} />
      <Route path="profile" element={<ProfilePage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>
}

function FacultyRoutes() {
  const { user, loading } = useAuth()
  if (loading) return <div className="grid min-h-screen place-items-center bg-[#FAFAFA] text-sm text-[#64748B]">Checking your session…</div>
  if (!user) return <Navigate to="/faculty/login" replace />
  if (user.role !== 'faculty') return <div className="grid min-h-screen place-items-center bg-[#FAFAFA] p-6 text-center text-[#1E293B]"><div><h1 className="text-2xl font-semibold">Faculty access required</h1><p className="mt-2 text-sm text-[#64748B]">Your account does not have access to this workspace.</p></div></div>
  return <Routes><Route element={<FacultyLayout />}>
    <Route index element={<FacultyDashboardPage />} />
    <Route path="timetable" element={<FacultyDashboardPage showGreeting={false} />} />
    <Route path="classroom/:entryId" element={<ClassroomPage />} />
    <Route path="reports" element={<ReportsPage />} />
    <Route path="reports/:sessionId" element={<LectureReportPage />} />
    <Route path="reports/:sessionId/students/:studentId" element={<StudentReportPage />} />
    <Route path="history" element={<HistoryPage />} />
    <Route path="profile" element={<ProfilePage />} />
    <Route path="*" element={<Navigate to="/faculty" replace />} />
  </Route></Routes>
}

function HodRoutes() {
  const { user, loading } = useAuth()
  if (loading) return <div className="grid min-h-screen place-items-center bg-[#FAFAFA] text-sm text-[#64748B]">Checking your session…</div>
  if (!user) return <Navigate to="/hod/login" replace />
  if (user.role !== 'hod') return <div className="grid min-h-screen place-items-center bg-[#FAFAFA] p-6 text-center text-[#1E293B]"><div><h1 className="text-2xl font-semibold">HOD access required</h1><p className="mt-2 text-sm text-[#64748B]">Your account does not have access to this workspace.</p></div></div>
  return <Routes><Route element={<FacultyLayout />}>
    <Route index element={<HodDashboardPage />} />
    <Route path="timetable" element={<FacultyDashboardPage showGreeting={false} />} />
    <Route path="classroom/:entryId" element={<ClassroomPage />} />
    <Route path="reports" element={<ReportsPage />} />
    <Route path="reports/:sessionId" element={<LectureReportPage />} />
    <Route path="reports/:sessionId/students/:studentId" element={<StudentReportPage />} />
    <Route path="history" element={<HistoryPage />} />
    <Route path="department-timetable" element={<DepartmentTimetablePage />} />
    <Route path="students" element={<HodStudentsPage />} />
    <Route path="faculty" element={<HodFacultyPage />} />
    <Route path="profile" element={<ProfilePage />} />
    <Route path="*" element={<Navigate to="/hod" replace />} />
  </Route></Routes>
}

export default function App() {
  return <AuthProvider><Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/faculty/login" element={<LoginPage />} />
    <Route path="/hod/login" element={<LoginPage />} />
    <Route path="/faculty/*" element={<FacultyRoutes />} />
    <Route path="/hod/*" element={<HodRoutes />} />
    <Route path="/admin/*" element={<AdminRoutes />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></AuthProvider>
}
