import { lazy } from 'react'
import { prefetchRouteData } from './services/queries'

export const AcademicStructurePage = lazy(() => import('./pages/AcademicStructurePage'))
export const AdminTimetablePage = lazy(() => import('./pages/AdminTimetablePage'))
export const ClassroomPage = lazy(() => import('./pages/ClassroomPage'))
export const DashboardPage = lazy(() => import('./pages/DashboardPage'))
export const DepartmentTimetablePage = lazy(() => import('./pages/DepartmentTimetablePage'))
export const FacultyDashboardPage = lazy(() => import('./pages/FacultyDashboardPage'))
export const HistoryPage = lazy(() => import('./pages/HistoryPage'))
export const TestingReportPage = lazy(() => import('./pages/TestingReportPage'))
export const HodDashboardPage = lazy(() => import('./pages/HodDashboardPage'))
export const HodFacultyPage = lazy(() => import('./pages/HodFacultyPage'))
export const HodStudentsPage = lazy(() => import('./pages/HodStudentsPage'))
export const LectureReportPage = lazy(() => import('./pages/LectureReportPage'))
export const ProfilePage = lazy(() => import('./pages/ProfilePage'))
export const ReportsPage = lazy(() => import('./pages/ReportsPage'))
export const StaffPage = lazy(() => import('./pages/StaffPage'))
export const StudentReportPage = lazy(() => import('./pages/StudentReportPage'))
export const StudentsPage = lazy(() => import('./pages/StudentsPage'))

const loaders: Record<string, () => Promise<unknown>> = {
  AcademicStructurePage: () => import('./pages/AcademicStructurePage'),
  AdminTimetablePage: () => import('./pages/AdminTimetablePage'),
  ClassroomPage: () => import('./pages/ClassroomPage'),
  DashboardPage: () => import('./pages/DashboardPage'),
  DepartmentTimetablePage: () => import('./pages/DepartmentTimetablePage'),
  FacultyDashboardPage: () => import('./pages/FacultyDashboardPage'),
  HistoryPage: () => import('./pages/HistoryPage'),
  HodDashboardPage: () => import('./pages/HodDashboardPage'),
  HodFacultyPage: () => import('./pages/HodFacultyPage'),
  HodStudentsPage: () => import('./pages/HodStudentsPage'),
  LectureReportPage: () => import('./pages/LectureReportPage'),
  ProfilePage: () => import('./pages/ProfilePage'),
  ReportsPage: () => import('./pages/ReportsPage'),
  StaffPage: () => import('./pages/StaffPage'),
  StudentReportPage: () => import('./pages/StudentReportPage'),
  StudentsPage: () => import('./pages/StudentsPage'),
}

export function preloadRouteChunk(path: string) {
  const parts = path.split('/').filter(Boolean)
  const section = parts[1] ?? ''
  let page = ''
  if (parts[0] === 'admin') {
    page = ({ faculty: 'StaffPage', hods: 'StaffPage', students: 'StudentsPage', 'academic-structure': 'AcademicStructurePage', timetable: 'AdminTimetablePage', profile: 'ProfilePage' } as Record<string, string>)[section] ?? 'DashboardPage'
  } else if (parts[0] === 'faculty' || parts[0] === 'hod') {
    page = ({ timetable: 'FacultyDashboardPage', classroom: 'ClassroomPage', reports: parts[2] ? (parts[3] === 'students' ? 'StudentReportPage' : 'LectureReportPage') : 'ReportsPage', history: 'HistoryPage', 'department-timetable': 'DepartmentTimetablePage', students: 'HodStudentsPage', faculty: 'HodFacultyPage', profile: 'ProfilePage' } as Record<string, string>)[section] ?? (parts[0] === 'hod' ? 'HodDashboardPage' : 'FacultyDashboardPage')
  }
  if (loaders[page]) void loaders[page]().catch(() => {})
}

export function preloadRoute(path: string) {
  preloadRouteChunk(path)
  prefetchRouteData(path)
}
