"""Idempotent seed for Semester 6 CE faculty, HOD teaching access, and PDF timetables."""

from datetime import date, time
import secrets

from sqlalchemy import select

from app.database import SessionLocal
from app.models import (AcademicYear, Batch, Department, Division, Faculty,
                        FacultySubjectAssignment, HOD, Role, Semester, Subject,
                        TimetableEntry, User)
from app.security import hash_password

EFFECTIVE = date(2026, 12, 21)
YEAR_LABEL = "2026-27"

FACULTY = [
    ("Nikita M. Bhatt", "NMB", "HOD-NMB", "Head of Department", "Computer Engineering", True),
    ("Sarita S. Thummar", "SST", "CE-SST", "Assistant Professor", "Modern Compiler Construction", False),
    ("Chhaya M Zala", "CMZ", "CE-CMZ", "Assistant Professor", "Modern Compiler Construction", False),
    ("Dhaval A Bhoi", "DAB", "CE-DAB", "Assistant Professor", "Natural Language Processing", False),
    ("Mrugendra L. Rahevar", "MLR", "CE-MLR", "Assistant Professor", "Natural Language Processing", False),
    ("Krunal J Maheriya", "KJM", "CE-KJM", "Assistant Professor", "Cryptography and Blockchain Technology", False),
    ("Ashwin B Makwana", "ABM", "CE-ABM", "Assistant Professor", "Intelligent Systems Engineering", False),
    ("Kashyap S Patel", "KSP", "CE-KSP", "Assistant Professor", "Intelligent Systems Engineering", False),
    ("Ashish D Katira", "ADK", "CE-ADK", "Assistant Professor", "Next Generation Web and Intelligent System", False),
    ("Arpita J Shah", "AJS", "CE-AJS", "Assistant Professor", "Cloud and Multicloud Computing", False),
    ("Roank R Patel", "RRP", "CE-RRP", "Assistant Professor", "Cloud and Multicloud Computing", False),
    ("Dipak J Ramoliya", "DJR", "CE-DJR", "Assistant Professor", "Cloud and Multicloud Computing", False),
    ("Rikita J. Chokshi", "RJC", "CE-RJC", "Assistant Professor", "Cloud and Multicloud Computing", False),
    ("Martin K Parmar", "MKP", "CE-MKP", "Assistant Professor", "Cryptography and Blockchain Technology", False),
    ("Parmanand S Patel", "PSP", "CE-PSP", "Assistant Professor", "Cryptography and Blockchain Technology", False),
    ("Muskan C Dave", "MCD", "CE-MCD", "Assistant Professor", "Project", False),
    ("Bijal S Suthar", "BSS", "CE-BSS", "Assistant Professor", "Project", False),
    ("Asifiqbal Y Thakor", "AYT", "CE-AYT", "Assistant Professor", "Project", False),
    ("Shane Desai", "SD", "CE-SD", "Assistant Professor", "Contributor Personality Development", False),
    ("Celine Davda", "CD", "CE-CD", "Assistant Professor", "Contributor Personality Development", False),
    ("Jayshree Mehta", "JM", "CE-JM", "Assistant Professor", "French", False),
    ("Visiting Faculty", "VF", "CE-VF", "Visiting Faculty", "German", False),
    ("Trusha R Patel", "TRP", "CE-TRP", "Assistant Professor", "Modern Compiler Construction", False),
    ("Rotesh P Patel", "RPP", "CE-RPP", "Assistant Professor", "Project", False),
    ("Vaishali H Koria", "VHK", "CE-VHK", "Assistant Professor", "Project", False),
    ("PMP (unverified)", "PMP", "CE-PMP", "Unverified", "Pending PDF confirmation", False),
    ("MJP (unverified)", "MJP", "CE-MJP", "Unverified", "Pending PDF confirmation", False),
]

SUBJECTS = [
    ("CSUC303", "Modern Compiler Construction"),
    ("CSUE305", "Natural Language Processing and Language Analytics"),
    ("CSUC307", "Intelligent Systems Engineering"),
    ("ITUC307", "Next Generation Web and Intelligent System"),
    ("ITUC305", "Cloud and Multicloud Computing"),
    ("CSUC305", "Cryptography and Blockchain Technology"),
    ("CEUP303", "Project"),
    ("HSUA302", "Contributor Personality Development"),
    ("HSUS302", "French 1"),
    ("HSUS304", "German 1"),
    ("CEUC301", "Computer Vision"),
    ("SC", "Student Counselling"),
    ("SKILL", "Skill Enhancement Sessions/Mini Projects"),
]


def email_for(full_name: str, hod: bool = False) -> str:
    if hod:
        return "nikitabhatt@charusat.ac.in"
    local = "".join(ch for ch in full_name.lower() if ch.isalpha())
    return f"{local}@charusat.ac.in"


def password_for(email: str) -> str:
    return secrets.token_urlsafe(32)


def clock(value: str) -> time:
    hour, minute = value.split(":")
    return time(int(hour), int(minute))


def get_or_create_user(db, email, password, role, full_name):
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email, password_hash=hash_password(password), role=role, full_name=full_name, is_active=True)
        db.add(user)
        db.flush()
    else:
        user.full_name = full_name
        user.role = role
        user.is_active = True
    return user


def seed_structure(db):
    dept = db.scalar(select(Department).where(Department.code == "CE"))
    if dept is None:
        dept = Department(code="CE", name="Computer Engineering", is_active=True)
        db.add(dept)
        db.flush()
    year = db.scalar(select(AcademicYear).where(AcademicYear.label == YEAR_LABEL))
    if year is None:
        db.query(AcademicYear).update({AcademicYear.is_current: False})
        year = AcademicYear(label=YEAR_LABEL, starts_on=date(2026, 6, 1), ends_on=date(2027, 5, 31), is_current=True)
        db.add(year)
        db.flush()
    else:
        year.is_current = True
    semester = db.scalar(select(Semester).where(Semester.number == 6))
    if semester is None:
        semester = Semester(number=6, name="Semester 6")
        db.add(semester)
        db.flush()
    divisions = {}
    for name in ("6CE1", "6CE2"):
        division = db.scalar(select(Division).where(Division.department_id == dept.id, Division.academic_year_id == year.id, Division.semester_id == semester.id, Division.name == name))
        if division is None:
            division = Division(department_id=dept.id, academic_year_id=year.id, semester_id=semester.id, name=name)
            db.add(division)
            db.flush()
        divisions[name] = division
        suffix = "1" if name == "6CE1" else "2"
        for letter in "ABCD":
            batch_name = f"{letter}{suffix}"
            if db.scalar(select(Batch).where(Batch.division_id == division.id, Batch.name == batch_name)) is None:
                db.add(Batch(division_id=division.id, name=batch_name))
    subjects = {}
    for code, name in SUBJECTS:
        subject = db.scalar(select(Subject).where(Subject.code == code))
        if subject is None:
            subject = Subject(department_id=dept.id, code=code, name=name)
            db.add(subject)
            db.flush()
        else:
            subject.name = name
            subject.department_id = dept.id
        subjects[code] = subject
    return dept, year, semester, divisions, subjects


def seed_staff(db, dept):
    faculty_by_abbr = {}
    for full_name, abbr, employee_id, designation, specialization, is_hod in FACULTY:
        email = email_for(full_name, hod=is_hod)
        role = Role.HOD if is_hod else Role.FACULTY
        user = get_or_create_user(db, email, password_for(email), role, full_name)
        faculty = db.scalar(select(Faculty).where(Faculty.user_id == user.id))
        if faculty is None:
            faculty = Faculty(user_id=user.id, department_id=dept.id, employee_id=employee_id)
            db.add(faculty)
            db.flush()
        faculty.department_id = dept.id
        faculty.employee_id = employee_id
        faculty.abbreviation = abbr
        faculty.designation = designation
        faculty.qualification = faculty.qualification or "M.Tech"
        faculty.specialization = specialization
        faculty.contact_number = faculty.contact_number or "9876500000"
        faculty_by_abbr[abbr] = faculty
        if is_hod:
            hod = db.scalar(select(HOD).where(HOD.user_id == user.id))
            if hod is None:
                hod = HOD(user_id=user.id, department_id=dept.id, employee_id=employee_id)
                db.add(hod)
                db.flush()
            hod.department_id = dept.id
            hod.employee_id = employee_id
            hod.abbreviation = abbr
            hod.designation = "Head of Department"
            hod.qualification = hod.qualification or "M.Tech"
            hod.specialization = specialization
            hod.contact_number = hod.contact_number or "9876500000"
    return faculty_by_abbr


def assign(db, faculty, subject, division, year):
    exists = db.scalar(select(FacultySubjectAssignment).where(
        FacultySubjectAssignment.faculty_id == faculty.id,
        FacultySubjectAssignment.subject_id == subject.id,
        FacultySubjectAssignment.division_id == division.id,
        FacultySubjectAssignment.academic_year_id == year.id,
    ))
    pending = any(
        isinstance(item, FacultySubjectAssignment)
        and item.faculty_id == faculty.id
        and item.subject_id == subject.id
        and item.division_id == division.id
        and item.academic_year_id == year.id
        for item in db.new
    )
    if exists is None and not pending:
        db.add(FacultySubjectAssignment(faculty_id=faculty.id, subject_id=subject.id, division_id=division.id, academic_year_id=year.id))
        db.flush()


def upsert_entry(db, *, faculty, subject, division, year, day, start, end, room, lecture_type, batch, notes):
    faculty_id = faculty.id if faculty else None
    existing = db.scalar(select(TimetableEntry).where(
        TimetableEntry.division_id == division.id,
        TimetableEntry.academic_year_id == year.id,
        TimetableEntry.day_of_week == day,
        TimetableEntry.starts_at == clock(start),
        TimetableEntry.ends_at == clock(end),
        TimetableEntry.subject_id == subject.id,
        TimetableEntry.faculty_id == faculty_id,
        TimetableEntry.batch == batch,
        TimetableEntry.active.is_(True),
    ))
    if existing is None:
        existing = TimetableEntry(
            faculty_id=faculty_id, subject_id=subject.id, division_id=division.id, academic_year_id=year.id,
            day_of_week=day, starts_at=clock(start), ends_at=clock(end), room=room, lecture_type=lecture_type,
            batch=batch, effective_from=EFFECTIVE, notes=notes, active=True,
        )
        db.add(existing)
    else:
        existing.room = room
        existing.lecture_type = lecture_type
        existing.notes = notes
        existing.effective_from = EFFECTIVE
        existing.active = True
    if faculty:
        assign(db, faculty, subject, division, year)
    return existing


# Each row: day, start, end, subject, faculty, room, type, batch, notes
CE1 = [
    (0, "09:10", "10:10", "CSUE305", "DAB", "623", "theory", None, "PDF grid prints CSUC301 for NLP"),
    (0, "10:10", "11:10", "ITUC305", "DJR", "623", "theory", None, "PDF abbreviation DR mapped to DJR Dipak J Ramoliya"),
    (0, "12:10", "13:10", "CSUC305", "MKP", "623", "theory", None, None),
    (0, "13:10", "14:10", "ITUC305", "AJS", "623", "theory", None, None),
    (0, "14:20", "16:20", "CSUC307", "ABM", "618", "practical", "A1,B1,C1", None),
    (0, "14:20", "16:20", "ITUC307", "ADK", "616-A", "practical", "A1,B1,C1,D1", None),
    (0, "14:20", "16:20", "CSUC307", "PMP", "617A", "practical", "D1", "PMP is not listed in the faculty table"),
    (1, "09:10", "12:10", "CSUC303", "CMZ", "618", "practical", "A1", None),
    (1, "09:10", "12:10", "CSUC303", "CMZ", "618", "practical", "B1", None),
    (1, "09:10", "12:10", "ITUC305", "AJS", "617-A", "practical", "C1", None),
    (1, "09:10", "12:10", "CSUC303", "SST", "617-B", "practical", "D1", None),
    (1, "12:10", "13:10", "CSUC307", "KSP", "623", "theory", None, None),
    (1, "12:10", "13:10", "ITUC307", "ADK", "624", "theory", None, None),
    (1, "13:10", "14:10", "CSUC305", "MKP", "623", "theory", None, None),
    (1, "14:20", "16:20", "CEUP303", "BSS", "616-A", "practical", "A1", None),
    (1, "14:20", "16:20", "CEUP303", "MKP", "616-B", "practical", "B1", None),
    (1, "14:20", "16:20", "CEUP303", "VHK", "617-A", "practical", "C1", None),
    (1, "14:20", "16:20", "CEUP303", "SST", "617-B", "practical", "D1", None),
    (2, "09:10", "10:10", "ITUC305", "DJR", "623", "theory", None, "PDF abbreviation DR mapped to DJR Dipak J Ramoliya"),
    (2, "10:10", "11:10", "CSUC303", "NMB", "623", "theory", None, None),
    (2, "12:10", "13:10", "CSUE305", "DAB", "623", "theory", None, "PDF grid prints CSUC301 for NLP"),
    (2, "13:10", "14:10", "CSUC307", "ABM", "623", "theory", None, None),
    (2, "13:10", "14:10", "ITUC307", "ADK", "624", "theory", None, None),
    (2, "14:20", "16:20", "ITUC305", "RRP", "618", "practical", "A1", None),
    (2, "14:20", "16:20", "ITUC305", "RRP", "618", "practical", "B1", None),
    (2, "14:20", "16:20", "CSUC303", "CMZ", "617-B", "practical", "C1", None),
    (2, "14:20", "16:20", "ITUC305", "AJS", "617-A", "practical", "D1", None),
    (3, "09:10", "12:10", "CSUC305", "MKP", "618", "practical", "A1", None),
    (3, "09:10", "12:10", "CSUC305", "MKP", "618", "practical", "B1", None),
    (3, "09:10", "12:10", "CSUC305", "KJM", "617A", "practical", "C1", None),
    (3, "09:10", "12:10", "CSUC305", "PSP", "617B", "practical", "D1", None),
    (3, "12:10", "13:10", "CSUC303", "SST", "623", "theory", None, None),
    (3, "13:10", "14:10", "CSUC307", "KSP", "623", "theory", None, None),
    (3, "13:10", "14:10", "ITUC307", "ADK", "624", "theory", None, None),
    (3, "14:20", "15:20", "SC", "PSP", "623", "other", "A1,B1,C1,D1", "PDF lists PSP/SST/MJP/AYT; MJP is not in the faculty table"),
    (3, "15:20", "16:20", "CSUC305", "KJM", "623", "theory", None, None),
    (4, "09:10", "10:10", "CSUC303", "SST", "623", "theory", None, None),
    (4, "10:10", "11:10", "CSUE305", "MLR", "623", "theory", None, "PDF grid prints CSUC301 for NLP"),
    (4, "12:10", "14:10", "HSUA302", "SD", "623", "laboratory", None, "PDF label CS"),
    (4, "12:10", "14:10", "HSUS302", "JM", "324-B", "laboratory", None, None),
    (4, "12:10", "14:10", "HSUS304", "VF", "322-A", "laboratory", None, None),
    (4, "14:20", "16:20", "CSUE305", "MLR", "628B", "practical", "A2,B2", "PDF places 6CE2 batches on the 6CE1 sheet; grid prints CSUC301"),
    (4, "14:20", "16:20", "CSUE305", "DAB", "616A", "practical", "C2", "PDF places 6CE2 batches on the 6CE1 sheet; grid prints CSUC301"),
    (4, "14:20", "16:20", "CEUC301", "RJC", "616B", "practical", "D2", "PDF prints CEUC301 CV for D2"),
    (5, "09:10", "12:10", "CEUP303", "AYT", "617-A", "practical", "A1", None),
    (5, "09:10", "12:10", "CEUP303", "DAB", "617-B", "practical", "B1", None),
    (5, "09:10", "12:10", "CEUP303", "SST", "616-A", "practical", "C1", None),
    (5, "09:10", "12:10", "CEUP303", "KJM", "616-A", "practical", "D1", None),
    (5, "12:10", "13:10", "CSUC305", "KJM", "623", "theory", None, None),
    (5, "13:10", "14:10", "ITUC305", "AJS", "623", "theory", None, None),
    (5, "14:20", "16:20", "SKILL", None, None, "other", None, "Skill Enhancement Sessions/Mini Projects"),
]

CE2 = [
    (0, "09:10", "10:10", "CSUE305", "MLR", "624", "theory", None, "PDF grid prints CSUC301 for NLP"),
    (0, "10:10", "11:10", "CSUC303", "NMB", "624", "theory", None, None),
    (0, "12:10", "13:10", "CSUC305", "KJM", "624", "theory", None, None),
    (0, "13:10", "14:10", "CSUC303", "SST", "624", "theory", None, None),
    (0, "14:20", "16:20", "CSUC307", "KSP", "628B", "practical", "A2,B2,C2", None),
    (0, "14:20", "16:20", "ITUC307", "ADK", "616-A", "practical", "A2,B2,C2,D2", None),
    (0, "14:20", "16:20", "CSUC307", "MKP", "617A", "practical", "D2", None),
    (1, "09:10", "12:10", "CEUP303", "MCD", "616-A", "practical", "A2", None),
    (1, "09:10", "12:10", "CEUP303", "PMP", "616B", "practical", "B2", "PMP is not listed in the faculty table"),
    (1, "09:10", "12:10", "ITUC305", "RRP", "628B", "practical", "C2", None),
    (1, "09:10", "12:10", "ITUC305", "RJC", "628B", "practical", "D2", None),
    (1, "12:10", "13:10", "CSUC307", "KSP", "623", "theory", None, None),
    (1, "12:10", "13:10", "ITUC307", "ADK", "624", "theory", None, None),
    (1, "13:10", "14:10", "CSUC305", "KJM", "624", "theory", None, None),
    (1, "14:20", "16:20", "CSUE305", "MLR", "628B", "practical", "A2,B2", "PDF grid prints CSUC301 for NLP"),
    (1, "14:20", "16:20", "CSUE305", "KJM", "618", "practical", "C2,D2", "PDF grid prints CSUC301 for NLP"),
    (2, "09:10", "10:10", "CSUC303", "SST", "624", "theory", None, None),
    (2, "10:10", "11:10", "ITUC305", "RRP", "624", "theory", None, None),
    (2, "12:10", "13:10", "CSUE305", "MLR", "624", "theory", None, "PDF grid prints CSUC301 for NLP"),
    (2, "13:10", "14:10", "CSUC307", "ABM", "623", "theory", None, None),
    (2, "13:10", "14:10", "ITUC307", "ADK", "624", "theory", None, None),
    (2, "14:20", "16:20", "ITUC305", "RJC", "616-A", "practical", "A2", None),
    (2, "14:20", "16:20", "CSUC303", "TRP", "616-B", "practical", "B2", None),
    (2, "14:20", "16:20", "CSUC303", "SST", "628B", "practical", "C2", None),
    (2, "14:20", "16:20", "CSUC303", "SST", "628B", "practical", "D2", None),
    (3, "09:10", "12:10", "CSUC303", "TRP", "616A", "practical", "A2", None),
    (3, "09:10", "12:10", "ITUC305", "RRP", "616B", "practical", "A2,B2", None),
    (3, "09:10", "12:10", "CEUP303", "ABM", "628B", "practical", "C2", None),
    (3, "09:10", "12:10", "CEUP303", "CMZ", "628B", "practical", "D2", None),
    (3, "12:10", "13:10", "ITUC305", "RRP", "624", "theory", None, None),
    (3, "13:10", "14:10", "CSUC307", "KSP", "623", "theory", None, "PDF abbreviation KP mapped to KSP Kashyap S Patel"),
    (3, "13:10", "14:10", "ITUC307", "ADK", "624", "theory", None, "PDF abbreviation AK mapped to ADK Ashish D Katira"),
    (3, "14:20", "15:20", "SC", "AYT", "624", "other", "A2,B2,C2,D2", "PDF lists AYT/KJM/TRP/TRP"),
    (3, "15:20", "16:20", "CSUC305", "MKP", "624", "theory", None, None),
    (4, "09:10", "10:10", "ITUC305", "RRP", "624", "theory", None, None),
    (4, "10:10", "11:10", "CSUE305", "DAB", "624", "theory", None, "PDF grid prints CSUC301 for NLP"),
    (4, "12:10", "14:10", "HSUA302", "CD", "624", "laboratory", None, "PDF label CS"),
    (4, "12:10", "14:10", "HSUS302", "JM", "324-B", "laboratory", None, None),
    (4, "12:10", "14:10", "HSUS304", "VF", "322-A", "laboratory", None, None),
    (4, "14:20", "16:20", "CSUC305", "MKP", "618", "practical", "A2", None),
    (4, "14:20", "16:20", "CSUC305", "MKP", "618", "practical", "B2", None),
    (4, "14:20", "16:20", "CSUC305", "KJM", "617A", "practical", "C2", None),
    (4, "14:20", "16:20", "CSUC305", "PSP", "617B", "practical", "D2", None),
    (5, "09:10", "12:10", "CEUP303", "NMB", "617-A", "practical", "A2", None),
    (5, "09:10", "12:10", "CEUP303", "MLR", "617-B", "practical", "B2", None),
    (5, "09:10", "12:10", "CEUP303", "AJS", "616-A", "practical", "C2", None),
    (5, "09:10", "12:10", "CEUP303", "CMZ", "616-A", "practical", "D1", "PDF prints D1 on the 6CE2 sheet"),
    (5, "12:10", "13:10", "CSUC305", "MKP", "624", "theory", None, None),
    (5, "13:10", "14:10", "ITUC305", "AJS", "624", "theory", None, None),
    (5, "14:20", "16:20", "SKILL", None, None, "other", None, "Skill Enhancement Sessions/Mini Projects"),
]


def seed_division(db, rows, division, year, subjects, faculty_by_abbr):
    count = 0
    for day, start, end, code, abbr, room, lecture_type, batch, notes in rows:
        faculty = faculty_by_abbr[abbr] if abbr else None
        upsert_entry(db, faculty=faculty, subject=subjects[code], division=division, year=year,
                     day=day, start=start, end=end, room=room, lecture_type=lecture_type, batch=batch, notes=notes)
        count += 1
    return count


def main() -> None:
    with SessionLocal() as db:
        dept, year, semester, divisions, subjects = seed_structure(db)
        faculty_by_abbr = seed_staff(db, dept)
        ce1 = seed_division(db, CE1, divisions["6CE1"], year, subjects, faculty_by_abbr)
        ce2 = seed_division(db, CE2, divisions["6CE2"], year, subjects, faculty_by_abbr)
        db.commit()
    print(f"Seeded Semester {semester.number} timetable: 6CE1={ce1} entries, 6CE2={ce2} entries.")


if __name__ == "__main__":
    main()

