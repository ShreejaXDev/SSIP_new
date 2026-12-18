# Phase 4: Faculty workflow

Phase 4 adds faculty timetable access, lecture sessions, attendance management, lecture history, and reports.

## Faculty workflow

- Faculty can view their assigned timetable and open a session for an assigned slot on its scheduled date.
- A slot cannot be started twice for the same scheduled time.
- Attendance is recorded manually. The classroom screen exposes a local camera preview only; it does not transmit or process camera frames.
- Attendance can be finalized after the five-minute collection window, then corrected while the session is open.
- Faculty can end or interrupt a session and browse their lecture history and reports.
- Reports use persisted attendance and engagement data. With no engagement observations, they show insufficient evidence instead of inventing a score. Student engagement history is available when observations exist.
- Faculty endpoints scope records to the authenticated faculty member.

## API surface

- `GET /api/faculty/timetable`
- `GET /api/faculty/timetable/{entry_id}/session?scheduled_date=YYYY-MM-DD`
- `POST /api/faculty/lectures`
- `GET /api/faculty/lectures/{id}`
- `PUT /api/faculty/lectures/{id}/attendance/{student_id}`
- `POST /api/faculty/lectures/{id}/finalize-attendance`
- `POST /api/faculty/lectures/{id}/start-engagement`
- `POST /api/faculty/lectures/{id}/end`
- `GET /api/faculty/lectures/{id}/attendance-report`
- `GET /api/faculty/lectures/{id}/report`
- `GET /api/faculty/lectures/{id}/students/{student_id}/engagement`
- `GET /api/faculty/history`
- `GET /api/faculty/reports`

## Migration

Alembic revision `0004_lecture_session` adds a unique index for a timetable entry and scheduled lecture time, preventing duplicate session creation.

## Current limits

Face recognition and engagement inference are not implemented in this phase. The browser camera is preview-only. Attendance reporting works with the faculty-entered records, and the UI marks unavailable engagement evidence explicitly. HOD access and cross-department views belong to the next phase.
