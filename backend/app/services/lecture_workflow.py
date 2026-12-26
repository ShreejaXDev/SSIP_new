import json
import uuid
from datetime import date, datetime, time, timedelta, timezone
from statistics import mean
from collections import defaultdict
from zoneinfo import ZoneInfo

from fastapi import HTTPException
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
    if user.role.value != "faculty":
        raise HTTPException(403, "Faculty role required")
    profile = db.query(Faculty).filter_by(user_id=user.id).first()
    if not profile:
        raise HTTPException(403, "Faculty profile is not assigned")
    return profile


def owned_session(db: Session, user: User, session_id: uuid.UUID) -> LectureSession:
    session = db.get(LectureSession, session_id)
    allowed = False
    if session and user.role == Role.FACULTY:
        profile = db.query(Faculty).filter_by(user_id=user.id).first()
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
        profile = db.query(Faculty).filter_by(user_id=user.id).first()
        return bool(profile and entry.faculty_id == profile.id)
    if user.role == Role.HOD:
        division = db.get(Division, entry.division_id)
        return bool(division and division.department_id == scoped_department(user, db))
    return False


def faculty_timetable(db: Session, user: User) -> list[dict]:
    query = db.query(TimetableEntry, Subject, Division, AcademicYear, Faculty, User).join(Subject, Subject.id == TimetableEntry.subject_id).join(Division, Division.id == TimetableEntry.division_id).join(AcademicYear, AcademicYear.id == TimetableEntry.academic_year_id).join(Faculty, Faculty.id == TimetableEntry.faculty_id).join(User, User.id == Faculty.user_id).filter(TimetableEntry.active.is_(True))
    if user.role == Role.FACULTY:
        faculty = faculty_profile(db, user)
        query = query.filter(TimetableEntry.faculty_id == faculty.id)
    elif user.role == Role.HOD:
        query = query.filter(Division.department_id == scoped_department(user, db))
    else:
        raise HTTPException(403, "Faculty or HOD role required")
    rows = query.order_by(TimetableEntry.day_of_week, TimetableEntry.starts_at).all()
    now = now_local()
    result = []
    for entry, subject, division, year, faculty, faculty_user in rows:
        result.append({"id": entry.id, "faculty_id": faculty.id, "faculty_name": faculty_user.full_name,
                       "subject_id": subject.id, "subject_name": subject.name,
                       "division_id": division.id, "division_name": division.name,
                       "academic_year_id": year.id, "academic_year": year.label,
                       "semester_id": division.semester_id, "day_of_week": entry.day_of_week,
                       "starts_at": entry.starts_at, "ends_at": entry.ends_at,
                       "room": entry.room, "is_today": entry.day_of_week == now.weekday()})
    return result


def start_lecture(db: Session, user: User, timetable_entry_id: uuid.UUID, scheduled_date: date, topic: str | None) -> LectureSession:
    entry = db.get(TimetableEntry, timetable_entry_id)
    authorized = can_access_timetable_entry(db, user, entry) if entry else False
    if not entry or not entry.active or not authorized:
        raise HTTPException(404, "Assigned timetable entry not found")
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
    total = db.query(Student.id).filter(Student.division_id == session.division_id, Student.is_active.is_(True)).count()
    present = db.query(AttendanceRecord.id).filter(AttendanceRecord.lecture_session_id == session.id, AttendanceRecord.status.in_([AttendanceStatus.PRESENT, AttendanceStatus.MANUAL_PRESENT])).count()
    absent = db.query(AttendanceRecord.id).filter(AttendanceRecord.lecture_session_id == session.id, AttendanceRecord.status.in_([AttendanceStatus.ABSENT, AttendanceStatus.MANUAL_ABSENT])).count()
    return total, present, absent


def finalize_attendance(db: Session, session: LectureSession) -> tuple[int, int, int]:
    if session.status != LectureStatus.ATTENDANCE_COLLECTION:
        raise HTTPException(409, "Lecture is not collecting attendance")
    elapsed = now_local() - as_aware(session.started_at)
    if elapsed < ATTENDANCE_WINDOW:
        remaining = int((ATTENDANCE_WINDOW - elapsed).total_seconds())
        raise HTTPException(409, f"Attendance phase is still active for {remaining} more seconds")
    students = db.query(Student).filter(Student.division_id == session.division_id, Student.is_active.is_(True)).all()
    for student in students:
        existing = db.query(AttendanceRecord).filter_by(lecture_session_id=session.id, student_id=student.id).first()
        if not existing:
            db.add(AttendanceRecord(lecture_session_id=session.id, student_id=student.id,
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
    for student_id, rows in grouped.items():
        score = round(mean([row.score for row in rows]), 4)
        category = "high" if score >= .75 else "moderate" if score >= .45 else "low"
        summary = db.query(StudentEngagementSummary).filter_by(lecture_session_id=session.id, student_id=student_id).first()
        if not summary:
            summary = StudentEngagementSummary(lecture_session_id=session.id, student_id=student_id)
            db.add(summary)
        summary.score = score
        summary.category = category
        summary.evidence_minutes = round(len(rows) / 4, 2)
    db.flush()
    return len(grouped)


def attendance_report(db: Session, session: LectureSession) -> dict:
    students = db.query(Student).filter(Student.division_id == session.division_id, Student.is_active.is_(True)).order_by(Student.roll_number).all()
    records = {record.student_id: record for record in db.query(AttendanceRecord).filter_by(lecture_session_id=session.id).all()}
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


def report_payload(db: Session, session: LectureSession) -> dict:
    report = db.query(LectureReport).filter_by(lecture_session_id=session.id).first()
    if not report:
        raise HTTPException(404, "Lecture report is not ready")
    attendance = attendance_report(db, session)
    subject = db.get(Subject, session.subject_id)
    division = db.get(Division, session.division_id)
    present_ids = [student["student_id"] for student in attendance["present_students"]]
    summaries = {summary.student_id: summary for summary in db.query(StudentEngagementSummary).filter_by(lecture_session_id=session.id).all()}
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


def session_payload(db: Session, session: LectureSession) -> dict:
    subject = db.get(Subject, session.subject_id)
    division = db.get(Division, session.division_id)
<<<<<<< Updated upstream
    return {"id": session.id, "timetable_entry_id": session.timetable_entry_id,
            "subject_id": session.subject_id, "subject_name": subject.name if subject else "",
            "division_id": session.division_id, "division_name": division.name if division else "",
            "scheduled_at": session.scheduled_at, "started_at": session.started_at,
            "ended_at": session.ended_at, "status": session.status.value,
            "topic": session.topic}
=======
    entry = db.get(TimetableEntry, session.timetable_entry_id) if session.timetable_entry_id else None
    faculty = db.get(Faculty, session.faculty_id)
    faculty_user = db.get(User, faculty.user_id) if faculty else None
    end_ref = as_aware(session.ended_at) if session.ended_at else datetime.now(timezone.utc)
    duration_seconds = (
        max(0, int((end_ref - as_aware(session.started_at)).total_seconds()))
        if session.started_at
        else 0
    )
    return {
        "id": session.id,
        "timetable_entry_id": session.timetable_entry_id,
        "faculty_id": session.faculty_id,
        "faculty_name": faculty_user.full_name if faculty_user else None,
        "subject_id": session.subject_id,
        "subject_code": subject.code if subject else "",
        "subject_name": subject.name if subject else "",
        "division_id": session.division_id,
        "division_name": division.name if division else "",
        "batch": entry.batch if entry else None,
        "room": entry.room if entry else None,
        "scheduled_day_of_week": entry.day_of_week if entry else None,
        "scheduled_starts_at": entry.starts_at if entry else None,
        "scheduled_ends_at": entry.ends_at if entry else None,
        "scheduled_at": session.scheduled_at,
        "started_at": session.started_at,
        "ended_at": session.ended_at,
        "duration_seconds": duration_seconds,
        "status": session.status.value,
        "session_type": session.session_type,
        "topic": session.topic,
    }


def engagement_model_status() -> dict:
    """Report actual engagement model availability without fabricating scores."""
    return get_engagement_service_health()


def testing_session_summary(
    db: Session,
    session: LectureSession,
    eng_status: dict | None = None,
    classroom_engagement: dict | None = None,
) -> dict:
    subject = db.get(Subject, session.subject_id)
    timetable_entry = db.get(TimetableEntry, session.timetable_entry_id) if session.timetable_entry_id else None
    events = (
        db.query(TestingRecognitionEvent)
        .filter(TestingRecognitionEvent.lecture_session_id == session.id)
        .order_by(TestingRecognitionEvent.observed_at.desc())
        .all()
    )
    student_ids = {ev.student_id for ev in events if ev.student_id is not None}
    students = (
        {
            st.id: st
            for st in db.query(Student).filter(Student.id.in_(student_ids)).all()
        }
        if student_ids
        else {}
    )
    batch_ids = {st.batch_id for st in students.values() if st.batch_id is not None}
    batches = (
        {b.id: b for b in db.query(Batch).filter(Batch.id.in_(batch_ids)).all()}
        if batch_ids
        else {}
    )
    division = db.get(Division, session.division_id)

    recognized_map: dict[uuid.UUID, dict] = {}
    unknown_faces_count = 0
    uncertain_faces_count = 0

    for ev in reversed(events):
        if ev.status == "matched" and ev.student_id and ev.student_id in students:
            st = students[ev.student_id]
            batch = batches.get(st.batch_id) if st.batch_id else None
            entry = recognized_map.get(st.id)
            if entry is None:
                recognized_map[st.id] = {
                    "student_id": str(st.id),
                    "full_name": st.full_name,
                    "enrollment_number": st.enrollment_number,
                    "roll_number": st.roll_number,
                    "division_name": division.name if division else "",
                    "batch_name": batch.name if batch else None,
                    "best_confidence": round(ev.confidence, 4) if ev.confidence is not None else None,
                    "last_confidence": round(ev.confidence, 4) if ev.confidence is not None else None,
                    "detections": 1,
                    "first_seen_at": ev.observed_at,
                    "last_seen_at": ev.observed_at,
                }
            else:
                entry["detections"] += 1
                entry["last_seen_at"] = ev.observed_at
                if ev.confidence is not None:
                    entry["last_confidence"] = round(ev.confidence, 4)
                    entry["best_confidence"] = round(
                        max(entry["best_confidence"] or 0.0, ev.confidence), 4
                    )
        elif ev.status == "uncertain_manual_verification":
            uncertain_faces_count += 1
        elif ev.status == "unknown":
            unknown_faces_count += 1

    recent_events = [
        {
            "id": str(ev.id),
            "observed_at": ev.observed_at,
            "status": ev.status,
            "student_id": str(ev.student_id) if ev.student_id else None,
            "student_name": students[ev.student_id].full_name if ev.student_id in students else None,
            "enrollment_number": students[ev.student_id].enrollment_number if ev.student_id in students else None,
            "confidence": round(ev.confidence, 4) if ev.confidence is not None else None,
            "runner_up_gap": round(ev.runner_up_gap, 4) if ev.runner_up_gap is not None else None,
            "engagement_category": ev.engagement_category or "insufficient_evidence",
        }
        for ev in events[:25]
    ]

    resolved_eng = eng_status if eng_status is not None else engagement_model_status()
    resolved_classroom_eng = (
        classroom_engagement
        if classroom_engagement is not None
        else aggregate_classroom_engagement(db, session)
    )
    return {
        "session_id": str(session.id),
        "session_type": session.session_type,
        "subject_name": subject.name if subject else "",
        "subject_code": subject.code if subject else None,
        "division_name": division.name if division else "",
        "batch": timetable_entry.batch if timetable_entry else None,
        "started_at": session.started_at,
        "ended_at": session.ended_at,
        "duration_seconds": max(0, int(((as_aware(session.ended_at) if session.ended_at else datetime.now(timezone.utc))
                                       - as_aware(session.started_at)).total_seconds())) if session.started_at else 0,
        "enrolled_students_count": db.query(Student).filter(Student.division_id == session.division_id,
                                                             Student.is_active.is_(True)).count(),
        "recognized_students_count": len(recognized_map),
        "recognized_students": list(recognized_map.values()),
        "unknown_faces_count": unknown_faces_count,
        "uncertain_faces_count": uncertain_faces_count,
        "total_events": len(events),
        "engagement": resolved_eng,
        "engagement_status": resolved_eng,
        "classroom_engagement": resolved_classroom_eng,
        "recent_events": recent_events,
    }


def testing_session_report(db: Session, session: LectureSession) -> dict:
    """Summarize recorded testing evidence without creating official records."""
    summary = testing_session_summary(db, session)
    events = db.query(TestingRecognitionEvent).filter_by(lecture_session_id=session.id).all()
    start = as_aware(session.started_at) if session.started_at else None
    by_student = defaultdict(list)
    buckets = defaultdict(lambda: {"matched": 0, "unknown": 0, "uncertain": 0,
                                   "engagement": {"high": 0, "moderate": 0, "low": 0, "insufficient_evidence": 0}})
    for event in events:
        if event.status == "matched" and event.student_id:
            by_student[event.student_id].append(event)
        if start:
            minute = max(0, int((as_aware(event.observed_at) - start).total_seconds() // 300) * 5)
            key = "matched" if event.status == "matched" else "unknown" if event.status == "unknown" else "uncertain"
            buckets[minute][key] += 1
            if key == "matched" and event.student_id:
                category = (event.engagement_category if event.engagement_category in ("high", "moderate", "low")
                            and event.engagement_confidence is not None else "insufficient_evidence")
                buckets[minute]["engagement"][category] += 1

    distribution = {"high": 0, "moderate": 0, "low": 0, "insufficient_evidence": 0}
    student_engagement = {}
    for student_id, rows in by_student.items():
        evidence = [row for row in rows if row.engagement_category in ("high", "moderate", "low")
                    and row.engagement_confidence is not None]
        if evidence:
            counts = {category: sum(row.engagement_category == category for row in evidence)
                      for category in ("high", "moderate", "low")}
            winners = [category for category, count in counts.items() if count == max(counts.values())]
            category = winners[0] if len(winners) == 1 else "insufficient_evidence"
        else:
            category = "insufficient_evidence"
        distribution[category] += 1
        student_engagement[str(student_id)] = {
            "category": category,
            "evidence_count": len(evidence),
            "average_confidence": round(mean(row.engagement_confidence for row in evidence), 4) if evidence else None,
        }
    return {
        **summary,
        "student_engagement": student_engagement,
        "engagement_distribution": distribution,
        "timeline": [{"minute": minute, **counts} for minute, counts in sorted(buckets.items())],
    }


def analyze_live_frame(db: Session, session: LectureSession, image_b64: str) -> dict:
    if session.status in TERMINAL_SESSION_STATUSES:
        raise HTTPException(409, "Cannot analyze frames on a completed or stopped session")

    t_start = pytime.perf_counter()
    frame = decode_base64_image(image_b64)
    gallery, identities = load_division_gallery(db, session.division_id)

    def _run_faces():
        t0 = pytime.perf_counter()
        res = default_engine.extract_all_faces_from_classroom(frame)
        return res, round((pytime.perf_counter() - t0) * 1000, 1)

    with ThreadPoolExecutor(max_workers=2) as pool:
        face_future = pool.submit(_run_faces)
        eng_future = pool.submit(analyze_classroom_engagement_frame, image_b64, None, True)
        faces, face_ms = face_future.result()
        classroom_frame_eng = eng_future.result()

    eng = engagement_model_status()
    now = datetime.now(timezone.utc)
    people_crops = classroom_frame_eng.get("people") or []
    face_signals = extract_observable_face_signals(image_b64) if faces else {
        "faces_detected": 0,
        "face_visible_count": 0,
        "face_confidence_mean": None,
        "head_orientation": "unavailable",
        "gaze_direction": "not_implemented",
    }
    if classroom_frame_eng.get("evidence_status") != "error":
        classroom_frame_eng["face_indicators"] = face_signals
        record_anonymous_engagement_observation(db, session, classroom_frame_eng, observed_at=now)

    frame_detections = []
    for validation, vec in faces:
        bbox = list(validation.bbox) if validation.bbox else None
        indiv = match_face_to_person_crop(
            bbox,
            people_crops,
            head_orientation=face_signals.get("head_orientation", "unavailable"),
        )
        if not validation.quality_ok or vec is None:
            detection_item = {
                "status": "uncertain_manual_verification",
                "label": "Low Quality Face",
                "confidence": validation.detection_confidence,
                "bbox": bbox,
                "message": validation.message,
                "student": None,
                "engagement_category": indiv["category"],
                "engagement_confidence": indiv["confidence"],
                "engagement_score": indiv["combined_score"],
            }
            if session.session_type == "testing":
                db.add(
                    TestingRecognitionEvent(
                        lecture_session_id=session.id,
                        student_id=None,
                        observed_at=now,
                        status="uncertain_manual_verification",
                        confidence=validation.detection_confidence,
                        face_detected=True,
                        face_count=len(faces),
                        engagement_category=indiv["category"],
                        engagement_confidence=indiv["confidence"],
                        indicators_json=json.dumps(indiv.get("breakdown") or {}),
                    )
                )
            frame_detections.append(detection_item)
            continue

        match = match_embedding(vec, gallery)
        sid = match["student_id"]
        identity = identities.get(sid) if match["matched"] and sid else None
        label = (
            f"{identity['full_name']} ({identity['enrollment_number']})"
            if identity
            else "Uncertain Match"
            if match["requires_manual_verification"]
            else "Unknown Student"
        )
        detection_item = {
            "status": match["status"],
            "label": label,
            "confidence": match["confidence"],
            "runner_up_gap": match["runner_up_gap"],
            "bbox": bbox,
            "message": match["message"],
            "student": identity,
            "engagement_category": indiv["category"],
            "engagement_confidence": indiv["confidence"],
            "engagement_score": indiv["combined_score"],
        }
        if session.session_type == "testing":
            db.add(
                TestingRecognitionEvent(
                    lecture_session_id=session.id,
                    student_id=sid if identity else None,
                    observed_at=now,
                    status=match["status"],
                    confidence=match["confidence"],
                    runner_up_gap=match["runner_up_gap"],
                    face_detected=True,
                    face_count=len(faces),
                    engagement_category=indiv["category"],
                    engagement_confidence=indiv["confidence"],
                    indicators_json=json.dumps(indiv.get("breakdown") or {}),
                )
            )
        frame_detections.append(detection_item)

    if session.session_type == "testing":
        db.commit()

    classroom_eng = aggregate_classroom_engagement(db, session)
    total_ms = round((pytime.perf_counter() - t_start) * 1000, 1)
    return {
        "session_id": str(session.id),
        "session_type": session.session_type,
        "frame_width": int(frame.shape[1]),
        "frame_height": int(frame.shape[0]),
        "faces_detected": len(faces),
        "enrolled_gallery_size": len(gallery),
        "face_recognition_ms": face_ms,
        "total_ms": total_ms,
        "detections": frame_detections,
        "engagement": eng,
        "latest_classroom_engagement": classroom_frame_eng,
        "classroom_engagement": classroom_eng,
        "testing_summary": (
            testing_session_summary(
                db,
                session,
                eng_status=eng,
                classroom_engagement=classroom_eng,
            )
            if session.session_type == "testing"
            else None
        ),
    }


def analyze_engagement_frame(db: Session, session: LectureSession, image_b64: str) -> dict:
    """Analyze a live classroom frame for anonymous MobileNetV2 engagement only."""
    if session.status in TERMINAL_SESSION_STATUSES:
        raise HTTPException(409, "Cannot analyze frames on a completed or stopped session")
    if session.session_type == "scheduled" and session.status != LectureStatus.ENGAGEMENT_MONITORING:
        raise HTTPException(409, "Engagement monitoring is not active for this lecture session")
    decode_base64_image(image_b64)
    eng_status = engagement_model_status()
    classroom_frame_eng = analyze_classroom_engagement_frame(image_b64)
    if classroom_frame_eng.get("evidence_status") != "error":
        record_anonymous_engagement_observation(db, session, classroom_frame_eng)
        db.commit()
    return {
        "session_id": str(session.id),
        "session_type": session.session_type,
        "engagement_status": eng_status,
        "latest_classroom_engagement": classroom_frame_eng,
        "classroom_engagement": aggregate_classroom_engagement(db, session),
    }


def stop_testing_session(db: Session, session: LectureSession) -> dict:
    if session.session_type != "testing":
        raise HTTPException(409, "Use official end lecture flow for scheduled sessions")
    if session.status in TERMINAL_SESSION_STATUSES:
        return {
            "session": session_payload(db, session),
            "testing_summary": testing_session_summary(db, session),
            "report": None,
            "message": "Testing session already stopped.",
        }
    session.status = LectureStatus.COMPLETED
    session.ended_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(session)
    return {
        "session": session_payload(db, session),
        "testing_summary": testing_session_summary(db, session),
        "report": None,
        "message": "Testing session stopped and results saved separately from official attendance.",
    }


def list_testing_sessions(db: Session, user: User) -> list[dict]:
    query = (
        db.query(LectureSession, Subject, Division, TimetableEntry, User)
        .join(Subject, Subject.id == LectureSession.subject_id)
        .join(Division, Division.id == LectureSession.division_id)
        .join(Faculty, Faculty.id == LectureSession.faculty_id)
        .join(User, User.id == Faculty.user_id)
        .outerjoin(TimetableEntry, TimetableEntry.id == LectureSession.timetable_entry_id)
        .filter(LectureSession.session_type == "testing")
    )
    if user.role == Role.FACULTY:
        faculty = faculty_profile(db, user)
        query = query.filter(LectureSession.faculty_id == faculty.id)
    elif user.role == Role.HOD:
        query = query.filter(Division.department_id == scoped_department(user, db))
    else:
        raise HTTPException(403, "Faculty or HOD role required")

    rows = query.order_by(LectureSession.started_at.desc(), LectureSession.scheduled_at.desc()).all()
    if not rows:
        return []

    session_ids = [s.id for s, *_ in rows]
    events = (
        db.query(TestingRecognitionEvent)
        .filter(TestingRecognitionEvent.lecture_session_id.in_(session_ids))
        .all()
    )
    student_ids = {ev.student_id for ev in events if ev.student_id is not None}
    students = (
        {st.id: st for st in db.query(Student).filter(Student.id.in_(student_ids)).all()}
        if student_ids
        else {}
    )
    events_by_session: dict[uuid.UUID, list[TestingRecognitionEvent]] = defaultdict(list)
    for ev in events:
        events_by_session[ev.lecture_session_id].append(ev)

    results = []
    for session, subject, division, entry, faculty_user in rows:
        ev_list = events_by_session.get(session.id, [])
        recognized_ids: dict[uuid.UUID, dict] = {}
        unknown_count = 0
        uncertain_count = 0
        for ev in ev_list:
            if ev.status == "matched" and ev.student_id and ev.student_id in students:
                st = students[ev.student_id]
                if st.id not in recognized_ids:
                    recognized_ids[st.id] = {
                        "student_id": str(st.id),
                        "full_name": st.full_name,
                        "enrollment_number": st.enrollment_number,
                    }
            elif ev.status == "unknown":
                unknown_count += 1
            elif ev.status == "uncertain_manual_verification":
                uncertain_count += 1
        end_ref = as_aware(session.ended_at) if session.ended_at else datetime.now(timezone.utc)
        duration_seconds = (
            max(0, int((end_ref - as_aware(session.started_at)).total_seconds()))
            if session.started_at
            else 0
        )
        ce = aggregate_classroom_engagement(db, session)
        results.append({
            "id": str(session.id),
            "timetable_entry_id": str(session.timetable_entry_id) if session.timetable_entry_id else None,
            "subject_id": str(session.subject_id),
            "subject_code": subject.code,
            "subject_name": subject.name,
            "division_id": str(session.division_id),
            "division_name": division.name,
            "batch": entry.batch if entry else None,
            "faculty_name": faculty_user.full_name,
            "session_type": session.session_type,
            "status": session.status.value,
            "started_at": session.started_at,
            "ended_at": session.ended_at,
            "duration_seconds": duration_seconds,
            "scheduled_day_of_week": entry.day_of_week if entry else None,
            "scheduled_starts_at": entry.starts_at if entry else None,
            "scheduled_ends_at": entry.ends_at if entry else None,
            "recognized_students_count": len(recognized_ids),
            "recognized_students": list(recognized_ids.values()),
            "unknown_faces_count": unknown_count,
            "uncertain_faces_count": uncertain_count,
            "total_events": len(ev_list),
            "engagement_status": ce["status"],
            "classroom_engagement": ce,
        })
    return results
>>>>>>> Stashed changes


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
