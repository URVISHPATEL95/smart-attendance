import asyncio
from datetime import datetime
from sqlalchemy.orm import Session
from backend.database import SessionLocal
from backend.models.timetable import Timetable
from backend.models.lecture import Lecture, LectureStatus, LectureMode

async def timetable_scheduler():
    """
    Runs every 60 seconds in the background.
    Checks if any timetable slot matches the current day + time.
    If yes → auto-starts a lecture.
    Also auto-stops lectures that have passed their end time.
    """
    print("⏰ Timetable scheduler started")
    while True:
        try:
            await asyncio.sleep(60)   # Check every minute
            _check_and_trigger()
        except Exception as e:
            print(f"Scheduler error: {e}")


def _check_and_trigger():
    db: Session = SessionLocal()
    try:
        now         = datetime.now()
        current_day = now.strftime("%A")      # Monday, Tuesday, etc.
        current_time= now.strftime("%H:%M")   # 09:05

        # ── AUTO START ─────────────────────────────────────────────────────
        slots = db.query(Timetable).filter(
            Timetable.day       == current_day,
            Timetable.start_time== current_time,   # exact minute match
            Timetable.is_active == True
        ).all()

        for slot in slots:
            # Don't start if a lecture is already ongoing
            ongoing = db.query(Lecture).filter(Lecture.status == LectureStatus.ONGOING).first()
            if ongoing:
                print(f"⚠️ Skipping auto-start for {slot.subject} — another lecture is ongoing")
                continue

            lecture = Lecture(
                subject      = slot.subject,
                teacher      = slot.teacher,
                branch       = slot.branch,
                year         = slot.year,
                mode         = LectureMode.AUTO,
                status       = LectureStatus.ONGOING,
                start_time   = now,
                timetable_id = slot.id
            )
            db.add(lecture)
            db.commit()
            print(f"✅ Auto-started lecture: {slot.subject} at {current_time}")

        # ── AUTO STOP ──────────────────────────────────────────────────────
        auto_lectures = db.query(Lecture).filter(
            Lecture.status == LectureStatus.ONGOING,
            Lecture.mode   == LectureMode.AUTO
        ).all()

        for lecture in auto_lectures:
            if not lecture.timetable_id:
                continue
            slot = db.query(Timetable).filter(Timetable.id == lecture.timetable_id).first()
            if slot and current_time >= slot.end_time:
                # Auto-stop this lecture
                from backend.utils.attendance_logic import calculate_attendance
                end_time         = now
                duration_seconds = (end_time - lecture.start_time).total_seconds()

                lecture.end_time         = end_time
                lecture.duration_minutes = round(duration_seconds / 60, 2)
                lecture.status           = LectureStatus.COMPLETED
                db.commit()

                calculate_attendance(lecture.id, duration_seconds, db)
                print(f"✅ Auto-stopped lecture: {lecture.subject}")

    except Exception as e:
        print(f"Scheduler check error: {e}")
    finally:
        db.close()
