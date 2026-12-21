import { api } from './api'
import { queryClient } from '../lib/queryClient'

export const REFERENCE_STALE_MS = 5 * 60_000
export const DIRECTORY_STALE_MS = 2 * 60_000
export const SUMMARY_STALE_MS = 60_000

export const queryKeys = {
  adminDashboard: ['admin', 'dashboard'] as const,
  adminFaculty: ['admin', 'faculty'] as const,
  adminHods: ['admin', 'hods'] as const,
  students: (params?: { division_id?: string; academic_year_id?: string; semester_id?: string }) =>
    ['students', params ?? {}] as const,
  departments: ['departments'] as const,
  academicYears: ['academic-years'] as const,
  semesters: ['semesters'] as const,
  divisions: ['divisions'] as const,
  batches: ['batches'] as const,
  subjects: ['subjects'] as const,
  facultyAssignments: ['faculty-assignments'] as const,
  timetable: (params?: Record<string, string>) => ['timetable', params ?? {}] as const,
  timetableSlots: ['timetable', 'slots'] as const,
  hodDashboard: ['hod', 'dashboard'] as const,
  hodFaculty: ['hod', 'faculty'] as const,
  facultyDashboard: ['faculty', 'dashboard'] as const,
  facultyTimetable: ['faculty', 'timetable'] as const,
  sessionPolicy: ['faculty', 'session-policy'] as const,
  testingSessions: ['faculty', 'testing-sessions'] as const,
  testingSessionDetail: (sessionId: string) => ['faculty', 'testing-session', sessionId] as const,
  facultyHistory: (params?: Record<string, string>) => ['faculty', 'history', params ?? {}] as const,
  facultyReports: ['faculty', 'reports'] as const,
  lectureReport: (sessionId: string) => ['faculty', 'lecture-report', sessionId] as const,
  studentEngagement: (sessionId: string, studentId: string) =>
    ['faculty', 'student-engagement', sessionId, studentId] as const,
}

export async function fetchGet<T>(url: string, params?: Record<string, string>): Promise<T> {
  const { data } = await api.get<T>(url, params ? { params } : undefined)
  return data
}

function prefetchIfToken(key: readonly unknown[], url: string, staleTime: number, params?: Record<string, string>) {
  if (!sessionStorage.getItem('access_token')) return
  void queryClient.prefetchQuery({
    queryKey: key,
    queryFn: () => fetchGet(url, params),
    staleTime,
  })
}

export function prefetchRouteData(path: string) {
  if (!sessionStorage.getItem('access_token')) return
  const parts = path.split('/').filter(Boolean)
  const role = parts[0]
  const section = parts[1] ?? ''

  if (role === 'admin') {
    if (!section) {
      prefetchIfToken(queryKeys.adminDashboard, '/admin/dashboard', SUMMARY_STALE_MS)
      return
    }
    if (section === 'faculty') {
      prefetchIfToken(queryKeys.adminFaculty, '/admin/faculty', DIRECTORY_STALE_MS)
      prefetchIfToken(queryKeys.departments, '/departments', REFERENCE_STALE_MS)
      return
    }
    if (section === 'hods') {
      prefetchIfToken(queryKeys.adminHods, '/admin/hods', DIRECTORY_STALE_MS)
      prefetchIfToken(queryKeys.departments, '/departments', REFERENCE_STALE_MS)
      return
    }
    if (section === 'students') {
      prefetchIfToken(queryKeys.students(), '/students', DIRECTORY_STALE_MS)
      prefetchIfToken(queryKeys.departments, '/departments', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.divisions, '/divisions', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.batches, '/batches', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.academicYears, '/academic-years', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.semesters, '/semesters', REFERENCE_STALE_MS)
      return
    }
    if (section === 'academic-structure') {
      prefetchIfToken(queryKeys.departments, '/departments', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.academicYears, '/academic-years', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.semesters, '/semesters', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.divisions, '/divisions', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.subjects, '/subjects', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.adminFaculty, '/admin/faculty', DIRECTORY_STALE_MS)
      prefetchIfToken(queryKeys.facultyAssignments, '/faculty-assignments', DIRECTORY_STALE_MS)
      return
    }
    if (section === 'timetable') {
      prefetchIfToken(queryKeys.divisions, '/divisions', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.academicYears, '/academic-years', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.semesters, '/semesters', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.adminFaculty, '/admin/faculty', DIRECTORY_STALE_MS)
      prefetchIfToken(queryKeys.subjects, '/subjects', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.timetable(), '/timetable', DIRECTORY_STALE_MS)
      prefetchIfToken(queryKeys.timetableSlots, '/timetable/slots', REFERENCE_STALE_MS)
      return
    }
  }

  if (role === 'faculty' || role === 'hod') {
    if (!section) {
      if (role === 'hod') {
        prefetchIfToken(queryKeys.hodDashboard, '/hod/dashboard', SUMMARY_STALE_MS)
      } else {
        prefetchIfToken(queryKeys.facultyDashboard, '/faculty/dashboard', SUMMARY_STALE_MS)
        prefetchIfToken(queryKeys.facultyTimetable, '/faculty/timetable', DIRECTORY_STALE_MS)
        prefetchIfToken(queryKeys.sessionPolicy, '/faculty/session-policy', REFERENCE_STALE_MS)
      }
      return
    }
    if (section === 'timetable') {
      prefetchIfToken(queryKeys.facultyTimetable, '/faculty/timetable', DIRECTORY_STALE_MS)
      prefetchIfToken(queryKeys.sessionPolicy, '/faculty/session-policy', REFERENCE_STALE_MS)
      return
    }
    if (section === 'reports') {
      if (parts[2] && parts[3] === 'students' && parts[4]) {
        prefetchIfToken(
          queryKeys.studentEngagement(parts[2], parts[4]),
          `/faculty/lectures/${parts[2]}/students/${parts[4]}/engagement`,
          SUMMARY_STALE_MS,
        )
      } else if (parts[2]) {
        prefetchIfToken(queryKeys.lectureReport(parts[2]), `/faculty/lectures/${parts[2]}/report`, SUMMARY_STALE_MS)
        prefetchIfToken(queryKeys.facultyHistory(), '/faculty/history', SUMMARY_STALE_MS)
      } else {
        prefetchIfToken(queryKeys.facultyReports, '/faculty/reports', SUMMARY_STALE_MS)
      }
      return
    }
    if (section === 'history') {
      prefetchIfToken(queryKeys.facultyHistory(), '/faculty/history', SUMMARY_STALE_MS)
      prefetchIfToken(queryKeys.testingSessions, '/faculty/testing-sessions', SUMMARY_STALE_MS)
      prefetchIfToken(queryKeys.facultyTimetable, '/faculty/timetable', DIRECTORY_STALE_MS)
      prefetchIfToken(queryKeys.academicYears, '/academic-years', REFERENCE_STALE_MS)
      return
    }
    if (section === 'department-timetable') {
      prefetchIfToken(queryKeys.divisions, '/divisions', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.academicYears, '/academic-years', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.semesters, '/semesters', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.timetable(), '/timetable', DIRECTORY_STALE_MS)
      return
    }
    if (section === 'students') {
      prefetchIfToken(queryKeys.students(), '/students', DIRECTORY_STALE_MS)
      prefetchIfToken(queryKeys.departments, '/departments', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.divisions, '/divisions', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.batches, '/batches', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.academicYears, '/academic-years', REFERENCE_STALE_MS)
      prefetchIfToken(queryKeys.semesters, '/semesters', REFERENCE_STALE_MS)
      return
    }
    if (section === 'faculty') {
      prefetchIfToken(queryKeys.hodFaculty, '/hod/faculty', DIRECTORY_STALE_MS)
      return
    }
  }
}

export function scheduleIdlePrefetch(paths: string[], preloadChunk: (path: string) => void) {
  if (!sessionStorage.getItem('access_token')) return () => {}
  const run = () => {
    for (const path of paths) {
      preloadChunk(path)
      prefetchRouteData(path)
    }
  }
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
    cancelIdleCallback?: (id: number) => void
  }
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(run, { timeout: 1500 })
    return () => win.cancelIdleCallback?.(id)
  }
  const timer = window.setTimeout(run, 400)
  return () => window.clearTimeout(timer)
}
