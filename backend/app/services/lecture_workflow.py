import json
import uuid
from datetime import date, datetime, time, timedelta, timezone
from statistics import mean
from collections import defaultdict
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.models import (AcademicYear, AttendanceRecord, AttendanceStatus, Division,
                        EngagementObservation, Faculty,
                        LectureReport, LectureSession, LectureStatus, Student,
                        StudentEngagementSummary, Subject, TimetableEntry, User, Role)
from app.dependencies import scoped_department

CLASSROOM_TZ = ZoneInfo("Asia/Kolkata")
ATTENDANCE_WINDOW = timedelta(minutes=5)


def now_local() -> datetime:
    return datetime.now(CLASSROOM_TZ)


def as_aware(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def as_classroom_time(value: datetime) -> datetime:
    return value.replace(tzinfo=CLASSROOM_TZ) if value.tzinfo is None else value


def faculty_profile(db: Session, user: User) -> Faculty:
    if user.role not in (Role.FACULTY, Role.HOD):
        raise HTTPException(403, "Faculty role required")
    profile = user.faculty or db.query(Faculty).filter_by(user_id=user.id).first()
    if not profile:
        raise HTTPException(403, "Faculty profile is not assigned")
    return profile


def owned_session(db: Session, user: User, session_id: uuid.UUID) -> LectureSession:
    session = db.get(LectureSession, session_id)
    allowed = False
    if session and user.role == Role.FACULTY:
        profile = user.faculty or db.query(Faculty).filter_by(user_id=user.id).first()
        allowed = bool(profile and session.faculty_id == profile.id)
    elif session and user.role == Role.HOD:
        department_id = scoped_department(user, db)
        division = db.get(Division, session.division_id)
        allowed = bool(division and division.department_id == department_id)
    if not allowed:
        raise HTTPException(404, "Lecture session not found")
    return session


def can_access_timetable_entry(db: Session, user: User, entry: TimetableEntry) -> bool:
    if user.role == Role.FACULTY:
        profile = user.faculty or db.query(Faculty).filter_by(user_id=user.id).first()
        return bool(profile and entry.faculty_id == profile.id)
    if user.role == Role.HOD:
        profile = user.faculty or db.query(Faculty).filter_by(user_id=user.id).first()
        if profile and entry.faculty_id == profile.id:
            return True
        division = db.get(Division, entry.division_id)
        return bool(division and division.department_id == scoped_department(user, db))
    return False


def faculty_timetable(db: Session, user: User) -> list[dict]:
    query = (
        db.query(TimetableEntry, Subject, Division, AcademicYear, Faculty, User)
        .join(Subject, Subject.id == TimetableEntry.subject_id)
        .join(Division, Division.id == TimetableEntry.division_id)
        .join(AcademicYear, AcademicYear.id == TimetableEntry.academic_year_id)
        .outerjoin(Faculty, Faculty.id == TimetableEntry.faculty_id)
        .outerjoin(User, User.id == Faculty.user_id)
        .filter(TimetableEntry.active.is_(True))
    )
    if user.role == Role.FACULTY:
        faculty = faculty_profile(db, user)
        query = query.filter(TimetableEntry.faculty_id == faculty.id)
    elif user.role == Role.HOD:
        faculty = user.faculty or db.query(Faculty).filter_by(user_id=user.id).first()
        if faculty:
            query = query.filter(TimetableEntry.faculty_id == faculty.id)
        else:
            query = query.filter(Division.department_id == scoped_department(user, db))
    else:
        raise HTTPException(403, "Faculty or HOD role required")
    rows = query.order_by(TimetableEntry.day_of_week, TimetableEntry.starts_at).all()
    now = now_local()
    result = []
    for entry, subject, division, year, faculty, faculty_user in rows:
        result.append({"id": entry.id, "faculty_id": faculty.id if faculty else None,
                       "faculty_name": faculty_user.full_name if faculty_user else None,
                       "faculty_abbreviation": faculty.abbreviation if faculty else None,
                       "subject_id": subject.id, "subject_name": subject.name, "subject_code": subject.code,
                       "division_id": division.id, "division_name": division.name,
                       "academic_year_id": year.id, "academic_year": year.label,
                       "semester_id": division.semester_id, "day_of_week": entry.day_of_week,
                       "starts_at": entry.starts_at, "ends_at": entry.ends_at,
                       "room": entry.room, "lecture_type": entry.lecture_type, "batch": entry.batch,
                       "notes": entry.notes, "is_today": entry.day_of_week == now.weekday()})
    return result


def start_lecture(db: Session, user: User, timetable_entry_id: uuid.UUID, scheduled_date: date, topic: str | None) -> LectureSession:
    entry = db.get(TimetableEntry, timetable_entry_id)
    authorized = can_access_timetable_entry(db, user, entry) if entry else False
    if not entry or not entry.active or not authorized:
        raise HTTPException(404, "Assigned timetable entry not found")
    if not entry.faculty_id:
        raise HTTPException(409, "This timetable activity has no assigned faculty member")
    now = now_local()
    if scheduled_date != now.date() or scheduled_date.weekday() != entry.day_of_week:
        raise HTTPException(409, "This lecture is not scheduled for today")
    slot_start = datetime.combine(scheduled_date, entry.starts_at, tzinfo=CLASSROOM_TZ)
    slot_end = datetime.combine(scheduled_date, entry.ends_at, tzinfo=CLASSROOM_TZ)
    if now < slot_start - timedelta(minutes=15) or now > slot_end:
        raise HTTPException(409, "Lecture may only start from 15 minutes before its scheduled time until it ends")
    duplicate = db.query(LectureSession).filter_by(timetable_entry_id=entry.id, scheduled_at=slot_start).first()
    if duplicate:
        raise HTTPException(409, "A session already exists for this timetable slot")
    session = LectureSession(timetable_entry_id=entry.id, faculty_id=entry.faculty_id,
                             subject_id=entry.subject_id, division_id=entry.division_id,
                             scheduled_at=slot_start,
                             started_at=now.astimezone(timezone.utc), status=LectureStatus.ATTENDANCE_COLLECTION, topic=topic)
    db.add(session)
    db.flush()
    return session


def set_attendance(db: Session, user: User, session: LectureSession, student_id: uuid.UUID, status: str) -> AttendanceRecord:
    editable = {LectureStatus.ATTENDANCE_COLLECTION, LectureStatus.ATTENDANCE_FINALIZED,
                LectureStatus.ENGAGEMENT_MONITORING, LectureStatus.COMPLETED,
                LectureStatus.REPORT_GENERATED}
    if session.status not in editable:
        raise HTTPException(409, "Attendance cannot be changed for this lecture state")
    student = db.get(Student, student_id)
    if not student or not student.is_active or student.division_id != session.division_id:
        raise HTTPException(404, "Student is not enrolled in this lecture division")
    attendance_status = AttendanceStatus.PRESENT if status == "present" else AttendanceStatus.ABSENT
    record = db.query(AttendanceRecord).filter_by(lecture_session_id=session.id, student_id=student.id).first()
    if not record:
        record = AttendanceRecord(lecture_session_id=session.id, student_id=student.id,
                                  status=attendance_status, source="manual")
        db.add(record)
    else:
        record.status = attendance_status
        record.source = "manual"
    record.recognized_at = datetime.now(timezone.utc) if attendance_status == AttendanceStatus.PRESENT else None
    return record


def attendance_counts(db: Session, session: LectureSession) -> tuple[int, int, int]:
    total = db.query(func.count(Student.id)).filter(Student.division_id == session.division_id, Student.is_active.is_(True)).scalar() or 0
    present_expr = func.coalesce(func.sum(case((AttendanceRecord.status.in_([AttendanceStatus.PRESENT, AttendanceStatus.MANUAL_PRESENT]), 1), else_=0)), 0)
    absent_expr = func.coalesce(func.sum(case((AttendanceRecord.status.in_([AttendanceStatus.ABSENT, AttendanceStatus.MANUAL_ABSENT]), 1), else_=0)), 0)
    present, absent = db.query(present_expr, absent_expr).filter(AttendanceRecord.lecture_session_id == session.id).one()
    return int(total), int(present), int(absent)


def finalize_attendance(db: Session, session: LectureSession) -> tuple[int, int, int]:
    if session.status != LectureStatus.ATTENDANCE_COLLECTION:
        raise HTTPException(409, "Lecture is not collecting attendance")
    elapsed = now_local() - as_aware(session.started_at)
    if elapsed < ATTENDANCE_WINDOW:
        remaining = int((ATTENDANCE_WINDOW - elapsed).total_seconds())
        raise HTTPException(409, f"Attendance phase is still active for {remaining} more seconds")
    student_ids = [row.id for row in db.query(Student.id).filter(Student.division_id == session.division_id, Student.is_active.is_(True)).all()]
    existing_ids = {row.student_id for row in db.query(AttendanceRecord.student_id).filter_by(lecture_session_id=session.id).all()}
    for student_id in student_ids:
        if student_id not in existing_ids:
            db.add(AttendanceRecord(lecture_session_id=session.id, student_id=student_id,
                                    status=AttendanceStatus.ABSENT, source="collection_closed"))
    session.status = LectureStatus.ATTENDANCE_FINALIZED
    db.flush()
    return attendance_counts(db, session)


def create_final_report(db: Session, session: LectureSession) -> LectureReport:
    total, present, _ = attendance_counts(db, session)
    summaries = db.query(StudentEngagementSummary).filter(StudentEngagementSummary.lecture_session_id == session.id, StudentEngagementSummary.score.is_not(None)).all()
    average_engagement = mean([summary.score for summary in summaries]) if summaries else None
    report = db.query(LectureReport).filter_by(lecture_session_id=session.id).first()
    if not report:
        report = LectureReport(lecture_session_id=session.id)
        db.add(report)
    report.total_enrolled = total
    report.total_present = present
    report.attendance_percentage = round((present / total) * 100, 2) if total else 0.0
    report.average_engagement = round(average_engagement, 4) if average_engagement is not None else None
    return report


def save_vision_observations(db: Session, session: LectureSession, observations: list[dict]) -> int:
    if session.status != LectureStatus.ENGAGEMENT_MONITORING:
        raise HTTPException(409, "Lecture is not accepting engagement observations")
    enrolled = {row.id for row in db.query(Student.id).filter(Student.division_id == session.division_id, Student.is_active.is_(True)).all()}
    for item in observations:
        student_id = item.get("student_id")
        if student_id is not None and student_id not in enrolled:
            raise HTTPException(422, "Observation student is not enrolled in this lecture division")
        db.add(EngagementObservation(
            lecture_session_id=session.id, student_id=student_id,
            observed_at=item["observed_at"], score=item.get("score"),
            confidence=item.get("confidence"), quality=item.get("quality"),
            indicators_json=json.dumps(item.get("indicators") or {}, separators=(",", ":")),
            tracker_id=item.get("tracker_id")))
    return len(observations)


def finalize_engagement(db: Session, session: LectureSession) -> int:
    observations = db.query(EngagementObservation).filter(
        EngagementObservation.lecture_session_id == session.id,
        EngagementObservation.student_id.is_not(None),
        EngagementObservation.score.is_not(None)).all()
    grouped: dict[uuid.UUID, list[EngagementObservation]] = defaultdict(list)
    for observation in observations:
        grouped[observation.student_id].append(observation)
    existing_summaries = {
        s.student_id: s
        for s in db.query(StudentEngagementSummary).filter_by(lecture_session_id=session.id).all()
    }
    for student_id, rows in grouped.items():
        score = round(mean([row.score for row in rows]), 4)
        category = "high" if score >= .75 else "moderate" if score >= .45 else "low"
        summary = existing_summaries.get(student_id)
        if not summary:
            summary = StudentEngagementSummary(lecture_session_id=session.id, student_id=student_id)
            db.add(summary)
        summary.score = score
        summary.category = category
        summary.evidence_minutes = round(len(rows) / 4, 2)
    db.flush()
    return len(grouped)


def _build_attendance_dict(session: LectureSession, students: list[Student], records: dict[uuid.UUID, AttendanceRecord]) -> dict:
    present = []
    absent = []
    all_students = []
    for student in students:
        record = records.get(student.id)
        item = {"student_id": student.id, "student_name": student.full_name,
                "enrollment_number": student.enrollment_number, "roll_number": student.roll_number,
                "profile_photo_url": student.profile_photo_url,
                "recognition_status": "manual" if record and record.source == "manual" else "unrecognized",
                "status": record.status.value if record else "not_recorded"}
        all_students.append(item)
        if record and record.status in (AttendanceStatus.PRESENT, AttendanceStatus.MANUAL_PRESENT):
            present.append(item)
        elif record and record.status in (AttendanceStatus.ABSENT, AttendanceStatus.MANUAL_ABSENT):
            absent.append(item)
    total = len(students)
    finalized = session.status in (LectureStatus.ATTENDANCE_FINALIZED, LectureStatus.ENGAGEMENT_MONITORING,
                                   LectureStatus.COMPLETED, LectureStatus.REPORT_GENERATED)
    return {"lecture_session_id": session.id, "status": session.status.value,
            "total_enrolled": total, "total_present": len(present),
            "total_absent": len(absent) if finalized else None,
            "attendance_percentage": round((len(present) / total) * 100, 2) if total and finalized else None,
            "present_students": present, "absent_students": absent, "students": all_students}


def _build_report_dict(
    session: LectureSession,
    report: LectureReport,
    attendance: dict,
    subject: Subject | None,
    division: Division | None,
    summaries: dict[uuid.UUID, StudentEngagementSummary],
) -> dict:
    counts = {"high": 0, "moderate": 0, "low": 0, "insufficient_evidence": 0}
    students = []
    for item in attendance["present_students"]:
        summary = summaries.get(item["student_id"])
        category = summary.category if summary and summary.score is not None else "insufficient_evidence"
        counts[category if category in counts else "insufficient_evidence"] += 1
        students.append({**item, "engagement_score": summary.score if summary else None,
                         "engagement_category": category})
    return {**attendance, "subject_id": session.subject_id, "subject_name": subject.name if subject else "",
            "division_id": session.division_id, "division_name": division.name if division else "",
            "faculty_id": session.faculty_id, "scheduled_at": session.scheduled_at,
            "started_at": session.started_at, "ended_at": session.ended_at,
            "topic": session.topic, "total_absent": report.total_enrolled - report.total_present,
            "attendance_percentage": report.attendance_percentage,
            "average_classroom_engagement": report.average_engagement,
            "engagement_distribution": counts, "students": students}


def attendance_report(db: Session, session: LectureSession) -> dict:
    students = db.query(Student).filter(Student.division_id == session.division_id, Student.is_active.is_(True)).order_by(Student.roll_number).all()
    records = {record.student_id: record for record in db.query(AttendanceRecord).filter_by(lecture_session_id=session.id).all()}
    return _build_attendance_dict(session, students, records)


def report_payload(db: Session, session: LectureSession) -> dict:
    report = db.query(LectureReport).filter_by(lecture_session_id=session.id).first()
    if not report:
        raise HTTPException(404, "Lecture report is not ready")
    attendance = attendance_report(db, session)
    subject = db.get(Subject, session.subject_id)
    division = db.get(Division, session.division_id)
    summaries = {summary.student_id: summary for summary in db.query(StudentEngagementSummary).filter_by(lecture_session_id=session.id).all()}
    return _build_report_dict(session, report, attendance, subject, division, summaries)


def batch_report_payloads(db: Session, sessions: list[LectureSession]) -> list[dict]:
    if not sessions:
        return []
    session_ids = [s.id for s in sessions]
    subject_ids = {s.subject_id for s in sessions}
    division_ids = {s.division_id for s in sessions}

    reports = {r.lecture_session_id: r for r in db.query(LectureReport).filter(LectureReport.lecture_session_id.in_(session_ids)).all()}
    subjects = {s.id: s for s in db.query(Subject).filter(Subject.id.in_(subject_ids)).all()}
    divisions = {d.id: d for d in db.query(Division).filter(Division.id.in_(division_ids)).all()}

    students_by_div: dict[uuid.UUID, list[Student]] = defaultdict(list)
    for student in db.query(Student).filter(Student.division_id.in_(division_ids), Student.is_active.is_(True)).order_by(Student.roll_number).all():
        students_by_div[student.division_id].append(student)

    records_by_session: dict[uuid.UUID, dict[uuid.UUID, AttendanceRecord]] = defaultdict(dict)
    for rec in db.query(AttendanceRecord).filter(AttendanceRecord.lecture_session_id.in_(session_ids)).all():
        records_by_session[rec.lecture_session_id][rec.student_id] = rec

    summaries_by_session: dict[uuid.UUID, dict[uuid.UUID, StudentEngagementSummary]] = defaultdict(dict)
    for summary in db.query(StudentEngagementSummary).filter(StudentEngagementSummary.lecture_session_id.in_(session_ids)).all():
        summaries_by_session[summary.lecture_session_id][summary.student_id] = summary

    output = []
    for session in sessions:
        report = reports.get(session.id)
        if not report:
            continue
        attendance = _build_attendance_dict(session, students_by_div.get(session.division_id, []), records_by_session.get(session.id, {}))
        output.append(_build_report_dict(
            session,
            report,
            attendance,
            subjects.get(session.subject_id),
            divisions.get(session.division_id),
            summaries_by_session.get(session.id, {}),
        ))
    return output


def session_payload(db: Session, session: LectureSession) -> dict:
    subject = db.get(Subject, session.subject_id)
    division = db.get(Division, session.division_id)
    return {"id": session.id, "timetable_entry_id": session.timetable_entry_id,
            "subject_id": session.subject_id, "subject_name": subject.name if subject else "",
            "division_id": session.division_id, "division_name": division.name if division else "",
            "scheduled_at": session.scheduled_at, "started_at": session.started_at,
            "ended_at": session.ended_at, "status": session.status.value,
            "topic": session.topic}


def student_engagement_payload(db: Session, session: LectureSession, student_id: uuid.UUID) -> dict:
    student = db.get(Student, student_id)
    if not student or student.division_id != session.division_id:
        raise HTTPException(404, "Student is not part of this lecture division")
    attendance = db.query(AttendanceRecord).filter_by(lecture_session_id=session.id, student_id=student.id).first()
    summary = db.query(StudentEngagementSummary).filter_by(lecture_session_id=session.id, student_id=student.id).first()
    observations = db.query(EngagementObservation).filter_by(lecture_session_id=session.id, student_id=student.id).order_by(EngagementObservation.observed_at).all()
    start = as_aware(session.started_at) if session.started_at else as_classroom_time(session.scheduled_at)
    points = []
    for observation in observations:
        recorded_at = as_aware(observation.observed_at)
        minutes = max((recorded_at - start).total_seconds() / 60, 0)
        try:
            indicators = json.loads(observation.indicators_json or "{}")
        except (TypeError, json.JSONDecodeError):
            indicators = {}
        points.append({"observed_at": observation.observed_at, "lecture_minutes": round(minutes, 2),
                       "score": observation.score, "confidence": observation.confidence,
                       "quality": observation.quality, "indicators": indicators,
                       "tracker_id": observation.tracker_id})
    previous = db.query(StudentEngagementSummary).join(LectureSession, LectureSession.id == StudentEngagementSummary.lecture_session_id).filter(StudentEngagementSummary.student_id == student.id, StudentEngagementSummary.score.is_not(None), LectureSession.subject_id == session.subject_id, LectureSession.id != session.id).order_by(LectureSession.scheduled_at.desc()).all()
    subject = db.get(Subject, session.subject_id)
    division = db.get(Division, session.division_id)
    return {"student": {"id": student.id, "full_name": student.full_name,
                         "enrollment_number": student.enrollment_number, "roll_number": student.roll_number,
                         "profile_photo_url": student.profile_photo_url},
            "lecture_session_id": session.id, "subject_id": session.subject_id,
            "subject_name": subject.name if subject else "",
            "division_id": session.division_id, "division_name": division.name if division else "",
            "lecture_date": session.scheduled_at,
            "attendance_status": attendance.status.value if attendance else "not_recorded",
            "engagement_score": summary.score if summary else None,
            "engagement_category": summary.category if summary and summary.score is not None else "insufficient_evidence",
            "observations": points, "previous_lecture_engagement": previous[0].score if previous else None,
            "average_historical_engagement": round(mean([row.score for row in previous]), 4) if previous else None}
