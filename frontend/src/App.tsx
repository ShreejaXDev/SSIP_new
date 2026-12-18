import { Navigate, Route, Routes } from 'react-router-dom'
import AdminLayout from './layouts/AdminLayout'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import AcademicStructurePage from './pages/AcademicStructurePage'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/LoginPage'
import ProfilePage from './pages/ProfilePage'
import StaffPage from './pages/StaffPage'
import StudentsPage from './pages/StudentsPage'

function AdminRoutes() {
  const { user, loading } = useAuth()
  if (loading) return <div className="grid min-h-screen place-items-center bg-[#f4f5f0] text-sm text-[#71827c]">Checking your session…</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') return <div className="grid min-h-screen place-items-center bg-[#f4f5f0] p-6 text-center text-[#203330]"><div><h1 className="text-2xl font-semibold">Admin access required</h1><p className="mt-2 text-sm text-[#71827c]">Your account does not have access to this panel.</p></div></div>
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

export default function App() {
  return <AuthProvider><Routes><Route path="/login" element={<LoginPage />} /><Route path="*" element={<AdminRoutes />} /></Routes></AuthProvider>
}
