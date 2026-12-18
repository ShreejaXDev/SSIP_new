import uuid
from datetime import time

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.dependencies import CurrentUser, Db, require_roles, scoped_department
from app.models import (AcademicYear, AuditLog, Department, Division, Faculty,
                        FacultySubjectAssignment, HOD, Role, Semester, Student,
                        StudentFaceConsent, StudentFaceEmbedding, Subject, TimetableEntry, User)
from app.schemas import (AcademicYearCreate, AcademicYearOutput, DepartmentCreate, DepartmentOutput,
                        DivisionCreate, DivisionOutput, FacultyAssignmentCreate, FacultyAssignmentOutput, LoginInput,
                        FaceConsentInput, FacultyRegister, FacultyUpdate, HODRegister, HODUpdate, SemesterCreate,
                        SemesterOutput, StudentCreate, StudentOutput, StudentUpdate,
                        SubjectCreate, SubjectOutput,
                        PasswordChangeInput, ProfileUpdate, TimetableCreate, TimetableOutput, TokenOutput, UserCreate, UserOutput,
                        UserUpdate)
from app.security import create_access_token, hash_password, verify_password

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
            "qualification": profile.qualification, "degree": profile.degree,
            "specialization": profile.specialization, "institution": profile.institution,
            "experience_years": profile.experience_years, "profile_photo_url": profile.profile_photo_url,
            "contact_number": profile.contact_number, "gender": profile.gender,
            "date_of_birth": profile.date_of_birth, "address": profile.address}


def hod_payload(profile: HOD):
    return {"id": profile.id, "user_id": profile.user_id, "full_name": profile.user.full_name,
            "email": profile.user.email, "is_active": profile.user.is_active,
            "department_id": profile.department_id, "employee_id": profile.employee_id,
            "qualification": profile.qualification, "specialization": profile.specialization,
            "experience_years": profile.experience_years, "designation": profile.designation,
            "profile_photo_url": profile.profile_photo_url, "contact_number": profile.contact_number,
            "gender": profile.gender, "date_of_birth": profile.date_of_birth, "address": profile.address}


def student_payload(student: Student, db: Session):
    if student.face_embedding and student.face_embedding.active:
        enrollment_status = "enrolled"
    else:
        latest = db.query(StudentFaceConsent).filter_by(student_id=student.id).order_by(StudentFaceConsent.recorded_at.desc()).first()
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
    return {
        "total_faculty": db.query(func.count(Faculty.id)).join(User).filter(User.is_active.is_(True)).scalar(),
        "total_hods": db.query(func.count(HOD.id)).join(User).filter(User.is_active.is_(True)).scalar(),
        "total_students": db.query(func.count(Student.id)).filter(Student.is_active.is_(True)).scalar(),
        "total_departments": db.query(func.count(Department.id)).filter(Department.is_active.is_(True)).scalar(),
        "total_divisions": db.query(func.count(Division.id)).scalar(),
        "registered_classes": db.query(func.count(TimetableEntry.id)).filter(TimetableEntry.active.is_(True)).scalar(),
    }


@router.post("/admin/faculty", status_code=201)
def register_faculty(body: FacultyRegister, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    if not db.get(Department, body.department_id):
        raise HTTPException(404, "Department not found")
    ensure_staff_credentials_available(db, body.email, body.employee_id)
    user = User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name, role=Role.FACULTY)
    db.add(user)
    db.flush()
    values = body.model_dump(exclude={"email", "password", "full_name"})
    profile = Faculty(user_id=user.id, **values)
    db.add(profile)
    audit(db, admin, "faculty.registered", "faculty", profile.id)
    db.commit()
    db.refresh(profile)
    return faculty_payload(profile)


@router.get("/admin/faculty")
def list_faculty(db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    return [faculty_payload(row) for row in db.query(Faculty).join(User).order_by(User.full_name).all()]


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
    user = User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name, role=Role.HOD)
    db.add(user)
    db.flush()
    values = body.model_dump(exclude={"email", "password", "full_name"})
    profile = HOD(user_id=user.id, **values)
    db.add(profile)
    audit(db, admin, "hod.registered", "hod", profile.id)
    db.commit()
    db.refresh(profile)
    return hod_payload(profile)


@router.get("/admin/hods")
def list_hods(db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    return [hod_payload(row) for row in db.query(HOD).join(User).order_by(User.full_name).all()]


@router.get("/admin/hods/{hod_id}")
def get_hod(hod_id: uuid.UUID, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    profile = db.get(HOD, hod_id)
    if not profile:
        raise HTTPException(404, "HOD not found")
    return hod_payload(profile)


@router.patch("/admin/hods/{hod_id}")
def update_hod(hod_id: uuid.UUID, body: HODUpdate, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    profile = db.get(HOD, hod_id)
    if not profile:
        raise HTTPException(404, "HOD not found")
    return update_staff_profile(profile, body.model_dump(exclude_unset=True), db, admin)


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


@router.get("/students", response_model=list[StudentOutput])
def list_students(db: Db, admin: User = Depends(require_roles(Role.ADMIN)), division_id: uuid.UUID | None = None, academic_year_id: uuid.UUID | None = None, semester_id: uuid.UUID | None = None):
    query = db.query(Student).join(Division)
    if division_id:
        query = query.filter(Student.division_id == division_id)
    if academic_year_id:
        query = query.filter(Division.academic_year_id == academic_year_id)
    if semester_id:
        query = query.filter(Division.semester_id == semester_id)
    return [student_payload(row, db) for row in query.order_by(Student.full_name).all()]


@router.get("/students/{student_id}", response_model=StudentOutput)
def get_student(student_id: uuid.UUID, db: Db, admin: User = Depends(require_roles(Role.ADMIN))):
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(404, "Student not found")
    return student_payload(student, db)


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


@router.post("/timetable", response_model=TimetableOutput, status_code=201)
def create_timetable_entry(body: TimetableCreate, db: Db, actor: User = Depends(require_roles(Role.ADMIN, Role.HOD))):
    division = db.get(Division, body.division_id)
    faculty = db.get(Faculty, body.faculty_id)
    subject = db.get(Subject, body.subject_id)
    if not division or not faculty or not subject:
        raise HTTPException(404, "Faculty, subject or division not found")
    department_id = scoped_department(actor, db) if actor.role == Role.HOD else None
    if department_id and (division.department_id != department_id or faculty.department_id != department_id or subject.department_id != department_id):
        raise HTTPException(403, "HOD may only manage timetable entries in their department")
    validate_timetable_slot(body, db)
    item = TimetableEntry(**body.model_dump())
    db.add(item)
    db.flush()
    audit(db, actor, "timetable_entry.created", "timetable_entry", item.id)
    db.commit()
    db.refresh(item)
    return item


def validate_timetable_slot(body: TimetableCreate, db: Session, exclude_id: uuid.UUID | None = None):
    if body.ends_at <= body.starts_at:
        raise HTTPException(422, "Lecture end time must follow start time")
    assigned = db.query(FacultySubjectAssignment).filter_by(faculty_id=body.faculty_id, subject_id=body.subject_id, division_id=body.division_id, academic_year_id=body.academic_year_id).first()
    if not assigned:
        raise HTTPException(422, "Faculty is not assigned to this subject and division")
    query = db.query(TimetableEntry).filter(TimetableEntry.active.is_(True), TimetableEntry.day_of_week == body.day_of_week, TimetableEntry.academic_year_id == body.academic_year_id, or_(TimetableEntry.division_id == body.division_id, TimetableEntry.faculty_id == body.faculty_id), TimetableEntry.starts_at < body.ends_at, TimetableEntry.ends_at > body.starts_at)
    if exclude_id:
        query = query.filter(TimetableEntry.id != exclude_id)
    if query.first():
        raise HTTPException(409, "Faculty or division has an overlapping lecture")


@router.put("/timetable/{entry_id}", response_model=TimetableOutput)
def update_timetable_entry(entry_id: uuid.UUID, body: TimetableCreate, db: Db, actor: User = Depends(require_roles(Role.ADMIN, Role.HOD))):
    item = db.get(TimetableEntry, entry_id)
    if not item or not item.active:
        raise HTTPException(404, "Timetable entry not found")
    division = db.get(Division, body.division_id)
    faculty = db.get(Faculty, body.faculty_id)
    subject = db.get(Subject, body.subject_id)
    if not division or not faculty or not subject:
        raise HTTPException(404, "Faculty, subject or division not found")
    department_id = scoped_department(actor, db) if actor.role == Role.HOD else None
    if department_id and (division.department_id != department_id or faculty.department_id != department_id or subject.department_id != department_id):
        raise HTTPException(403, "HOD may only manage timetable entries in their department")
    validate_timetable_slot(body, db, exclude_id=item.id)
    for key, value in body.model_dump().items():
        setattr(item, key, value)
    audit(db, actor, "timetable_entry.updated", "timetable_entry", item.id)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/timetable/{entry_id}", status_code=204)
def delete_timetable_entry(entry_id: uuid.UUID, db: Db, actor: User = Depends(require_roles(Role.ADMIN, Role.HOD))):
    item = db.get(TimetableEntry, entry_id)
    if not item or not item.active:
        raise HTTPException(404, "Timetable entry not found")
    if actor.role == Role.HOD:
        department_id = scoped_department(actor, db)
        division = db.get(Division, item.division_id)
        if not division or division.department_id != department_id:
            raise HTTPException(403, "HOD may only manage timetable entries in their department")
    item.active = False
    audit(db, actor, "timetable_entry.deactivated", "timetable_entry", item.id)
    db.commit()


@router.get("/timetable", response_model=list[TimetableOutput])
def list_timetable(db: Db, user: CurrentUser, division_id: uuid.UUID | None = None, academic_year_id: uuid.UUID | None = None, day_of_week: int | None = None):
    query = db.query(TimetableEntry).filter(TimetableEntry.active.is_(True))
    if user.role == Role.FACULTY:
        faculty = db.query(Faculty).filter_by(user_id=user.id).first()
        if not faculty:
            raise HTTPException(403, "Faculty profile not found")
        query = query.filter(TimetableEntry.faculty_id == faculty.id)
    elif user.role == Role.HOD:
        department_id = scoped_department(user, db)
        query = query.join(Division).filter(Division.department_id == department_id)
    if division_id:
        query = query.filter(TimetableEntry.division_id == division_id)
    if academic_year_id:
        query = query.filter(TimetableEntry.academic_year_id == academic_year_id)
    if day_of_week is not None:
        query = query.filter(TimetableEntry.day_of_week == day_of_week)
    return query.order_by(TimetableEntry.day_of_week, TimetableEntry.starts_at).all()
