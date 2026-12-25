from sqlalchemy.orm import Session
from backend.models.attendance import Attendance
from backend.models.student import Student
from backend.models.lecture import Lecture
from datetime import datetime

PRESENCE_THRESHOLD = 70.0
# Longest gap between two detections that still counts as continuous presence
MAX_GAP_SECONDS = 15.0


def student_stats(student, db: Session, lecture_ids=None):
    """Attendance over completed lectures of the student's class. Missed = absent."""
    query = db.query(Lecture.id).filter(
        Lecture.status == "completed",
        Lecture.branch == student.branch,
        Lecture.year   == student.year,
    )
    if lecture_ids is not None:
        query = query.filter(Lecture.id.in_(lecture_ids))
    ids = [row[0] for row in query.all()]
    present = db.query(Attendance).filter(
        Attendance.student_id == student.id,
        Attendance.lecture_id.in_(ids),
        Attendance.is_present == True,  # noqa: E712
    ).count()
    total = len(ids)
    percentage = round(present / total * 100, 2) if total else 0.0
    return total, present, percentage

def calculate_attendance(lecture_id: int, lecture_duration_seconds: float, db: Session):
    """
    After lecture ends — calculate percentage and mark Present/Absent.
    Uses actual total_seen_seconds accumulated during the lecture.
    """
    if lecture_duration_seconds <= 0:
        return {"error": "Invalid lecture duration"}

    records = db.query(Attendance).filter(Attendance.lecture_id == lecture_id).all()

    # Students of this class who were never detected get an absent record
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if lecture:
        seen = {r.student_id for r in records}
        classmates = db.query(Student).filter(
            Student.branch == lecture.branch, Student.year == lecture.year
        ).all()
        for student in classmates:
            if student.id not in seen:
                record = Attendance(student_id=student.id, lecture_id=lecture_id,
                                    total_seen_seconds=0.0)
                db.add(record)
                records.append(record)
    present = 0
    absent  = 0
    details = []

    for record in records:
        percentage = (record.total_seen_seconds / lecture_duration_seconds) * 100
        percentage = min(round(percentage, 2), 100.0)

        record.percentage = percentage
        record.is_present = percentage >= PRESENCE_THRESHOLD

        if record.is_present:
            present += 1
        else:
            absent += 1

        student = db.query(Student).filter(Student.id == record.student_id).first()
        details.append({
            "student_name"      : student.name if student else "Unknown",
            "roll_no"           : student.roll_no if student else "N/A",
            "total_seen_seconds": round(record.total_seen_seconds, 1),
            "percentage"        : percentage,
            "is_present"        : record.is_present
        })

    db.commit()
    return {
        "total_students": len(records),
        "present"       : present,
        "absent"        : absent,
        "threshold_used": f"{PRESENCE_THRESHOLD}%",
        "details"       : sorted(details, key=lambda x: x["percentage"], reverse=True)
    }


def log_detection(student_id: int, lecture_id: int, db: Session):
    """
    Called every time a student is detected. Adds the real time since the
    previous detection, unless the gap shows the student was away.
    """
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if lecture is None or lecture.status == "completed":
        return

    now = datetime.now()
    record = db.query(Attendance).filter(
        Attendance.student_id == student_id,
        Attendance.lecture_id == lecture_id
    ).first()

    if not record:
        db.add(Attendance(student_id=student_id, lecture_id=lecture_id,
                          first_seen=now, last_seen=now, total_seen_seconds=0.0))
    else:
        if record.last_seen:
            elapsed = (now - record.last_seen).total_seconds()
            if elapsed <= MAX_GAP_SECONDS:
                record.total_seen_seconds += elapsed
        record.last_seen = now
    db.commit()
