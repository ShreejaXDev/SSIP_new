import uuid
from datetime import date, datetime, time

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models import Role


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class LoginInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)
    role: Role


class PasswordChangeInput(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=12, max_length=128)


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=160)
    email: EmailStr | None = None
    profile_photo_url: str | None = Field(default=None, max_length=500)


class TokenOutput(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    full_name: str = Field(min_length=1, max_length=160)
    role: Role
    department_id: uuid.UUID | None = None
    employee_id: str | None = Field(default=None, max_length=40)


class UserUpdate(BaseModel):
    email: EmailStr | None = None
    full_name: str | None = Field(default=None, min_length=1, max_length=160)
    password: str | None = Field(default=None, min_length=12, max_length=128)
    is_active: bool | None = None
    department_id: uuid.UUID | None = None
    employee_id: str | None = Field(default=None, max_length=40)


class FacultyRegister(BaseModel):
    full_name: str = Field(min_length=1, max_length=160)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    employee_id: str = Field(min_length=1, max_length=40)
    department_id: uuid.UUID
    abbreviation: str | None = Field(default=None, max_length=20)
    designation: str | None = Field(default=None, max_length=120)
    is_active: bool = True
    contact_number: str | None = Field(default=None, max_length=40)
    gender: str | None = Field(default=None, max_length=40)
    date_of_birth: date | None = None
    address: str | None = Field(default=None, max_length=2000)
    profile_photo_url: str | None = Field(default=None, max_length=500)
    qualification: str | None = Field(default=None, max_length=120)
    degree: str | None = Field(default=None, max_length=120)
    specialization: str | None = Field(default=None, max_length=120)
    institution: str | None = Field(default=None, max_length=160)
    experience_years: int | None = Field(default=None, ge=0, le=80)


class HODRegister(BaseModel):
    full_name: str = Field(min_length=1, max_length=160)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    employee_id: str = Field(min_length=1, max_length=40)
    department_id: uuid.UUID
    abbreviation: str | None = Field(default=None, max_length=20)
    also_teaches: bool = False
    is_active: bool = True
    contact_number: str | None = Field(default=None, max_length=40)
    gender: str | None = Field(default=None, max_length=40)
    date_of_birth: date | None = None
    address: str | None = Field(default=None, max_length=2000)
    profile_photo_url: str | None = Field(default=None, max_length=500)
    qualification: str | None = Field(default=None, max_length=120)
    specialization: str | None = Field(default=None, max_length=120)
    experience_years: int | None = Field(default=None, ge=0, le=80)
    designation: str | None = Field(default=None, max_length=120)


class FacultyUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=160)
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=12, max_length=128)
    is_active: bool | None = None
    employee_id: str | None = Field(default=None, max_length=40)
    department_id: uuid.UUID | None = None
    abbreviation: str | None = Field(default=None, max_length=20)
    designation: str | None = Field(default=None, max_length=120)
    qualification: str | None = Field(default=None, max_length=120)
    degree: str | None = Field(default=None, max_length=120)
    specialization: str | None = Field(default=None, max_length=120)
    institution: str | None = Field(default=None, max_length=160)
    experience_years: int | None = Field(default=None, ge=0, le=80)
    profile_photo_url: str | None = Field(default=None, max_length=500)
    contact_number: str | None = Field(default=None, max_length=40)
    gender: str | None = Field(default=None, max_length=40)
    date_of_birth: date | None = None
    address: str | None = Field(default=None, max_length=2000)


class HODUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=160)
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=12, max_length=128)
    is_active: bool | None = None
    employee_id: str | None = Field(default=None, max_length=40)
    department_id: uuid.UUID | None = None
    abbreviation: str | None = Field(default=None, max_length=20)
    also_teaches: bool | None = None
    qualification: str | None = Field(default=None, max_length=120)
    specialization: str | None = Field(default=None, max_length=120)
    experience_years: int | None = Field(default=None, ge=0, le=80)
    designation: str | None = Field(default=None, max_length=120)
    profile_photo_url: str | None = Field(default=None, max_length=500)
    contact_number: str | None = Field(default=None, max_length=40)
    gender: str | None = Field(default=None, max_length=40)
    date_of_birth: date | None = None
    address: str | None = Field(default=None, max_length=2000)


class StudentCreate(BaseModel):
    full_name: str = Field(min_length=1, max_length=160)
    enrollment_number: str = Field(min_length=1, max_length=60)
    roll_number: str = Field(min_length=1, max_length=30)
    division_id: uuid.UUID
    batch_id: uuid.UUID | None = None
    email: EmailStr | None = None
    contact_number: str | None = Field(default=None, max_length=40)
    date_of_birth: date | None = None
    profile_photo_url: str | None = Field(default=None, max_length=500)
    consent_given: bool | None = None


class StudentUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=160)
    enrollment_number: str | None = Field(default=None, min_length=1, max_length=60)
    roll_number: str | None = Field(default=None, min_length=1, max_length=30)
    division_id: uuid.UUID | None = None
    batch_id: uuid.UUID | None = None
    email: EmailStr | None = None
    contact_number: str | None = Field(default=None, max_length=40)
    date_of_birth: date | None = None
    profile_photo_url: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None


class StudentOutput(ORMModel):
    id: uuid.UUID
    full_name: str
    enrollment_number: str
    roll_number: str
    division_id: uuid.UUID
    division_name: str | None = None
    batch_id: uuid.UUID | None = None
    batch_name: str | None = None
    department_id: uuid.UUID | None = None
    department_code: str | None = None
    department_name: str | None = None
    academic_year_id: uuid.UUID | None = None
    academic_year_label: str | None = None
    semester_id: uuid.UUID | None = None
    semester_number: int | None = None
    semester_name: str | None = None
    email: EmailStr | None
    contact_number: str | None
    date_of_birth: date | None
    profile_photo_url: str | None
    is_active: bool
    face_enrollment_status: str = "not_enrolled"
    consent_given: bool | None = None
    consent_recorded_at: datetime | None = None
    face_enrolled_at: datetime | None = None
    face_sample_count: int | None = None
    face_quality_score: float | None = None
    face_model_version: str | None = None


class HODStudentOutput(ORMModel):
    id: uuid.UUID
    full_name: str
    enrollment_number: str
    roll_number: str
    division_id: uuid.UUID
    division_name: str | None = None
    batch_id: uuid.UUID | None = None
    batch_name: str | None = None
    department_id: uuid.UUID | None = None
    department_code: str | None = None
    department_name: str | None = None
    academic_year_id: uuid.UUID | None = None
    academic_year_label: str | None = None
    semester_id: uuid.UUID | None = None
    semester_number: int | None = None
    semester_name: str | None = None
    email: EmailStr | None
    contact_number: str | None
    date_of_birth: date | None
    profile_photo_url: str | None
    is_active: bool


class FaceConsentInput(BaseModel):
    consent_given: bool


class FaceValidateInput(BaseModel):
    image: str = Field(min_length=1)


class FaceValidateOutput(BaseModel):
    face_detected: bool
    face_count: int
    quality_ok: bool
    status_code: str
    message: str
    quality_score: float
    brightness: float | None = None
    sharpness: float | None = None
    face_size_px: int | None = None
    detection_confidence: float | None = None
    bbox: list[int] | None = None


class FaceEnrollInput(BaseModel):
    consent_given: bool
    frames: list[str] = Field(min_length=1, max_length=5)


class FaceStatusOutput(BaseModel):
    student_id: uuid.UUID
    enrollment_number: str
    face_enrollment_status: str
    consent_given: bool | None = None
    consent_recorded_at: datetime | None = None
    enrolled_at: datetime | None = None
    updated_at: datetime | None = None
    sample_count: int | None = None
    quality_score: float | None = None
    model_version: str | None = None
    has_active_embedding: bool = False


class DivisionIdentifyInput(BaseModel):
    division_id: uuid.UUID
    batch_id: uuid.UUID | None = None
    image: str = Field(min_length=1)


class ClassroomRecognizeInput(BaseModel):
    frames: list[str] = Field(min_length=1, max_length=10)
    min_confirmations: int = Field(default=2, ge=1, le=5)


class UserOutput(ORMModel):
    id: uuid.UUID
    email: EmailStr
    full_name: str
    role: Role
    is_active: bool
    profile_photo_url: str | None = None


class DepartmentCreate(BaseModel):
    code: str = Field(min_length=2, max_length=20)
    name: str = Field(min_length=2, max_length=120)


class DepartmentOutput(ORMModel):
    id: uuid.UUID
    code: str
    name: str


class AcademicYearOutput(ORMModel):
    id: uuid.UUID
    label: str
    starts_on: date
    ends_on: date
    is_current: bool


class SemesterOutput(ORMModel):
    id: uuid.UUID
    number: int
    name: str


class SubjectOutput(ORMModel):
    id: uuid.UUID
    department_id: uuid.UUID
    code: str
    name: str


class AcademicYearCreate(BaseModel):
    label: str = Field(min_length=4, max_length=20)
    starts_on: date
    ends_on: date
    is_current: bool = False


class SemesterCreate(BaseModel):
    number: int = Field(ge=1, le=12)
    name: str = Field(min_length=1, max_length=40)


class DivisionCreate(BaseModel):
    department_id: uuid.UUID
    academic_year_id: uuid.UUID
    semester_id: uuid.UUID
    name: str = Field(min_length=1, max_length=40)


class DivisionOutput(ORMModel):
    id: uuid.UUID
    department_id: uuid.UUID
    academic_year_id: uuid.UUID
    semester_id: uuid.UUID
    name: str


class SubjectCreate(BaseModel):
    department_id: uuid.UUID
    code: str = Field(min_length=1, max_length=30)
    name: str = Field(min_length=1, max_length=160)


class TimetableCreate(BaseModel):
    faculty_id: uuid.UUID | None = None
    subject_id: uuid.UUID
    division_id: uuid.UUID
    academic_year_id: uuid.UUID
    day_of_week: int = Field(ge=0, le=6)
    starts_at: time
    ends_at: time
    room: str | None = Field(default=None, max_length=80)
    lecture_type: str = Field(default="theory", pattern="^(theory|practical|laboratory|other)$")
    batch: str | None = Field(default=None, max_length=40)
    effective_from: date | None = None
    notes: str | None = Field(default=None, max_length=2000)
    semester_id: uuid.UUID | None = None


class FacultyAssignmentCreate(BaseModel):
    faculty_id: uuid.UUID
    subject_id: uuid.UUID
    division_id: uuid.UUID
    academic_year_id: uuid.UUID


class FacultyAssignmentOutput(ORMModel):
    id: uuid.UUID
    faculty_id: uuid.UUID
    subject_id: uuid.UUID
    division_id: uuid.UUID
    academic_year_id: uuid.UUID


class TimetableOutput(ORMModel):
    id: uuid.UUID
    faculty_id: uuid.UUID | None
    subject_id: uuid.UUID
    division_id: uuid.UUID
    academic_year_id: uuid.UUID
    day_of_week: int
    starts_at: time
    ends_at: time
    room: str | None
    lecture_type: str = "theory"
    batch: str | None = None
    effective_from: date | None = None
    notes: str | None = None
    faculty_name: str | None = None
    faculty_abbreviation: str | None = None
    subject_code: str | None = None
    subject_name: str | None = None
    division_name: str | None = None
    academic_year: str | None = None
    semester_id: uuid.UUID | None = None
    semester_number: int | None = None


class LectureStartInput(BaseModel):
    timetable_entry_id: uuid.UUID
    scheduled_date: date | None = None
    topic: str | None = Field(default=None, max_length=240)
    mode: str | None = Field(default=None, pattern="^(testing|scheduled)$")


class LiveFrameAnalyzeInput(BaseModel):
    image: str = Field(min_length=1)


class VisionObservationInput(BaseModel):
    observed_at: datetime
    student_id: uuid.UUID | None = None
    score: float | None = Field(default=None, ge=0, le=1)
    category: str = Field(pattern="^(low|moderate|high|insufficient_evidence)$")
    confidence: float | None = Field(default=None, ge=0, le=1)
    quality: float | None = Field(default=None, ge=0, le=1)
    indicators: dict[str, object] = Field(default_factory=dict)
    tracker_id: str | None = Field(default=None, max_length=80)


class VisionObservationBatch(BaseModel):
    observations: list[VisionObservationInput] = Field(min_length=1, max_length=500)


class AttendanceCorrection(BaseModel):
    status: str = Field(pattern="^(present|absent)$")


class LectureSessionOutput(BaseModel):
    id: uuid.UUID
    timetable_entry_id: uuid.UUID | None
    subject_id: uuid.UUID
    subject_name: str
    division_id: uuid.UUID
    division_name: str
    scheduled_at: datetime
    started_at: datetime | None
    ended_at: datetime | None
    status: str
    topic: str | None
