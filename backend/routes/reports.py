from backend.utils.attendance_logic import student_stats
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime, timedelta

from backend.database import get_db
from backend.models.attendance import Attendance
from backend.models.lecture import Lecture
from backend.models.student import Student

router = APIRouter(prefix="/reports", tags=["Reports"])


def get_date_range(report_type: str):
    """Return start and end datetime for daily/weekly/monthly"""
    now   = datetime.now()
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    if report_type == "daily":
        return today, now

    elif report_type == "weekly":
        start = today - timedelta(days=today.weekday())  # Monday of this week
        return start, now

    elif report_type == "monthly":
        start = today.replace(day=1)
        return start, now

    else:
        raise ValueError("Invalid report type. Use: daily, weekly, monthly")


@router.get("/", summary="Get attendance report with filters")
def get_report(
    report_type    : str            = Query("daily", description="daily | weekly | monthly"),
    subject        : Optional[str]  = None,
    branch         : Optional[str]  = None,
    year           : Optional[str]  = None,
    student_id     : Optional[int]  = None,
    min_percentage : Optional[float]= None,
    max_percentage : Optional[float]= None,
    db             : Session        = Depends(get_db)
):
    """
    Generate an attendance report.
    Filters: report_type, subject, branch, year, student_id, min/max attendance %
    """
    try:
        start_date, end_date = get_date_range(report_type)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    # Get lectures in the date range
    lectures_query = db.query(Lecture).filter(
        Lecture.start_time >= start_date,
        Lecture.start_time <= end_date,
        Lecture.status == "completed"
    )
    if subject: lectures_query = lectures_query.filter(Lecture.subject == subject)
    if branch:  lectures_query = lectures_query.filter(Lecture.branch  == branch)
    if year:    lectures_query = lectures_query.filter(Lecture.year    == year)

    lectures = lectures_query.all()
    lecture_ids = [l.id for l in lectures]

    if not lecture_ids:
        return {
            "report_type" : report_type,
            "date_range"  : {"from": str(start_date), "to": str(end_date)},
            "total_lectures": 0,
            "records"     : [],
            "message"     : "No completed lectures found in this date range"
        }

    # Get all students
    students_query = db.query(Student)
    if branch:     students_query = students_query.filter(Student.branch == branch)
    if year:       students_query = students_query.filter(Student.year   == year)
    if student_id: students_query = students_query.filter(Student.id     == student_id)

    students = students_query.all()

    report_rows = []
    for student in students:
        total, present, avg_pct = student_stats(student, db, lecture_ids)
        if total == 0:
            continue

        # Apply percentage filter
        if min_percentage is not None and avg_pct < min_percentage:
            continue
        if max_percentage is not None and avg_pct > max_percentage:
            continue

        report_rows.append({
            "student_id"     : student.id,
            "name"           : student.name,
            "roll_no"        : student.roll_no,
            "branch"         : student.branch,
            "year"           : student.year,
            "total_lectures" : total,
            "present"        : present,
            "absent"         : total - present,
            "percentage"     : avg_pct,
            "status"         : "✅ Good" if avg_pct >= 75 else ("⚠️ Low" if avg_pct >= 60 else "❌ Critical")
        })

    return {
        "report_type"    : report_type,
        "date_range"     : {"from": str(start_date.date()), "to": str(end_date.date())},
        "total_lectures" : len(lecture_ids),
        "total_students" : len(report_rows),
        "records"        : sorted(report_rows, key=lambda x: x["percentage"])
    }


@router.get("/download/pdf", summary="Download attendance report as PDF")
def download_pdf(
    report_type    : str            = Query("daily"),
    subject        : Optional[str]  = None,
    branch         : Optional[str]  = None,
    year           : Optional[str]  = None,
    min_percentage : Optional[float]= None,
    max_percentage : Optional[float]= None,
    db             : Session        = Depends(get_db)
):
    from backend.utils.report_generator import generate_pdf
    report_data = get_report(report_type, subject, branch, year, None, min_percentage, max_percentage, db)
    pdf_path    = generate_pdf(report_data)
    return FileResponse(pdf_path, media_type="application/pdf", filename="attendance_report.pdf")


@router.get("/download/excel", summary="Download attendance report as Excel")
def download_excel(
    report_type    : str            = Query("daily"),
    subject        : Optional[str]  = None,
    branch         : Optional[str]  = None,
    year           : Optional[str]  = None,
    min_percentage : Optional[float]= None,
    max_percentage : Optional[float]= None,
    db             : Session        = Depends(get_db)
):
    from backend.utils.report_generator import generate_excel
    report_data  = get_report(report_type, subject, branch, year, None, min_percentage, max_percentage, db)
    excel_path   = generate_excel(report_data)
    return FileResponse(
        excel_path,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename="attendance_report.xlsx"
    )


@router.get("/dashboard-stats", summary="Get summary stats for dashboard")
def dashboard_stats(db: Session = Depends(get_db)):
    today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)

    total_students   = db.query(Student).count()
    total_lectures   = db.query(Lecture).filter(Lecture.status == "completed").count()
    today_lectures   = db.query(Lecture).filter(
        Lecture.start_time >= today,
        Lecture.status.in_(["completed", "ongoing"])
    ).count()

    # Overall rate and students below 75%, counting missed lectures
    total_sum = present_sum = 0
    low_att_students = []
    for s in db.query(Student).all():
        total, present, pct = student_stats(s, db)
        total_sum += total
        present_sum += present
        if total and pct < 75:
            low_att_students.append({"name": s.name, "roll_no": s.roll_no, "percentage": pct})
    overall = round(present_sum / total_sum * 100, 2) if total_sum else 0.0

    return {
        "total_students"     : total_students,
        "total_lectures"     : total_lectures,
        "today_lectures"     : today_lectures,
        "overall_attendance" : overall,
        "low_attendance_count": len(low_att_students),
        "low_attendance_students": sorted(low_att_students, key=lambda x: x["percentage"])[:5]
    }
