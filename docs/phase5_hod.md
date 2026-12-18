# Phase 5: HOD workspace

Phase 5 adds HOD login and a department-scoped workspace. HODs share the Faculty lecture, attendance, history, and reporting workflow, while the privileged workspace provides department timetable management, student records, and faculty details.

## HOD screens

- Dedicated `/hod/login` entry with role validation.
- Department dashboard with scoped counts for Faculty, divisions, students, weekly timetable entries, and lecture sessions.
- Shared timetable, classroom, report, individual student report, history, and profile pages.
- Department timetable filters for academic year, semester, division, and day.
- Timetable entry create, edit, and soft-delete actions. The API checks subject/faculty/division assignments and rejects faculty or division time conflicts.
- Department student list with academic filters and student contact and enrollment details.
- Faculty directory showing professional profile information, subject/division assignments, and weekly schedule.

## Authorization

- HOD dashboard, faculty directory, student reads, timetable reads/writes, and lecture records are restricted to the HOD's assigned department.
- HOD lecture-session access checks the session division's department. Faculty continue to access only sessions tied to their own faculty profile.
- Timetable edits must reference a valid Faculty subject assignment. Existing overlap validation applies to both Faculty and divisions.
- HODs can view department lecture sessions through the shared Faculty API routes; a session remains associated with the Faculty member assigned to its timetable slot, while the HOD account is recorded as the actor in audit events.

## API additions and extensions

- `GET /api/hod/dashboard`
- `GET /api/hod/faculty`
- HOD-scoped `GET /api/students` and `GET /api/students/{student_id}`
- Existing `/api/timetable` create, update, delete, and list operations accept HOD with department scope.
- Shared `/api/faculty/*` lecture, history, and report endpoints support HOD with department scope and preserve Faculty ownership checks.

## Current limits

The classroom camera remains a local preview. Attendance is entered manually; face enrollment, face recognition, and engagement inference are not enabled. See Phase 4 notes for these shared Faculty workflow limits.
