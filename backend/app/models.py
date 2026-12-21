import enum
import uuid
from datetime import date, datetime, time, timezone

from sqlalchemy import (Boolean, Date, DateTime, Enum, Float, ForeignKey, Index, Integer,
                        LargeBinary, String, Text, Time, UniqueConstraint, Uuid, text)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def new_id() -> uuid.UUID:
    return uuid.uuid4()


class Role(str, enum.Enum):
    ADMIN = "admin"
    FACULTY = "faculty"
    HOD = "hod"


class LectureType(str, enum.Enum):
    THEORY = "theory"
    PRACTICAL = "practical"
    LABORATORY = "laboratory"
    OTHER = "other"


class LectureStatus(str, enum.Enum):
    SCHEDULED = "scheduled"
    ATTENDANCE_COLLECTION = "attendance_collection"
    ATTENDANCE_FINALIZED = "attendance_finalized"
    ENGAGEMENT_MONITORING = "engagement_monitoring"
    COMPLETED = "completed"
    REPORT_GENERATED = "report_generated"
    INTERRUPTED = "interrupted"


class AttendanceStatus(str, enum.Enum):
    PRESENT = "present"
    ABSENT = "absent"
    MANUAL_PRESENT = "manual_present"
    MANUAL_ABSENT = "manual_absent"


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(Enum(Role, name="user_role"), index=True)
    full_name: Mapped[str] = mapped_column(String(160))
    profile_photo_url: Mapped[str | None] = mapped_column(String(500))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    faculty: Mapped["Faculty | None"] = relationship(back_populates="user", uselist=False)
    hod: Mapped["HOD | None"] = relationship(back_populates="user", uselist=False)


class Department(Base):
    __tablename__ = "departments"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    divisions: Mapped[list["Division"]] = relationship(back_populates="department")
    faculty: Mapped[list["Faculty"]] = relationship(back_populates="department")
    hods: Mapped[list["HOD"]] = relationship(back_populates="department")


class AcademicYear(Base):
    __tablename__ = "academic_years"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    label: Mapped[str] = mapped_column(String(20), unique=True)
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    __table_args__ = (Index("uq_single_current_academic_year", "is_current", unique=True,
                            postgresql_where=text("is_current = true"), sqlite_where=text("is_current = 1")),)


class Semester(Base):
    __tablename__ = "semesters"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    number: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(40))
    __table_args__ = (UniqueConstraint("number", name="uq_semester_number"),)


class Division(Base):
    __tablename__ = "divisions"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    department_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("departments.id", ondelete="RESTRICT"), index=True)
    academic_year_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("academic_years.id", ondelete="RESTRICT"), index=True)
    semester_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("semesters.id", ondelete="RESTRICT"), index=True)
    name: Mapped[str] = mapped_column(String(40))
    department: Mapped[Department] = relationship(back_populates="divisions")
    students: Mapped[list["Student"]] = relationship(back_populates="division")
    batches: Mapped[list["Batch"]] = relationship(back_populates="division")
    __table_args__ = (UniqueConstraint("department_id", "academic_year_id", "semester_id", "name", name="uq_division_structure"),)


class Batch(Base):
    __tablename__ = "batches"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    division_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("divisions.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(20))
    division: Mapped[Division] = relationship(back_populates="batches")
    __table_args__ = (UniqueConstraint("division_id", "name", name="uq_batch_in_division"),)


class Faculty(Base):
    __tablename__ = "faculty"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    department_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("departments.id", ondelete="RESTRICT"), index=True)
    employee_id: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    abbreviation: Mapped[str | None] = mapped_column(String(20), index=True)
    designation: Mapped[str | None] = mapped_column(String(120))
    qualification: Mapped[str | None] = mapped_column(String(120))
    specialization: Mapped[str | None] = mapped_column(String(120))
    experience_years: Mapped[int | None] = mapped_column(Integer)
    degree: Mapped[str | None] = mapped_column(String(120))
    institution: Mapped[str | None] = mapped_column(String(160))
    profile_photo_url: Mapped[str | None] = mapped_column(String(500))
    contact_number: Mapped[str | None] = mapped_column(String(40))
    gender: Mapped[str | None] = mapped_column(String(40))
    date_of_birth: Mapped[date | None] = mapped_column(Date)
    address: Mapped[str | None] = mapped_column(Text)
    user: Mapped[User] = relationship(back_populates="faculty")
    department: Mapped[Department] = relationship(back_populates="faculty")
    subjects: Mapped[list["FacultySubjectAssignment"]] = relationship(back_populates="faculty")


class HOD(Base):
    __tablename__ = "hods"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    department_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("departments.id", ondelete="RESTRICT"), index=True)
    employee_id: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    abbreviation: Mapped[str | None] = mapped_column(String(20), index=True)
    designation: Mapped[str | None] = mapped_column(String(120))
    qualification: Mapped[str | None] = mapped_column(String(120))
    specialization: Mapped[str | None] = mapped_column(String(120))
    experience_years: Mapped[int | None] = mapped_column(Integer)
    profile_photo_url: Mapped[str | None] = mapped_column(String(500))
    contact_number: Mapped[str | None] = mapped_column(String(40))
    gender: Mapped[str | None] = mapped_column(String(40))
    date_of_birth: Mapped[date | None] = mapped_column(Date)
    address: Mapped[str | None] = mapped_column(Text)
    user: Mapped[User] = relationship(back_populates="hod")
    department: Mapped[Department] = relationship(back_populates="hods")


class Student(Base):
    __tablename__ = "students"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    division_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("divisions.id", ondelete="RESTRICT"), index=True)
    batch_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("batches.id", ondelete="SET NULL"), nullable=True, index=True)
    full_name: Mapped[str] = mapped_column(String(160))
    enrollment_number: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    roll_number: Mapped[str] = mapped_column(String(30))
    email: Mapped[str | None] = mapped_column(String(320), unique=True)
    profile_photo_url: Mapped[str | None] = mapped_column(String(500))
    contact_number: Mapped[str | None] = mapped_column(String(40))
    date_of_birth: Mapped[date | None] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    face_enrollment_status: Mapped[str] = mapped_column(String(32), default="not_enrolled", nullable=False)
    division: Mapped[Division] = relationship(back_populates="students")
    batch: Mapped["Batch | None"] = relationship()
    face_embedding: Mapped["StudentFaceEmbedding | None"] = relationship(back_populates="student", uselist=False, cascade="all, delete-orphan")
    __table_args__ = (
        UniqueConstraint("division_id", "roll_number", name="uq_student_roll_in_division"),
        Index("ix_student_division_active", "division_id", "is_active"),
    )


class StudentFaceEmbedding(Base):
    __tablename__ = "student_face_embeddings"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), unique=True, index=True)
    encrypted_embedding: Mapped[bytes] = mapped_column(LargeBinary)
    model_version: Mapped[str] = mapped_column(String(80))
    consent_recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sample_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    quality_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    enrolled_by_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    student: Mapped[Student] = relationship(back_populates="face_embedding")


class StudentFaceConsent(Base):
    __tablename__ = "student_face_consents"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), index=True)
    recorded_by_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    consent_given: Mapped[bool] = mapped_column(Boolean, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    __table_args__ = (Index("ix_face_consent_student_recorded", "student_id", "recorded_at"),)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    action: Mapped[str] = mapped_column(String(100), index=True)
    resource_type: Mapped[str] = mapped_column(String(80))
    resource_id: Mapped[str | None] = mapped_column(String(80))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True)


class Subject(Base):
    __tablename__ = "subjects"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    department_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("departments.id", ondelete="RESTRICT"), index=True)
    code: Mapped[str] = mapped_column(String(30), unique=True)
    name: Mapped[str] = mapped_column(String(160))


class FacultySubjectAssignment(Base):
    __tablename__ = "faculty_subject_assignments"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    faculty_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("faculty.id", ondelete="CASCADE"), index=True)
    subject_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("subjects.id", ondelete="RESTRICT"), index=True)
    division_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("divisions.id", ondelete="RESTRICT"), index=True)
    academic_year_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("academic_years.id", ondelete="RESTRICT"), index=True)
    faculty: Mapped[Faculty] = relationship(back_populates="subjects")
    __table_args__ = (UniqueConstraint("faculty_id", "subject_id", "division_id", "academic_year_id", name="uq_faculty_assignment"),)


class TimetableEntry(Base):
    __tablename__ = "timetable_entries"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    faculty_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("faculty.id", ondelete="RESTRICT"), index=True)
    subject_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("subjects.id", ondelete="RESTRICT"), index=True)
    division_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("divisions.id", ondelete="RESTRICT"), index=True)
    academic_year_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("academic_years.id", ondelete="RESTRICT"), index=True)
    day_of_week: Mapped[int] = mapped_column(Integer)
    starts_at: Mapped[time] = mapped_column(Time)
    ends_at: Mapped[time] = mapped_column(Time)
    room: Mapped[str | None] = mapped_column(String(80))
    lecture_type: Mapped[str] = mapped_column(String(24), default=LectureType.THEORY.value, nullable=False)
    batch: Mapped[str | None] = mapped_column(String(40))
    effective_from: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    __table_args__ = (
        Index("ix_timetable_day_start", "day_of_week", "starts_at"),
        Index("ix_timetable_division_active", "division_id", "active"),
        Index("ix_timetable_faculty_active", "faculty_id", "active"),
    )


class LectureSession(Base):
    __tablename__ = "lecture_sessions"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    timetable_entry_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("timetable_entries.id", ondelete="SET NULL"), index=True)
    faculty_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("faculty.id", ondelete="RESTRICT"), index=True)
    subject_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("subjects.id", ondelete="RESTRICT"), index=True)
    division_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("divisions.id", ondelete="RESTRICT"), index=True)
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[LectureStatus] = mapped_column(Enum(LectureStatus, name="lecture_status"), default=LectureStatus.SCHEDULED, index=True)
    session_type: Mapped[str] = mapped_column(String(24), default="scheduled", nullable=False, index=True)
    topic: Mapped[str | None] = mapped_column(String(240))
    __table_args__ = (
        Index("uq_lecture_timetable_schedule", "timetable_entry_id", "scheduled_at", unique=True),
        Index("ix_lecture_faculty_status_sched", "faculty_id", "status", "scheduled_at"),
        Index("ix_lecture_division_sched", "division_id", "scheduled_at"),
    )


class TestingRecognitionEvent(Base):
    __tablename__ = "testing_recognition_events"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    lecture_session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lecture_sessions.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("students.id", ondelete="SET NULL"), index=True)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True)
    status: Mapped[str] = mapped_column(String(32), default="unknown", nullable=False)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    runner_up_gap: Mapped[float | None] = mapped_column(Float, nullable=True)
    face_detected: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    face_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    engagement_category: Mapped[str | None] = mapped_column(String(32), nullable=True)
    engagement_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    indicators_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    lecture_session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lecture_sessions.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="RESTRICT"), index=True)
    status: Mapped[AttendanceStatus] = mapped_column(Enum(AttendanceStatus, name="attendance_status"))
    recognized_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    source: Mapped[str] = mapped_column(String(24), default="manual")
    __table_args__ = (
        UniqueConstraint("lecture_session_id", "student_id", name="uq_attendance_student_session"),
        Index("ix_attendance_session_status", "lecture_session_id", "status"),
    )


class EngagementObservation(Base):
    __tablename__ = "engagement_observations"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    lecture_session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lecture_sessions.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("students.id", ondelete="SET NULL"), index=True)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    score: Mapped[float | None] = mapped_column(Float)
    confidence: Mapped[float | None] = mapped_column(Float)
    quality: Mapped[float | None] = mapped_column(Float)
    indicators_json: Mapped[str] = mapped_column(Text, default="{}")
    tracker_id: Mapped[str | None] = mapped_column(String(80))


class StudentEngagementSummary(Base):
    __tablename__ = "student_engagement_summaries"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    lecture_session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lecture_sessions.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("students.id", ondelete="RESTRICT"), index=True)
    score: Mapped[float | None] = mapped_column(Float)
    category: Mapped[str] = mapped_column(String(32), default="insufficient_evidence")
    evidence_minutes: Mapped[float] = mapped_column(Float, default=0)
    __table_args__ = (UniqueConstraint("lecture_session_id", "student_id", name="uq_engagement_summary"),)


class LectureReport(Base):
    __tablename__ = "lecture_reports"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=new_id)
    lecture_session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("lecture_sessions.id", ondelete="CASCADE"), unique=True)
    generated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    total_enrolled: Mapped[int] = mapped_column(Integer, default=0)
    total_present: Mapped[int] = mapped_column(Integer, default=0)
    attendance_percentage: Mapped[float] = mapped_column(Float, default=0)
    average_engagement: Mapped[float | None] = mapped_column(Float)
