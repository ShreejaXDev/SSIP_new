import uuid
from datetime import date, time

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models import Role


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class LoginInput(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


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


class UserOutput(ORMModel):
    id: uuid.UUID
    email: EmailStr
    full_name: str
    role: Role
    is_active: bool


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
    faculty_id: uuid.UUID
    subject_id: uuid.UUID
    division_id: uuid.UUID
    academic_year_id: uuid.UUID
    day_of_week: int = Field(ge=0, le=6)
    starts_at: time
    ends_at: time
    room: str | None = Field(default=None, max_length=80)


class FacultyAssignmentCreate(BaseModel):
    faculty_id: uuid.UUID
    subject_id: uuid.UUID
    division_id: uuid.UUID
    academic_year_id: uuid.UUID


class TimetableOutput(ORMModel):
    id: uuid.UUID
    faculty_id: uuid.UUID
    subject_id: uuid.UUID
    division_id: uuid.UUID
    academic_year_id: uuid.UUID
    day_of_week: int
    starts_at: time
    ends_at: time
    room: str | None
