from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from pydantic import BaseModel
from datetime import datetime

from backend.database import get_db
from backend.models.lecture import Lecture, LectureStatus, LectureMode
from backend.models.attendance import Attendance
from backend.models.student import Student
from backend.utils.attendance_logic import calculate_attendance

router = APIRouter(prefix="/lectures", tags=["Lectures"])

# ─────────────────────────────────────────────
# Pydantic Schemas
# ─────────────────────────────────────────────

class LectureStartManual(BaseModel):
    subject   : str
    teacher   : str
    branch    : str
    year      : str
    classroom : str = ''

class LectureStartAuto(BaseModel):
    timetable_id : int
    subject      : str
    teacher      : str
    branch       : str
    year         : str
    classroom    : str = ''


# ─────────────────────────────────────────────
# Routes
# ─────────────────────────────────────────────

@router.get("/", summary="Get all lectures")
def get_all_lectures(
    status  : Optional[str] = None,
    subject : Optional[str] = None,
    db      : Session = Depends(get_db)
):
    query = db.query(Lecture)
    if status:
        query = query.filter(Lecture.status == status)
    if subject:
        query = query.filter(Lecture.subject == subject)
    return query.order_by(Lecture.start_time.desc()).all()


@router.get("/ongoing", summary="Get the currently running lecture")
def get_ongoing_lecture(db: Session = Depends(get_db)):
    lecture = db.query(Lecture).filter(Lecture.status == LectureStatus.ONGOING).first()
    if not lecture:
        return {"ongoing": False, "lecture": None}
    return {"ongoing": True, "lecture": lecture}


@router.get("/{lecture_id}", summary="Get single lecture details")
def get_lecture(lecture_id: int, db: Session = Depends(get_db)):
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    return lecture


@router.post("/start-now", summary="Manually start a lecture (Demo / Manual mode)")
def start_lecture_manual(data: LectureStartManual, db: Session = Depends(get_db)):
    """
    Start a lecture immediately — used for demo and manual mode.
    The faculty types subject + teacher name and clicks Start.
    """
    # Prevent starting if another lecture is already ongoing
    ongoing = db.query(Lecture).filter(Lecture.status == LectureStatus.ONGOING).first()
    if ongoing:
        raise HTTPException(
            status_code=400,
            detail=f"Lecture '{ongoing.subject}' is already ongoing. Stop it before starting a new one."
        )

    lecture = Lecture(
        subject    = data.subject,
        teacher    = data.teacher,
        branch     = data.branch,
        year       = data.year,
        classroom  = data.classroom,
        mode       = LectureMode.MANUAL,
        status     = LectureStatus.ONGOING,
        start_time = datetime.now()
    )
    db.add(lecture)
    db.commit()
    db.refresh(lecture)

    return {
        "message"    : f"Lecture '{data.subject}' started successfully",
        "lecture_id" : lecture.id,
        "lecture"    : lecture,
        "started_at" : str(lecture.start_time)
    }


@router.post("/start-auto", summary="Auto-start lecture from timetable (internal use)")
def start_lecture_auto(data: LectureStartAuto, db: Session = Depends(get_db)):
    """
    Called internally by the scheduler when a timetable slot time is reached.
    """
    ongoing = db.query(Lecture).filter(Lecture.status == LectureStatus.ONGOING).first()
    if ongoing:
        return {"message": "Lecture already ongoing, skipping auto-start"}

    lecture = Lecture(
        subject      = data.subject,
        teacher      = data.teacher,
        branch       = data.branch,
        year         = data.year,
        classroom    = data.classroom,
        mode         = LectureMode.AUTO,
        status       = LectureStatus.ONGOING,
        start_time   = datetime.now(),
        timetable_id = data.timetable_id
    )
    db.add(lecture)
    db.commit()
    db.refresh(lecture)
    return {"message": "Auto lecture started", "lecture_id": lecture.id}


@router.post("/{lecture_id}/stop", summary="Stop a lecture and calculate attendance")
def stop_lecture(lecture_id: int, db: Session = Depends(get_db)):
    """
    Stops the lecture, calculates duration, then applies 70% rule
    to mark each student as Present or Absent.
    """
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    if lecture.status != LectureStatus.ONGOING:
        raise HTTPException(status_code=400, detail="Lecture is not currently ongoing")

    # Mark lecture as completed
    end_time         = datetime.now()
    duration_seconds = (end_time - lecture.start_time).total_seconds()
    duration_minutes = duration_seconds / 60

    lecture.end_time         = end_time
    lecture.duration_minutes = round(duration_minutes, 2)
    lecture.status           = LectureStatus.COMPLETED
    db.commit()

    # Calculate attendance for all students using 70% rule
    summary = calculate_attendance(lecture_id, duration_seconds, db)

    return {
        "message"          : f"Lecture '{lecture.subject}' ended",
        "duration_minutes" : round(duration_minutes, 2),
        "attendance_summary": summary
    }


@router.get("/{lecture_id}/attendance", summary="Get attendance for a specific lecture")
def get_lecture_attendance(lecture_id: int, db: Session = Depends(get_db)):
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    records = db.query(Attendance).filter(Attendance.lecture_id == lecture_id).all()

    # Enrich with student info
    result = []
    for r in records:
        student = db.query(Student).filter(Student.id == r.student_id).first()
        result.append({
            "student_name"      : student.name if student else "Unknown",
            "roll_no"           : student.roll_no if student else "N/A",
            "total_seen_seconds": r.total_seen_seconds,
            "percentage"        : round(r.percentage, 2),
            "is_present"        : r.is_present,
            "first_seen"        : str(r.first_seen),
            "last_seen"         : str(r.last_seen)
        })

    present_count = sum(1 for r in records if r.is_present)
    return {
        "lecture"       : lecture,
        "total_students": len(records),
        "present"       : present_count,
        "absent"        : len(records) - present_count,
        "records"       : result
    }


@router.put("/{lecture_id}/attendance/{student_id}", summary="Manually update a student's attendance")
def update_attendance_manually(
    lecture_id : int,
    student_id : int,
    is_present : bool,
    db         : Session = Depends(get_db)
):
    """
    Manually override a student's attendance for a completed lecture.
    Recalculates percentage and present/absent status.
    """
    lecture = db.query(Lecture).filter(Lecture.id == lecture_id).first()
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    if lecture.status == LectureStatus.ONGOING:
        raise HTTPException(status_code=400, detail="Cannot edit attendance while lecture is ongoing")

    record = db.query(Attendance).filter(
        Attendance.lecture_id == lecture_id,
        Attendance.student_id == student_id
    ).first()

    duration_seconds = (lecture.duration_minutes or 0) * 60

    if not record:
        # Student was not detected at all — create a record manually
        from datetime import datetime
        record = Attendance(
            student_id         = student_id,
            lecture_id         = lecture_id,
            first_seen         = datetime.now(),
            last_seen          = datetime.now(),
            total_seen_seconds = duration_seconds if is_present else 0.0,
            percentage         = 100.0 if is_present else 0.0,
            is_present         = is_present
        )
        db.add(record)
    else:
        # Override present/absent
        record.is_present = is_present
        # Adjust seen seconds to reflect the override
        if is_present and duration_seconds > 0:
            record.total_seen_seconds = duration_seconds   # mark as fully present
            record.percentage         = 100.0
        else:
            record.total_seen_seconds = 0.0
            record.percentage         = 0.0

    db.commit()

    student = db.query(Student).filter(Student.id == student_id).first()
    return {
        "message"   : f"Attendance updated for {student.name if student else student_id}",
        "is_present": record.is_present,
        "percentage": record.percentage
    }



@router.delete("/clear-all", summary="Delete all lecture and attendance data")
def clear_all_lectures(db: Session = Depends(get_db)):
    """Permanently deletes all lectures and attendance records. Students are NOT affected."""
    ongoing = db.query(Lecture).filter(Lecture.status == LectureStatus.ONGOING).first()
    if ongoing:
        raise HTTPException(
            status_code=400,
            detail="A lecture is currently ongoing. Stop it before clearing data."
        )

    attendance_count = db.query(Attendance).count()
    lecture_count    = db.query(Lecture).count()

    db.query(Attendance).delete()
    db.query(Lecture).delete()
    db.commit()

    return {
        "message"            : "All lecture and attendance data cleared successfully",
        "lectures_deleted"   : lecture_count,
        "attendance_deleted" : attendance_count
    }
