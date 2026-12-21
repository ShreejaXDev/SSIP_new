import uuid
from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.dependencies import CurrentUser, Db, require_roles, scoped_department
from app.models import (AcademicYear, AttendanceStatus, AuditLog, Batch, Department, Division, Faculty,
                        AttendanceRecord, FacultySubjectAssignment, HOD, LectureReport,
                        LectureSession, LectureStatus, Role, Semester, Student,
                        StudentFaceConsent, StudentFaceEmbedding, Subject, TimetableEntry, User)
from app.timetable_slots import is_valid_teaching_range, overlaps_short_break, slot_catalog
from app.schemas import (AcademicYearCreate, AcademicYearOutput, AttendanceCorrection, DepartmentCreate, DepartmentOutput,
                        DivisionCreate, DivisionOutput, FacultyAssignmentCreate, FacultyAssignmentOutput, LoginInput,
                        FaceConsentInput, FacultyRegister, FacultyUpdate, HODRegister, HODUpdate, SemesterCreate,
                        SemesterOutput, StudentCreate, StudentOutput, StudentUpdate,
                        HODStudentOutput,
                        SubjectCreate, SubjectOutput,
                        LectureStartInput, PasswordChangeInput, ProfileUpdate, TimetableCreate, TimetableOutput, TokenOutput, UserCreate, UserOutput,
                        UserUpdate, VisionObservationBatch)
from app.security import create_access_token, hash_password, verify_password
from app.services.lecture_workflow import (CLASSROOM_TZ, attendance_counts, attendance_report,
                                           batch_report_payloads, create_final_report, faculty_profile,
                                           faculty_timetable, finalize_attendance,
                                           owned_session, report_payload, session_payload,
                                           set_attendance, start_lecture,
                                           student_engagement_payload, can_access_timetable_entry,
                                           save_vision_observations, finalize_engagement)

router = APIRouter(prefix="/api")


def audit(db: Session, actor: User, action: str, resource_type: str, resource_id: uuid.UUID | None):
    db.add(AuditLog(actor_user_id=actor.id, action=action, resource_type=resource_type,
                    resource_id=str(resource_id) if resource_id else None))


def ensure_staff_credentials_available(db: Session, email: str, employee_id: str):
    if db.query(User).filter(User.email == email.lower()).first():
        raise HTTPException(409, "Email already registered")
    if db.query(Faculty).filter(Faculty.employee_id == employee_id).first() or db.query(HOD).filter(HOD.employee_id == employee_id).first():
        raise HTTPException(409, "Employee ID already registered")


def faculty_payload(profile: Faculty):
    return {"id": profile.id, "user_id": profile.user_id, "full_name": profile.user.full_name,
            "email": profile.user.email, "is_active": profile.user.is_active,
            "department_id": profile.department_id, "employee_id": profile.employee_id,
            "abbreviation": profile.abbreviation, "designation": profile.designation,
            "qualification": profile.qualification, "degree": profile.degree,
            "specialization": profile.specialization, "institution": profile.institution,
            "experience_years": profile.experience_years, "profile_photo_url": profile.profile_photo_url,
            "contact_number": profile.contact_number, "gender": profile.gender,
            "date_of_birth": profile.date_of_birth, "address": profile.address,
            "role": profile.user.role.value}


def hod_payload(profile: HOD):
    teaching = profile.user.faculty
    return {"id": profile.id, "user_id": profile.user_id, "full_name": profile.user.full_name,
            "email": profile.user.email, "is_active": profile.user.is_active,
            "department_id": profile.department_id, "employee_id": profile.employee_id,
            "abbreviation": profile.abbreviation, "qualification": profile.qualification,
            "specialization": profile.specialization, "experience_years": profile.experience_years,
            "designation": profile.designation, "profile_photo_url": profile.profile_photo_url,
            "contact_number": profile.contact_number, "gender": profile.gender,
            "date_of_birth": profile.date_of_birth, "address": profile.address,
            "also_teaches": teaching is not None, "faculty_id": teaching.id if teaching else None}


def ensure_teaching_profile(db: Session, user: User, department_id, employee_id: str, abbreviation: str | None, designation: str | None, qualification: str | None, specialization: str | None, contact_number: str | None, profile_photo_url: str | None):
    profile = db.query(Faculty).filter_by(user_id=user.id).first()
    if profile:
        profile.department_id = department_id
        profile.abbreviation = abbreviation or profile.abbreviation
        profile.designation = designation or profile.designation
        return profile
    profile = Faculty(user_id=user.id, department_id=department_id, employee_id=employee_id,
                      abbreviation=abbreviation, designation=designation or "Head of Department",
                      qualification=qualification, specialization=specialization,
                      contact_number=contact_number, profile_photo_url=profile_photo_url)
    db.add(profile)
    db.flush()
    return profile


def student_payload(student: Student, db: Session, latest_consents=None):
    if student.face_embedding and student.face_embedding.active:
        enrollment_status = "enrolled"
    else:
        latest = (latest_consents.get(student.id) if latest_consents is not None else
                  db.query(StudentFaceConsent).filter_by(student_id=student.id).order_by(StudentFaceConsent.recorded_at.desc()).first())
        enrollment_status = "consented_pending" if latest and latest.consent_given else "consent_declined" if latest else "not_enrolled"
    return {"id": student.id, "full_name": student.full_name, "enrollment_number": student.enrollment_number,
            "roll_number": student.roll_number, "division_id": student.division_id, "email": student.email,
            "contact_number": student.contact_number, "date_of_birth": student.date_of_birth,
            "profile_photo_url": student.profile_photo_url, "is_active": student.is_active,
            "face_enrollment_status": enrollment_status}


def update_staff_profile(profile, body_data: dict, db: Session, actor: User):
    user = profile.user
    if body_data.get("email") is not None:
        email = body_data["email"].lower()
        if db.query(User).filter(User.email == email, User.id != user.id).first():
            raise HTTPException(409, "Email already registered")
        user.email = email
    if body_data.get("full_name") is not None:
        user.full_name = body_data["full_name"]
    if body_data.get("password"):
        user.password_hash = hash_password(body_data["password"])
    if body_data.get("is_active") is not None:
        user.is_active = body_data["is_active"]
    if body_data.get("department_id"):
        if not db.get(Department, body_data["department_id"]):
            raise HTTPException(404, "Department not found")
    if body_data.get("employee_id"):
        other_faculty = db.query(Faculty).filter(Faculty.employee_id == body_data["employee_id"], Faculty.user_id != user.id).first()
        other_hod = db.query(HOD).filter(HOD.employee_id == body_data["employee_id"], HOD.user_id != user.id).first()
        if other_faculty or other_hod:
            raise HTTPException(409, "Employee ID already registered")
    excluded = {"email", "full_name", "password", "is_active"}
    for key, value in body_data.items():
        if key not in excluded:
            setattr(profile, key, value)
    audit(db, actor, "staff.profile_updated", profile.__tablename__, profile.id)
    db.commit()
    db.refresh(profile)
    return faculty_payload(profile) if isinstance(profile, Faculty) else hod_payload(profile)


@router.get("/admin/dashboard")
def admin_dashboard(db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    dept_rows = (
        db.query(
            Department.id,
            Department.code,
            Department.name,
            select(func.count(Student.id))
            .join(Division, Division.id == Student.division_id)
            .where(Division.department_id == Department.id, Student.is_active.is_(True))
            .correlate(Department)
            .scalar_subquery(),
            select(func.count(Faculty.id))
            .join(User, User.id == Faculty.user_id)
            .where(Faculty.department_id == Department.id, User.is_active.is_(True))
            .correlate(Department)
            .scalar_subquery(),
            select(func.count(HOD.id))
            .join(User, User.id == HOD.user_id)
            .where(HOD.department_id == Department.id, User.is_active.is_(True))
            .correlate(Department)
            .scalar_subquery(),
            select(func.count(Division.id))
            .where(Division.department_id == Department.id)
            .correlate(Department)
            .scalar_subquery(),
            select(func.count(Subject.id))
            .where(Subject.department_id == Department.id)
            .correlate(Department)
            .scalar_subquery(),
        )
        .filter(Department.is_active.is_(True))
        .order_by(Department.name)
        .all()
    )
    department_stats = [
        {
            "id": str(dept_id),
            "code": code,
            "name": name,
            "students": int(students or 0),
            "faculty": int(faculty or 0),
            "hods": int(hods or 0),
            "divisions": int(divisions or 0),
            "subjects": int(subjects or 0),
        }
        for dept_id, code, name, students, faculty, hods, divisions, subjects in dept_rows
    ]

    recent_users = db.query(User).order_by(User.created_at.desc()).limit(6).all()
    recent_registrations = [
        {"id": str(u.id), "name": u.full_name, "category": u.role.value, "detail": u.email, "created_at": u.created_at}
        for u in recent_users
    ]

    logs = (
        db.query(AuditLog, User.full_name)
        .outerjoin(User, User.id == AuditLog.actor_user_id)
        .order_by(AuditLog.occurred_at.desc())
        .limit(8)
        .all()
    )
    recent_activity = [
        {
            "id": str(log.id),
            "action": log.action,
            "resource_type": log.resource_type,
            "actor_name": actor_name or "System",
            "created_at": log.occurred_at,
        }
        for log, actor_name in logs
    ]

    counts = db.query(
        select(func.count(Faculty.id)).join(User, User.id == Faculty.user_id).where(User.is_active.is_(True)).scalar_subquery(),
        select(func.count(HOD.id)).join(User, User.id == HOD.user_id).where(User.is_active.is_(True)).scalar_subquery(),
        select(func.count(Student.id)).where(Student.is_active.is_(True)).scalar_subquery(),
        select(func.count(Division.id)).scalar_subquery(),
        select(func.count(TimetableEntry.id)).where(TimetableEntry.active.is_(True)).scalar_subquery(),
        select(func.count(AcademicYear.id)).scalar_subquery(),
        select(func.count(Semester.id)).scalar_subquery(),
        select(func.count(Subject.id)).scalar_subquery(),
        select(func.count(FacultySubjectAssignment.id)).scalar_subquery(),
        select(func.count(LectureSession.id)).where(
            LectureSession.status.in_([LectureStatus.COMPLETED, LectureStatus.REPORT_GENERATED])
        ).scalar_subquery(),
    ).one()

    return {
        "total_faculty": int(counts[0] or 0),
        "total_hods": int(counts[1] or 0),
        "total_students": int(counts[2] or 0),
        "total_departments": len(department_stats),
        "total_divisions": int(counts[3] or 0),
        "registered_classes": int(counts[4] or 0),
        "academic_summary": {
            "academic_years": int(counts[5] or 0),
            "semesters": int(counts[6] or 0),
            "subjects": int(counts[7] or 0),
            "assignments": int(counts[8] or 0),
            "completed_lectures": int(counts[9] or 0),
        },
        "department_stats": department_stats,
        "recent_registrations": recent_registrations[:6],
        "recent_activity": recent_activity,
    }


@router.post("/admin/faculty", status_code=201)
def register_faculty(body: FacultyRegister, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    if not db.get(Department, body.department_id):
        raise HTTPException(404, "Department not found")
    ensure_staff_credentials_available(db, body.email, body.employee_id)
    user = User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name, role=Role.FACULTY, is_active=body.is_active)
    db.add(user)
    db.flush()
    values = body.model_dump(exclude={"email", "password", "full_name", "is_active"})
    profile = Faculty(user_id=user.id, **values)
    db.add(profile)
    audit(db, admin, "faculty.registered", "faculty", profile.id)
    db.commit()
    db.refresh(profile)
    return faculty_payload(profile)


@router.get("/admin/faculty")
def list_faculty(db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    return [faculty_payload(row) for row in db.query(Faculty).options(joinedload(Faculty.user)).join(User).order_by(User.full_name).all()]


@router.get("/hod/faculty")
def hod_department_faculty(db: Db, user: User = Depends(require_roles(Role.HOD))):
    department_id = scoped_department(user, db)
    profiles = db.query(Faculty).options(joinedload(Faculty.user)).join(User).filter(Faculty.department_id == department_id, User.is_active.is_(True)).order_by(User.full_name).all()
    ids = [profile.id for profile in profiles]
    assignments = {}
    timetable = {}
    if ids:
        rows = db.query(FacultySubjectAssignment, Subject, Division, AcademicYear).join(
            Subject, Subject.id == FacultySubjectAssignment.subject_id).join(
            Division, Division.id == FacultySubjectAssignment.division_id).join(
            AcademicYear, AcademicYear.id == FacultySubjectAssignment.academic_year_id).filter(
            FacultySubjectAssignment.faculty_id.in_(ids)).all()
        for assignment, subject, division, year in rows:
            assignments.setdefault(assignment.faculty_id, []).append(
                {"subject": subject.name, "division": division.name, "academic_year": year.label})
        slots = db.query(TimetableEntry, Subject, Division).join(
            Subject, Subject.id == TimetableEntry.subject_id).join(
            Division, Division.id == TimetableEntry.division_id).filter(
            TimetableEntry.faculty_id.in_(ids), TimetableEntry.active.is_(True)).order_by(
            TimetableEntry.day_of_week, TimetableEntry.starts_at).all()
        for entry, subject, division in slots:
            timetable.setdefault(entry.faculty_id, []).append(
                {"subject": subject.name, "division": division.name, "day_of_week": entry.day_of_week,
                 "starts_at": entry.starts_at, "ends_at": entry.ends_at})
    return [{**faculty_payload(profile), "assignments": assignments.get(profile.id, []),
             "timetable": timetable.get(profile.id, [])} for profile in profiles]


@router.get("/hod/dashboard")
def hod_dashboard(db: Db, user: User = Depends(require_roles(Role.HOD))):
    department_id = scoped_department(user, db)
    division_ids = select(Division.id).where(Division.department_id == department_id)
    today_weekday = datetime.now(CLASSROOM_TZ).weekday()

    summary_row = db.query(
        Department.name,
        Department.code,
        select(func.avg(LectureReport.attendance_percentage))
        .join(LectureSession, LectureSession.id == LectureReport.lecture_session_id)
        .where(LectureSession.division_id.in_(division_ids))
        .scalar_subquery(),
        select(func.avg(LectureReport.average_engagement))
        .join(LectureSession, LectureSession.id == LectureReport.lecture_session_id)
        .where(LectureSession.division_id.in_(division_ids))
        .scalar_subquery(),
        select(func.count(TimetableEntry.id))
        .where(TimetableEntry.active.is_(True), TimetableEntry.division_id.in_(division_ids), TimetableEntry.day_of_week == today_weekday)
        .scalar_subquery(),
        select(func.count(LectureSession.id))
        .where(LectureSession.division_id.in_(division_ids))
        .scalar_subquery(),
    ).filter(Department.id == department_id).first()

    dept_name, dept_code, raw_avg_att, raw_avg_eng, today_lectures, lecture_sessions = summary_row if summary_row else ("", "", None, None, 0, 0)
    avg_att = round(raw_avg_att, 1) if raw_avg_att is not None else None
    avg_eng = round(raw_avg_eng, 4) if raw_avg_eng is not None else None

    div_rows = (
        db.query(
            Division.id,
            Division.name,
            select(func.count(Student.id))
            .where(Student.division_id == Division.id, Student.is_active.is_(True))
            .correlate(Division)
            .scalar_subquery(),
            select(func.count(TimetableEntry.id))
            .where(TimetableEntry.division_id == Division.id, TimetableEntry.active.is_(True))
            .correlate(Division)
            .scalar_subquery(),
            select(func.avg(LectureReport.attendance_percentage))
            .join(LectureSession, LectureSession.id == LectureReport.lecture_session_id)
            .where(LectureSession.division_id == Division.id)
            .correlate(Division)
            .scalar_subquery(),
        )
        .filter(Division.department_id == department_id)
        .order_by(Division.name)
        .all()
    )
    division_stats = [
        {
            "id": str(div_id),
            "name": div_name,
            "students": int(st_count or 0),
            "weekly_lectures": int(slot_count or 0),
            "average_attendance": round(avg_val, 1) if avg_val is not None else None,
        }
        for div_id, div_name, st_count, slot_count, avg_val in div_rows
    ]

    faculty_rows = (
        db.query(
            Faculty.id,
            User.full_name,
            Faculty.employee_id,
            select(func.count(TimetableEntry.id))
            .where(TimetableEntry.faculty_id == Faculty.id, TimetableEntry.active.is_(True))
            .correlate(Faculty)
            .scalar_subquery(),
            select(func.count(func.distinct(FacultySubjectAssignment.subject_id)))
            .where(FacultySubjectAssignment.faculty_id == Faculty.id)
            .correlate(Faculty)
            .scalar_subquery(),
            select(func.count(LectureSession.id))
            .where(LectureSession.faculty_id == Faculty.id)
            .correlate(Faculty)
            .scalar_subquery(),
        )
        .join(User, User.id == Faculty.user_id)
        .filter(Faculty.department_id == department_id, User.is_active.is_(True))
        .order_by(User.full_name)
        .all()
    )
    faculty_workload = [
        {
            "id": str(fac_id),
            "full_name": full_name,
            "employee_id": employee_id,
            "weekly_lectures": int(weekly_count or 0),
            "subjects_count": int(subj_count or 0),
            "sessions_conducted": int(sess_count or 0),
        }
        for fac_id, full_name, employee_id, weekly_count, subj_count, sess_count in faculty_rows
    ]

    sessions = (
        db.query(LectureSession, Subject, Division, User)
        .join(Subject, Subject.id == LectureSession.subject_id)
        .join(Division, Division.id == LectureSession.division_id)
        .join(Faculty, Faculty.id == LectureSession.faculty_id)
        .join(User, User.id == Faculty.user_id)
        .filter(LectureSession.division_id.in_(division_ids))
        .order_by(LectureSession.scheduled_at.desc())
        .limit(6)
        .all()
    )
    recent_sessions = [
        {
            "id": str(sess.id),
            "subject": subj.name,
            "division": div.name,
            "faculty_name": faculty_user.full_name,
            "status": sess.status.value,
            "scheduled_at": sess.scheduled_at,
        }
        for sess, subj, div, faculty_user in sessions
    ]

    return {
        "department": dept_name or "",
        "department_code": dept_code or "",
        "faculty": len(faculty_workload),
        "divisions": len(division_stats),
        "students": sum(d["students"] for d in division_stats),
        "weekly_lectures": sum(d["weekly_lectures"] for d in division_stats),
        "today_lectures": int(today_lectures or 0),
        "lecture_sessions": int(lecture_sessions or 0),
        "average_attendance": avg_att,
        "average_engagement": avg_eng,
        "division_stats": division_stats,
        "faculty_workload": faculty_workload,
        "recent_sessions": recent_sessions,
    }


@router.get("/admin/faculty/{faculty_id}")
def get_faculty(faculty_id: uuid.UUID, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    profile = db.get(Faculty, faculty_id)
    if not profile:
        raise HTTPException(404, "Faculty not found")
    return faculty_payload(profile)


@router.patch("/admin/faculty/{faculty_id}")
def update_faculty(faculty_id: uuid.UUID, body: FacultyUpdate, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    profile = db.get(Faculty, faculty_id)
    if not profile:
        raise HTTPException(404, "Faculty not found")
    return update_staff_profile(profile, body.model_dump(exclude_unset=True), db, admin)


@router.post("/admin/hods", status_code=201)
def register_hod(body: HODRegister, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    if not db.get(Department, body.department_id):
        raise HTTPException(404, "Department not found")
    ensure_staff_credentials_available(db, body.email, body.employee_id)
    user = User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name, role=Role.HOD, is_active=body.is_active)
    db.add(user)
    db.flush()
    values = body.model_dump(exclude={"email", "password", "full_name", "is_active", "also_teaches"})
    profile = HOD(user_id=user.id, **values)
    if body.also_teaches:
        ensure_teaching_profile(db, user, body.department_id, body.employee_id, body.abbreviation, body.designation, body.qualification, body.specialization, body.contact_number, body.profile_photo_url)
    db.add(profile)
    audit(db, admin, "hod.registered", "hod", profile.id)
    db.commit()
    db.refresh(profile)
    return hod_payload(profile)


@router.get("/admin/hods")
def list_hods(db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    return [hod_payload(row) for row in db.query(HOD).options(joinedload(HOD.user).joinedload(User.faculty)).join(User).order_by(User.full_name).all()]


@router.get("/admin/hods/{hod_id}")
def get_hod(hod_id: uuid.UUID, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    profile = db.query(HOD).options(joinedload(HOD.user).joinedload(User.faculty)).filter_by(id=hod_id).first()
    if not profile:
        raise HTTPException(404, "HOD not found")
    return hod_payload(profile)


@router.patch("/admin/hods/{hod_id}")
def update_hod(hod_id: uuid.UUID, body: HODUpdate, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    profile = db.get(HOD, hod_id)
    if not profile:
        raise HTTPException(404, "HOD not found")
    data = body.model_dump(exclude_unset=True)
    also_teaches = data.pop("also_teaches", None)
    result = update_staff_profile(profile, data, db, admin)
    if also_teaches:
        ensure_teaching_profile(db, profile.user, profile.department_id, profile.employee_id, profile.abbreviation, profile.designation, profile.qualification, profile.specialization, profile.contact_number, profile.profile_photo_url)
        db.commit()
        db.refresh(profile)
        return hod_payload(profile)
    return result


@router.post("/students", response_model=StudentOutput, status_code=201)
def register_student(body: StudentCreate, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    if not db.get(Division, body.division_id):
        raise HTTPException(404, "Division not found")
    if db.query(Student.id).filter(Student.enrollment_number == body.enrollment_number).first():
        raise HTTPException(409, "Enrollment number already registered")
    if body.email and db.query(Student.id).filter(Student.email == body.email.lower()).first():
        raise HTTPException(409, "Student email already registered")
    if db.query(Student.id).filter(Student.division_id == body.division_id, Student.roll_number == body.roll_number).first():
        raise HTTPException(409, "Roll number already used in this division")
    values = body.model_dump()
    if values.get("email"):
        values["email"] = values["email"].lower()
    student = Student(**values)
    db.add(student)
    db.flush()
    audit(db, admin, "student.registered", "student", student.id)
    db.commit()
    db.refresh(student)
    return student_payload(student, db)


@router.get("/students")
def list_students(db: Db, user: User = Depends(require_roles(Role.ADMIN, Role.HOD)), division_id: uuid.UUID | None = None, academic_year_id: uuid.UUID | None = None, semester_id: uuid.UUID | None = None):
    query = db.query(Student).join(Division)
    if user.role == Role.HOD:
        query = query.filter(Division.department_id == scoped_department(user, db))
    if division_id:
        query = query.filter(Student.division_id == division_id)
    if academic_year_id:
        query = query.filter(Division.academic_year_id == academic_year_id)
    if semester_id:
        query = query.filter(Division.semester_id == semester_id)
    students = query.options(joinedload(Student.face_embedding)).order_by(Student.full_name).all()
    consents = {}
    if students:
        records = db.query(StudentFaceConsent).filter(StudentFaceConsent.student_id.in_([s.id for s in students])).order_by(StudentFaceConsent.recorded_at.desc(), StudentFaceConsent.id.desc()).all()
        for record in records:
            consents.setdefault(record.student_id, record)
    rows = [student_payload(row, db, consents) for row in students]
    if user.role == Role.HOD:
        return [HODStudentOutput(**{key: value for key, value in row.items() if key != "face_enrollment_status"}) for row in rows]
    return rows


@router.get("/students/{student_id}")
def get_student(student_id: uuid.UUID, db: Db, user: User = Depends(require_roles(Role.ADMIN, Role.HOD))):
    student = db.get(Student, student_id)
    division = db.get(Division, student.division_id) if student else None
    if not student or (user.role == Role.HOD and (not division or division.department_id != scoped_department(user, db))):
        raise HTTPException(404, "Student not found")
    payload = student_payload(student, db)
    if user.role == Role.HOD:
        return HODStudentOutput(**{key: value for key, value in payload.items() if key != "face_enrollment_status"})
    return payload


@router.patch("/students/{student_id}", response_model=StudentOutput)
def update_student(student_id: uuid.UUID, body: StudentUpdate, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(404, "Student not found")
    updates = body.model_dump(exclude_unset=True)
    if updates.get("division_id") and not db.get(Division, updates["division_id"]):
        raise HTTPException(404, "Division not found")
    enrollment_number = updates.get("enrollment_number", student.enrollment_number)
    if db.query(Student.id).filter(Student.enrollment_number == enrollment_number, Student.id != student.id).first():
        raise HTTPException(409, "Enrollment number already registered")
    email = updates.get("email", student.email)
    if email and db.query(Student.id).filter(Student.email == email.lower(), Student.id != student.id).first():
        raise HTTPException(409, "Student email already registered")
    target_division_id = updates.get("division_id", student.division_id)
    roll_number = updates.get("roll_number", student.roll_number)
    if db.query(Student.id).filter(Student.division_id == target_division_id, Student.roll_number == roll_number, Student.id != student.id).first():
        raise HTTPException(409, "Roll number already used in this division")
    for key, value in updates.items():
        setattr(student, key, value.lower() if key == "email" and value else value)
    audit(db, admin, "student.updated", "student", student.id)
    db.commit()
    db.refresh(student)
    return student_payload(student, db)


@router.post("/students/{student_id}/face-consent", status_code=201)
def record_face_consent(student_id: uuid.UUID, body: FaceConsentInput, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(404, "Student not found")
    record = StudentFaceConsent(student_id=student.id, recorded_by_user_id=admin.id, consent_given=body.consent_given)
    db.add(record)
    if not body.consent_given and student.face_embedding:
        student.face_embedding.active = False
    audit(db, admin, "student.face_consent.recorded", "student", student.id)
    db.commit()
    return {"student_id": str(student.id), "consent_given": body.consent_given, "enrollment_status": "pending_model_enrollment" if body.consent_given else "consent_declined"}


@router.post("/auth/login", response_model=TokenOutput)
def login(body: LoginInput, db: Db):
    user = db.query(User).filter(User.email == body.email.lower()).first()
    if not user or not user.is_active or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password", headers={"WWW-Authenticate": "Bearer"})
    if user.role != body.role:
        raise HTTPException(status_code=401, detail="These credentials do not match the selected role", headers={"WWW-Authenticate": "Bearer"})
    return TokenOutput(access_token=create_access_token(str(user.id)))


@router.get("/auth/me", response_model=UserOutput)
def me(user: CurrentUser):
    return user


@router.patch("/auth/profile", response_model=UserOutput)
def update_own_profile(body: ProfileUpdate, db: Db, user: CurrentUser):
    data = body.model_dump(exclude_unset=True)
    if data.get("email"):
        email = data["email"].lower()
        if db.query(User).filter(User.email == email, User.id != user.id).first():
            raise HTTPException(409, "Email already registered")
        user.email = email
    if "full_name" in data:
        user.full_name = data["full_name"]
    if "profile_photo_url" in data:
        user.profile_photo_url = data["profile_photo_url"]
    audit(db, user, "account.profile_updated", "user", user.id)
    db.commit()
    db.refresh(user)
    return user


@router.post("/auth/change-password", status_code=204)
def change_password(body: PasswordChangeInput, db: Db, user: CurrentUser):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    audit(db, user, "account.password_changed", "user", user.id)
    db.commit()


@router.post("/users", response_model=UserOutput, status_code=201)
def create_user(body: UserCreate, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    if db.query(User).filter(User.email == body.email.lower()).first():
        raise HTTPException(409, "Email already registered")
    if body.role == Role.ADMIN:
        raise HTTPException(400, "Admin accounts must be provisioned out of band")
    department_id = body.department_id
    employee_id = body.employee_id
    if body.role in (Role.FACULTY, Role.HOD):
        department = db.get(Department, department_id) if department_id else None
        if not department:
            raise HTTPException(422, "Faculty and HOD accounts require a valid department")
        if not employee_id:
            raise HTTPException(422, "Employee ID is required")
        if body.role == Role.FACULTY and db.query(Faculty).filter_by(employee_id=employee_id).first():
            raise HTTPException(409, "Employee ID already registered")
        if body.role == Role.HOD and db.query(HOD).filter_by(employee_id=employee_id).first():
            raise HTTPException(409, "Employee ID already registered")
    user = User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name, role=body.role)
    db.add(user)
    db.flush()
    if body.role == Role.FACULTY:
        db.add(Faculty(user_id=user.id, department_id=department_id, employee_id=employee_id))
    elif body.role == Role.HOD:
        db.add(HOD(user_id=user.id, department_id=department_id, employee_id=employee_id))
    audit(db, admin, "user.created", "user", user.id)
    db.commit()
    db.refresh(user)
    return user


@router.get("/users", response_model=list[UserOutput])
def list_users(db: Db, admin: User = Depends(require_roles(Role.ADMIN)), role: Role | None = None):
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    return query.order_by(User.full_name).all()


@router.get("/users/{user_id}", response_model=UserOutput)
def get_user(user_id: uuid.UUID, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    return user


@router.patch("/users/{user_id}", response_model=UserOutput)
def update_user(user_id: uuid.UUID, body: UserUpdate, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    if user.role == Role.ADMIN:
        raise HTTPException(403, "Admin account edits must be performed out of band")
    data = body.model_dump(exclude_unset=True)
    if "email" in data:
        email = data["email"].lower()
        if db.query(User).filter(User.email == email, User.id != user.id).first():
            raise HTTPException(409, "Email already registered")
        user.email = email
    if "full_name" in data:
        user.full_name = data["full_name"]
    if "password" in data and data["password"]:
        user.password_hash = hash_password(data["password"])
    if "is_active" in data:
        user.is_active = data["is_active"]
    profile = user.faculty or user.hod
    if profile:
        if "department_id" in data and data["department_id"]:
            if not db.get(Department, data["department_id"]):
                raise HTTPException(404, "Department not found")
            profile.department_id = data["department_id"]
        if "employee_id" in data and data["employee_id"]:
            other_faculty = db.query(Faculty).filter(Faculty.employee_id == data["employee_id"], Faculty.user_id != user.id).first()
            other_hod = db.query(HOD).filter(HOD.employee_id == data["employee_id"], HOD.user_id != user.id).first()
            if other_faculty or other_hod:
                raise HTTPException(409, "Employee ID already registered")
            profile.employee_id = data["employee_id"]
    audit(db, admin, "user.updated", "user", user.id)
    db.commit()
    db.refresh(user)
    return user


@router.get("/departments", response_model=list[DepartmentOutput])
def list_departments(db: Db, user: CurrentUser):
    query = db.query(Department).filter(Department.is_active.is_(True))
    department_id = scoped_department(user, db)
    if department_id:
        query = query.filter(Department.id == department_id)
    return query.order_by(Department.name).all()


@router.post("/departments", response_model=DepartmentOutput, status_code=201)
def create_department(body: DepartmentCreate, db: Db, user: User = Depends(require_roles(Role.ADMIN))):
    item = Department(code=body.code.upper(), name=body.name)
    db.add(item)
    db.flush()
    audit(db, user, "department.created", "department", item.id)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(409, "Department code or name already exists") from exc
    db.refresh(item)
    return item


@router.post("/academic-years", status_code=201)
def create_academic_year(body: AcademicYearCreate, db: Db, user: User = Depends(require_roles(Role.ADMIN))):
    if body.ends_on <= body.starts_on:
        raise HTTPException(422, "Academic year end must follow its start")
    if body.is_current:
        db.query(AcademicYear).update({AcademicYear.is_current: False})
    item = AcademicYear(**body.model_dump())
    db.add(item)
    db.flush()
    audit(db, user, "academic_year.created", "academic_year", item.id)
    db.commit()
    db.refresh(item)
    return item


@router.get("/academic-years", response_model=list[AcademicYearOutput])
def list_academic_years(db: Db, user: CurrentUser):
    return db.query(AcademicYear).order_by(AcademicYear.starts_on.desc()).all()


@router.post("/semesters", status_code=201)
def create_semester(body: SemesterCreate, db: Db, user: User = Depends(require_roles(Role.ADMIN))):
    item = Semester(**body.model_dump())
    db.add(item)
    db.flush()
    audit(db, user, "semester.created", "semester", item.id)
    db.commit()
    db.refresh(item)
    return item


@router.get("/semesters", response_model=list[SemesterOutput])
def list_semesters(db: Db, user: CurrentUser):
    return db.query(Semester).order_by(Semester.number).all()


@router.post("/divisions", response_model=DivisionOutput, status_code=201)
def create_division(body: DivisionCreate, db: Db, user: User = Depends(require_roles(Role.ADMIN))):
    if not db.get(Department, body.department_id) or not db.get(AcademicYear, body.academic_year_id) or not db.get(Semester, body.semester_id):
        raise HTTPException(404, "Department, academic year or semester not found")
    item = Division(**body.model_dump())
    db.add(item)
    db.flush()
    audit(db, user, "division.created", "division", item.id)
    db.commit()
    db.refresh(item)
    return item


@router.get("/divisions", response_model=list[DivisionOutput])
def list_divisions(db: Db, user: CurrentUser, academic_year_id: uuid.UUID | None = None, semester_id: uuid.UUID | None = None):
    query = db.query(Division)
    department_id = scoped_department(user, db)
    if department_id:
        query = query.filter(Division.department_id == department_id)
    if academic_year_id:
        query = query.filter(Division.academic_year_id == academic_year_id)
    if semester_id:
        query = query.filter(Division.semester_id == semester_id)
    return query.order_by(Division.name).all()


@router.post("/subjects", status_code=201)
def create_subject(body: SubjectCreate, db: Db, user: User = Depends(require_roles(Role.ADMIN))):
    if not db.get(Department, body.department_id):
        raise HTTPException(404, "Department not found")
    item = Subject(department_id=body.department_id, code=body.code.upper(), name=body.name)
    db.add(item)
    db.flush()
    audit(db, user, "subject.created", "subject", item.id)
    db.commit()
    db.refresh(item)
    return item


@router.get("/subjects", response_model=list[SubjectOutput])
def list_subjects(db: Db, user: CurrentUser, department_id: uuid.UUID | None = None):
    query = db.query(Subject)
    own_department = scoped_department(user, db)
    if own_department:
        query = query.filter(Subject.department_id == own_department)
    elif department_id:
        query = query.filter(Subject.department_id == department_id)
    return query.order_by(Subject.name).all()


@router.post("/faculty-assignments", status_code=201)
def assign_faculty(body: FacultyAssignmentCreate, db: Db, user: User = Depends(require_roles(Role.ADMIN))):
    faculty = db.get(Faculty, body.faculty_id)
    subject = db.get(Subject, body.subject_id)
    division = db.get(Division, body.division_id)
    academic_year = db.get(AcademicYear, body.academic_year_id)
    if not all((faculty, subject, division, academic_year)):
        raise HTTPException(404, "Faculty, subject, division or academic year not found")
    if len({faculty.department_id, subject.department_id, division.department_id}) > 1:
        raise HTTPException(422, "Faculty, subject and division must belong to one department")
    assignment = FacultySubjectAssignment(**body.model_dump())
    db.add(assignment)
    db.flush()
    audit(db, user, "faculty_assignment.created", "faculty_subject_assignment", assignment.id)
    db.commit()
    return {"id": str(assignment.id)}


@router.get("/faculty-assignments", response_model=list[FacultyAssignmentOutput])
def list_faculty_assignments(db: Db, admin: User = Depends(require_roles(Role.ADMIN)), faculty_id: uuid.UUID | None = None, division_id: uuid.UUID | None = None):
    query = db.query(FacultySubjectAssignment)
    if faculty_id:
        query = query.filter(FacultySubjectAssignment.faculty_id == faculty_id)
    if division_id:
        query = query.filter(FacultySubjectAssignment.division_id == division_id)
    return query.all()


def batch_tokens(value: str | None) -> set[str]:
    if not value:
        return set()
    return {part.strip().upper() for part in value.replace("/", ",").replace("-", ",").split(",") if part.strip()}


def batches_overlap(left: str | None, right: str | None) -> bool:
    left_tokens, right_tokens = batch_tokens(left), batch_tokens(right)
    if not left_tokens or not right_tokens:
        return True
    return bool(left_tokens & right_tokens)


def timetable_payload(entry: TimetableEntry, db: Session, cache: dict | None = None) -> dict:
    cache = cache if cache is not None else {}
    faculty = None
    if entry.faculty_id:
        faculty = cache.setdefault("faculty", {}).get(entry.faculty_id)
        if faculty is None:
            faculty = db.get(Faculty, entry.faculty_id)
            cache["faculty"][entry.faculty_id] = faculty
    faculty_user = faculty.user if faculty else None
    subject = cache.setdefault("subject", {}).get(entry.subject_id)
    if subject is None:
        subject = db.get(Subject, entry.subject_id)
        cache["subject"][entry.subject_id] = subject
    division = cache.setdefault("division", {}).get(entry.division_id)
    if division is None:
        division = db.get(Division, entry.division_id)
        cache["division"][entry.division_id] = division
    year = cache.setdefault("year", {}).get(entry.academic_year_id)
    if year is None:
        year = db.get(AcademicYear, entry.academic_year_id)
        cache["year"][entry.academic_year_id] = year
    semester = None
    if division:
        semester = cache.setdefault("semester", {}).get(division.semester_id)
        if semester is None:
            semester = db.get(Semester, division.semester_id)
            cache["semester"][division.semester_id] = semester
    return {
        "id": entry.id, "faculty_id": entry.faculty_id, "subject_id": entry.subject_id,
        "division_id": entry.division_id, "academic_year_id": entry.academic_year_id,
        "day_of_week": entry.day_of_week, "starts_at": entry.starts_at, "ends_at": entry.ends_at,
        "room": entry.room, "lecture_type": entry.lecture_type, "batch": entry.batch,
        "effective_from": entry.effective_from, "notes": entry.notes,
        "faculty_name": faculty_user.full_name if faculty_user else None,
        "faculty_abbreviation": faculty.abbreviation if faculty else None,
        "subject_code": subject.code if subject else None, "subject_name": subject.name if subject else None,
        "division_name": division.name if division else None, "academic_year": year.label if year else None,
        "semester_id": division.semester_id if division else None,
        "semester_number": semester.number if semester else None,
    }


def ensure_faculty_assignment(db: Session, faculty_id, subject_id, division_id, academic_year_id):
    assigned = db.query(FacultySubjectAssignment).filter_by(
        faculty_id=faculty_id, subject_id=subject_id, division_id=division_id, academic_year_id=academic_year_id).first()
    if not assigned:
        db.add(FacultySubjectAssignment(faculty_id=faculty_id, subject_id=subject_id, division_id=division_id, academic_year_id=academic_year_id))
        db.flush()


@router.get("/timetable/slots")
def list_timetable_slots(user: CurrentUser):
    return slot_catalog()


@router.get("/batches")
def list_batches(db: Db, user: CurrentUser, division_id: uuid.UUID | None = None):
    query = db.query(Batch).join(Division)
    department_id = scoped_department(user, db)
    if department_id:
        query = query.filter(Division.department_id == department_id)
    if division_id:
        query = query.filter(Batch.division_id == division_id)
    return [{"id": row.id, "division_id": row.division_id, "name": row.name} for row in query.order_by(Batch.name).all()]


@router.post("/timetable", response_model=TimetableOutput, status_code=201)
def create_timetable_entry(body: TimetableCreate, db: Db, actor: User = Depends(require_roles(Role.ADMIN))):
    division = db.get(Division, body.division_id)
    faculty = db.get(Faculty, body.faculty_id) if body.faculty_id else None
    subject = db.get(Subject, body.subject_id)
    if not division or not subject or (body.faculty_id and not faculty):
        raise HTTPException(404, "Faculty, subject or division not found")
    if body.lecture_type != "other" and not faculty:
        raise HTTPException(422, "A faculty member is required for this lecture type")
    validate_timetable_slot(body, db)
    if faculty:
        ensure_faculty_assignment(db, faculty.id, subject.id, division.id, body.academic_year_id)
    values = body.model_dump(exclude={"semester_id"})
    item = TimetableEntry(**values)
    db.add(item)
    db.flush()
    audit(db, actor, "timetable_entry.created", "timetable_entry", item.id)
    db.commit()
    db.refresh(item)
    return timetable_payload(item, db)


def validate_timetable_slot(body: TimetableCreate, db: Session, exclude_id: uuid.UUID | None = None):
    if body.ends_at <= body.starts_at:
        raise HTTPException(422, "Lecture end time must follow start time")
    if overlaps_short_break(body.starts_at, body.ends_at):
        raise HTTPException(422, "Short break cannot be assigned as a lecture")
    if not is_valid_teaching_range(body.starts_at, body.ends_at, body.lecture_type):
        raise HTTPException(422, "Time range must match an official teaching slot or laboratory block")
    division = db.get(Division, body.division_id)
    if body.semester_id and division and division.semester_id != body.semester_id:
        raise HTTPException(422, "Selected semester does not match the division")
    if body.faculty_id:
        faculty = db.get(Faculty, body.faculty_id)
        subject = db.get(Subject, body.subject_id)
        if faculty and subject and division and len({faculty.department_id, subject.department_id, division.department_id}) > 1:
            raise HTTPException(422, "Faculty, subject and division must belong to one department")
    query = db.query(TimetableEntry).filter(TimetableEntry.active.is_(True), TimetableEntry.day_of_week == body.day_of_week, TimetableEntry.academic_year_id == body.academic_year_id, TimetableEntry.starts_at < body.ends_at, TimetableEntry.ends_at > body.starts_at)
    if exclude_id:
        query = query.filter(TimetableEntry.id != exclude_id)
    for other in query.all():
        practical_pair = body.lecture_type in {"practical", "laboratory"} and other.lecture_type in {"practical", "laboratory"}
        distinct_batches = practical_pair and not batches_overlap(body.batch, other.batch)
        if body.faculty_id and other.faculty_id == body.faculty_id and not (distinct_batches and other.subject_id == body.subject_id):
            raise HTTPException(409, "Faculty member already has a lecture at this time")
        if other.division_id == body.division_id and not distinct_batches:
            raise HTTPException(409, "Division already has an overlapping lecture")
        if body.room and other.room and body.room.strip().lower() == other.room.strip().lower() and not distinct_batches:
            raise HTTPException(409, "Classroom already has an overlapping booking")


@router.put("/timetable/{entry_id}", response_model=TimetableOutput)
def update_timetable_entry(entry_id: uuid.UUID, body: TimetableCreate, db: Db, actor: User = Depends(require_roles(Role.ADMIN))):
    item = db.get(TimetableEntry, entry_id)
    if not item or not item.active:
        raise HTTPException(404, "Timetable entry not found")
    division = db.get(Division, body.division_id)
    faculty = db.get(Faculty, body.faculty_id) if body.faculty_id else None
    subject = db.get(Subject, body.subject_id)
    if not division or not subject or (body.faculty_id and not faculty):
        raise HTTPException(404, "Faculty, subject or division not found")
    if body.lecture_type != "other" and not faculty:
        raise HTTPException(422, "A faculty member is required for this lecture type")
    validate_timetable_slot(body, db, exclude_id=item.id)
    if faculty:
        ensure_faculty_assignment(db, faculty.id, subject.id, division.id, body.academic_year_id)
    for key, value in body.model_dump(exclude={"semester_id"}).items():
        setattr(item, key, value)
    audit(db, actor, "timetable_entry.updated", "timetable_entry", item.id)
    db.commit()
    db.refresh(item)
    return timetable_payload(item, db)


@router.delete("/timetable/{entry_id}", status_code=204)
def delete_timetable_entry(entry_id: uuid.UUID, db: Db, actor: User = Depends(require_roles(Role.ADMIN))):
    item = db.get(TimetableEntry, entry_id)
    if not item or not item.active:
        raise HTTPException(404, "Timetable entry not found")
    item.active = False
    audit(db, actor, "timetable_entry.deactivated", "timetable_entry", item.id)
    db.commit()


@router.get("/timetable", response_model=list[TimetableOutput])
def list_timetable(db: Db, user: CurrentUser, division_id: uuid.UUID | None = None, academic_year_id: uuid.UUID | None = None, day_of_week: int | None = None):
    query = (
        db.query(TimetableEntry, Subject, Division, AcademicYear, Semester, Faculty, User)
        .join(Subject, Subject.id == TimetableEntry.subject_id)
        .join(Division, Division.id == TimetableEntry.division_id)
        .join(AcademicYear, AcademicYear.id == TimetableEntry.academic_year_id)
        .join(Semester, Semester.id == Division.semester_id)
        .outerjoin(Faculty, Faculty.id == TimetableEntry.faculty_id)
        .outerjoin(User, User.id == Faculty.user_id)
        .filter(TimetableEntry.active.is_(True))
    )
    if user.role == Role.FACULTY:
        faculty = user.faculty or db.query(Faculty).filter_by(user_id=user.id).first()
        if not faculty:
            raise HTTPException(403, "Faculty profile not found")
        query = query.filter(TimetableEntry.faculty_id == faculty.id)
    elif user.role == Role.HOD:
        department_id = scoped_department(user, db)
        query = query.filter(Division.department_id == department_id)
    if division_id:
        query = query.filter(TimetableEntry.division_id == division_id)
    if academic_year_id:
        query = query.filter(TimetableEntry.academic_year_id == academic_year_id)
    if day_of_week is not None:
        query = query.filter(TimetableEntry.day_of_week == day_of_week)
    rows = query.order_by(TimetableEntry.day_of_week, TimetableEntry.starts_at).all()
    return [
        {
            "id": entry.id, "faculty_id": entry.faculty_id, "subject_id": entry.subject_id,
            "division_id": entry.division_id, "academic_year_id": entry.academic_year_id,
            "day_of_week": entry.day_of_week, "starts_at": entry.starts_at, "ends_at": entry.ends_at,
            "room": entry.room, "lecture_type": entry.lecture_type, "batch": entry.batch,
            "effective_from": entry.effective_from, "notes": entry.notes,
            "faculty_name": faculty_user.full_name if faculty_user else None,
            "faculty_abbreviation": faculty.abbreviation if faculty else None,
            "subject_code": subject.code, "subject_name": subject.name,
            "division_name": division.name, "academic_year": year.label,
            "semester_id": division.semester_id, "semester_number": semester.number,
        }
        for entry, subject, division, year, semester, faculty, faculty_user in rows
    ]


@router.get("/faculty/dashboard")
def get_faculty_dashboard(db: Db, user: CurrentUser):
    if user.role not in (Role.FACULTY, Role.HOD):
        raise HTTPException(403, "Faculty or HOD role required")

    timetable_items = faculty_timetable(db, user)
    today_weekday = datetime.now(CLASSROOM_TZ).weekday()
    today_lectures = sum(1 for item in timetable_items if item["day_of_week"] == today_weekday)
    division_ids = sorted({uuid.UUID(str(item["division_id"])) for item in timetable_items})
    div_student_counts = (
        dict(
            db.query(Student.division_id, func.count(Student.id))
            .filter(Student.division_id.in_(division_ids), Student.is_active.is_(True))
            .group_by(Student.division_id)
            .all()
        )
        if division_ids
        else {}
    )
    total_assigned_students = sum(div_student_counts.values())

    session_filter = []
    if user.role == Role.FACULTY:
        profile = faculty_profile(db, user)
        session_filter.append(LectureSession.faculty_id == profile.id)
    else:
        teaching = user.faculty or db.query(Faculty).filter_by(user_id=user.id).first()
        if teaching:
            session_filter.append(LectureSession.faculty_id == teaching.id)
        else:
            dept_id = scoped_department(user, db)
            dept_divs = select(Division.id).where(Division.department_id == dept_id)
            session_filter.append(LectureSession.division_id.in_(dept_divs))

    completed_rows = (
        db.query(LectureSession, Subject.name, Division.name, LectureReport)
        .join(Subject, Subject.id == LectureSession.subject_id)
        .join(Division, Division.id == LectureSession.division_id)
        .outerjoin(LectureReport, LectureReport.lecture_session_id == LectureSession.id)
        .filter(*session_filter, LectureSession.status.in_([LectureStatus.COMPLETED, LectureStatus.REPORT_GENERATED]))
        .order_by(LectureSession.scheduled_at.desc())
        .all()
    )

    reports = [rep for _, _, _, rep in completed_rows if rep is not None]
    avg_att = round(sum(r.attendance_percentage for r in reports) / len(reports), 1) if reports else None
    eng_scores = [r.average_engagement for r in reports if r.average_engagement is not None]
    avg_eng = round(sum(eng_scores) / len(eng_scores), 4) if eng_scores else None

    trend = []
    for s, subj_name, div_name, rep in reversed(completed_rows[:8]):
        if not rep:
            continue
        trend.append({
            "date": s.scheduled_at.strftime("%d %b"),
            "subject": subj_name,
            "division": div_name,
            "attendance_percentage": round(rep.attendance_percentage, 1),
            "engagement_score": round(rep.average_engagement * 100, 1) if rep.average_engagement is not None else None,
        })

    div_counts: dict[str, dict] = {}
    for item in timetable_items:
        did = str(item["division_id"])
        if did not in div_counts:
            div_counts[did] = {
                "division_id": did,
                "division_name": item["division_name"],
                "weekly_lectures": 0,
                "students": int(div_student_counts.get(uuid.UUID(did), 0)),
            }
        div_counts[did]["weekly_lectures"] += 1

    recent_rows = (
        db.query(LectureSession, Subject.name, Division.name, LectureReport)
        .join(Subject, Subject.id == LectureSession.subject_id)
        .join(Division, Division.id == LectureSession.division_id)
        .outerjoin(LectureReport, LectureReport.lecture_session_id == LectureSession.id)
        .filter(*session_filter)
        .order_by(LectureSession.scheduled_at.desc())
        .limit(5)
        .all()
    )
    recent_sessions = [
        {
            "id": str(s.id),
            "subject": subj_name,
            "division": div_name,
            "topic": s.topic,
            "status": s.status.value,
            "scheduled_at": s.scheduled_at,
            "attendance_percentage": rep.attendance_percentage if rep else None,
            "average_engagement": rep.average_engagement if rep else None,
        }
        for s, subj_name, div_name, rep in recent_rows
    ]

    return {
        "today_lectures": today_lectures,
        "weekly_lectures": len(timetable_items),
        "total_lectures_conducted": len(completed_rows),
        "assigned_divisions": len(division_ids),
        "total_assigned_students": total_assigned_students,
        "average_attendance": avg_att,
        "average_engagement": avg_eng,
        "attendance_trend": trend,
        "division_distribution": list(div_counts.values()),
        "recent_sessions": recent_sessions,
    }


@router.get("/faculty/timetable")
def get_faculty_timetable(db: Db, user: CurrentUser):
    return faculty_timetable(db, user)


@router.get("/faculty/timetable/{entry_id}/session")
def get_timetable_session(entry_id: uuid.UUID, scheduled_date: date, db: Db, user: CurrentUser):
    entry = db.get(TimetableEntry, entry_id)
    if not entry or not can_access_timetable_entry(db, user, entry):
        raise HTTPException(404, "Assigned timetable entry not found")
    scheduled_at = datetime.combine(scheduled_date, entry.starts_at, tzinfo=CLASSROOM_TZ)
    session = db.query(LectureSession).filter_by(timetable_entry_id=entry.id, scheduled_at=scheduled_at).first()
    if not session:
        raise HTTPException(404, "No lecture session exists for this timetable date")
    return {"session": session_payload(db, session), "attendance": attendance_report(db, session)}


@router.post("/faculty/lectures", status_code=201)
def begin_faculty_lecture(body: LectureStartInput, db: Db, user: CurrentUser):
    session = start_lecture(db, user, body.timetable_entry_id, body.scheduled_date, body.topic)
    audit(db, user, "lecture.started", "lecture_session", session.id)
    db.commit()
    db.refresh(session)
    return session_payload(db, session)


@router.get("/faculty/lectures/{session_id}")
def get_faculty_lecture(session_id: uuid.UUID, db: Db, user: CurrentUser):
    session = owned_session(db, user, session_id)
    return {"session": session_payload(db, session), "attendance": attendance_report(db, session)}


@router.put("/faculty/lectures/{session_id}/attendance/{student_id}")
def correct_lecture_attendance(session_id: uuid.UUID, student_id: uuid.UUID, body: AttendanceCorrection, db: Db, user: CurrentUser):
    session = owned_session(db, user, session_id)
    set_attendance(db, user, session, student_id, body.status)
    audit(db, user, "attendance.manually_corrected", "attendance_record", student_id)
    if db.query(LectureReport).filter_by(lecture_session_id=session.id).first():
        create_final_report(db, session)
    db.commit()
    return attendance_report(db, session)


@router.post("/faculty/lectures/{session_id}/finalize-attendance")
def finalize_lecture_attendance(session_id: uuid.UUID, db: Db, user: CurrentUser):
    session = owned_session(db, user, session_id)
    total, present, absent = finalize_attendance(db, session)
    audit(db, user, "attendance.finalized", "lecture_session", session.id)
    db.commit()
    return {**attendance_report(db, session), "total_enrolled": total, "total_present": present, "total_absent": absent}


@router.post("/faculty/lectures/{session_id}/start-engagement")
def start_lecture_engagement(session_id: uuid.UUID, db: Db, user: CurrentUser):
    session = owned_session(db, user, session_id)
    if session.status != LectureStatus.ATTENDANCE_FINALIZED:
        raise HTTPException(409, "Finalize attendance before engagement monitoring")
    session.status = LectureStatus.ENGAGEMENT_MONITORING
    audit(db, user, "engagement.monitoring_started", "lecture_session", session.id)
    db.commit()
    return session_payload(db, session)


@router.post("/faculty/lectures/{session_id}/vision-observations")
def ingest_vision_observations(session_id: uuid.UUID, body: VisionObservationBatch, db: Db, user: CurrentUser):
    session = owned_session(db, user, session_id)
    count = save_vision_observations(db, session, [item.model_dump() for item in body.observations])
    audit(db, user, "engagement.observations_ingested", "lecture_session", session.id)
    db.commit()
    return {"lecture_session_id": session.id, "accepted": count}


@router.post("/faculty/lectures/{session_id}/end")
def end_faculty_lecture(session_id: uuid.UUID, db: Db, user: CurrentUser):
    session = owned_session(db, user, session_id)
    if session.status in (LectureStatus.ATTENDANCE_COLLECTION, LectureStatus.ATTENDANCE_FINALIZED):
        previous_status = session.status
        session.status = LectureStatus.INTERRUPTED
        session.ended_at = datetime.now(timezone.utc)
        action = "lecture.interrupted_during_attendance" if previous_status == LectureStatus.ATTENDANCE_COLLECTION else "lecture.interrupted_before_engagement"
        audit(db, user, action, "lecture_session", session.id)
        db.commit()
        message = "Lecture ended before attendance could be finalized; no absences were inferred." if previous_status == LectureStatus.ATTENDANCE_COLLECTION else "Lecture ended before engagement monitoring started; no engagement values were created."
        return {"session": session_payload(db, session), "report": None, "message": message}
    if session.status != LectureStatus.ENGAGEMENT_MONITORING:
        raise HTTPException(409, "Lecture cannot be ended from its current state")
    finalize_engagement(db, session)
    session.status = LectureStatus.COMPLETED
    session.ended_at = datetime.now(timezone.utc)
    create_final_report(db, session)
    session.status = LectureStatus.REPORT_GENERATED
    audit(db, user, "lecture.report_generated", "lecture_session", session.id)
    db.commit()
    db.refresh(session)
    return {"session": session_payload(db, session), "report": report_payload(db, session)}


@router.get("/faculty/lectures/{session_id}/attendance-report")
def get_attendance_report(session_id: uuid.UUID, db: Db, user: CurrentUser):
    session = owned_session(db, user, session_id)
    if session.status == LectureStatus.ATTENDANCE_COLLECTION:
        raise HTTPException(409, "Attendance report is generated after the collection phase ends")
    return attendance_report(db, session)


@router.get("/faculty/lectures/{session_id}/report")
def get_lecture_report(session_id: uuid.UUID, db: Db, user: CurrentUser):
    session = owned_session(db, user, session_id)
    return report_payload(db, session)


@router.get("/faculty/lectures/{session_id}/students/{student_id}/engagement")
def get_student_lecture_engagement(session_id: uuid.UUID, student_id: uuid.UUID, db: Db, user: CurrentUser):
    session = owned_session(db, user, session_id)
    return student_engagement_payload(db, session, student_id)


@router.get("/faculty/history")
def faculty_lecture_history(db: Db, user: CurrentUser, subject_id: uuid.UUID | None = None,
                            division_id: uuid.UUID | None = None, academic_year_id: uuid.UUID | None = None,
                            date_from: date | None = None, date_to: date | None = None):
    query = (
        db.query(LectureSession, Subject, Division, LectureReport)
        .join(Division, Division.id == LectureSession.division_id)
        .join(Subject, Subject.id == LectureSession.subject_id)
        .outerjoin(LectureReport, LectureReport.lecture_session_id == LectureSession.id)
        .filter(LectureSession.status.in_([LectureStatus.REPORT_GENERATED, LectureStatus.COMPLETED, LectureStatus.INTERRUPTED]))
    )
    if user.role == Role.FACULTY:
        faculty = faculty_profile(db, user)
        query = query.filter(LectureSession.faculty_id == faculty.id)
    elif user.role == Role.HOD:
        query = query.filter(Division.department_id == scoped_department(user, db))
    else:
        raise HTTPException(403, "Faculty or HOD role required")
    if subject_id:
        query = query.filter(LectureSession.subject_id == subject_id)
    if division_id:
        query = query.filter(LectureSession.division_id == division_id)
    if academic_year_id:
        query = query.filter(Division.academic_year_id == academic_year_id)
    if date_from:
        query = query.filter(LectureSession.scheduled_at >= datetime.combine(date_from, time.min, tzinfo=CLASSROOM_TZ))
    if date_to:
        query = query.filter(LectureSession.scheduled_at < datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=CLASSROOM_TZ))

    rows = query.order_by(LectureSession.scheduled_at.desc()).all()
    if not rows:
        return []

    session_ids = [s.id for s, _, _, _ in rows]
    division_ids = {s.division_id for s, _, _, _ in rows}

    student_totals = dict(
        db.query(Student.division_id, func.count(Student.id))
        .filter(Student.division_id.in_(division_ids), Student.is_active.is_(True))
        .group_by(Student.division_id)
        .all()
    )
    present_expr = func.coalesce(func.sum(case((AttendanceRecord.status.in_([AttendanceStatus.PRESENT, AttendanceStatus.MANUAL_PRESENT]), 1), else_=0)), 0)
    absent_expr = func.coalesce(func.sum(case((AttendanceRecord.status.in_([AttendanceStatus.ABSENT, AttendanceStatus.MANUAL_ABSENT]), 1), else_=0)), 0)
    att_counts = {
        sess_id: (int(pres), int(abs_cnt))
        for sess_id, pres, abs_cnt in (
            db.query(AttendanceRecord.lecture_session_id, present_expr, absent_expr)
            .filter(AttendanceRecord.lecture_session_id.in_(session_ids))
            .group_by(AttendanceRecord.lecture_session_id)
            .all()
        )
    }

    result = []
    for session, subject, division, report in rows:
        total = int(student_totals.get(session.division_id, 0))
        present, absent = att_counts.get(session.id, (0, 0))
        duration = (session.ended_at - session.started_at).total_seconds() / 60 if session.ended_at and session.started_at else None
        result.append({"id": session.id, "lecture_date": session.scheduled_at,
                       "subject_id": session.subject_id, "subject": subject.name,
                       "division_id": session.division_id, "division": division.name,
                       "academic_year_id": division.academic_year_id,
                       "topic": session.topic, "duration_minutes": round(duration, 1) if duration is not None else None,
                       "total_students": total, "present_students": present, "absent_students": absent,
                       "attendance_percentage": report.attendance_percentage if report else None,
                       "average_engagement": report.average_engagement if report else None,
                       "status": session.status.value})
    return result


@router.get("/faculty/reports")
def faculty_reports(db: Db, user: CurrentUser, subject_id: uuid.UUID | None = None,
                   division_id: uuid.UUID | None = None):
    query = db.query(LectureSession).join(LectureReport, LectureReport.lecture_session_id == LectureSession.id).join(Division, Division.id == LectureSession.division_id).filter(LectureSession.status == LectureStatus.REPORT_GENERATED)
    if user.role == Role.FACULTY:
        faculty = faculty_profile(db, user)
        query = query.filter(LectureSession.faculty_id == faculty.id)
    elif user.role == Role.HOD:
        query = query.filter(Division.department_id == scoped_department(user, db))
    else:
        raise HTTPException(403, "Faculty or HOD role required")
    if subject_id:
        query = query.filter(LectureSession.subject_id == subject_id)
    if division_id:
        query = query.filter(LectureSession.division_id == division_id)
    sessions = query.order_by(LectureSession.scheduled_at.desc()).all()
    return batch_report_payloads(db, sessions)
