import uuid
from datetime import time

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.dependencies import CurrentUser, Db, require_roles, scoped_department
from app.models import (AcademicYear, AuditLog, Department, Division, Faculty,
                        FacultySubjectAssignment, HOD, Role, Semester, Subject,
                        TimetableEntry, User)
from app.schemas import (AcademicYearCreate, AcademicYearOutput, DepartmentCreate, DepartmentOutput,
                        DivisionCreate, DivisionOutput, FacultyAssignmentCreate, LoginInput,
                        SemesterCreate, SemesterOutput, SubjectCreate, SubjectOutput,
                        TimetableCreate, TimetableOutput, TokenOutput, UserCreate, UserOutput,
                        UserUpdate)
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api")


def audit(db: Session, actor: User, action: str, resource_type: str, resource_id: uuid.UUID | None):
    db.add(AuditLog(actor_user_id=actor.id, action=action, resource_type=resource_type,
                    resource_id=str(resource_id) if resource_id else None))


@router.post("/auth/login", response_model=TokenOutput)
def login(body: LoginInput, db: Db):
    user = db.query(User).filter(User.email == body.email.lower()).first()
    if not user or not user.is_active or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password", headers={"WWW-Authenticate": "Bearer"})
    return TokenOutput(access_token=create_access_token(str(user.id)))


@router.get("/auth/me", response_model=UserOutput)
def me(user: CurrentUser):
    return user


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
