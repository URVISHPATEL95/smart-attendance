from sqlalchemy import Column, Integer, String, DateTime, Float, Enum, func
import enum
from backend.database import Base

class LectureStatus(str, enum.Enum):
    SCHEDULED  = "scheduled"   # created from timetable, not yet started
    ONGOING    = "ongoing"     # currently running
    COMPLETED  = "completed"   # ended, attendance calculated
    CANCELLED  = "cancelled"   # cancelled before starting

class LectureMode(str, enum.Enum):
    MANUAL     = "manual"      # started manually via Start button
    AUTO       = "auto"        # auto-started from timetable

class Lecture(Base):
    __tablename__ = "lectures"

    id               = Column(Integer, primary_key=True, index=True, autoincrement=True)
    subject          = Column(String(100), nullable=False)
    teacher          = Column(String(100), nullable=False)
    branch           = Column(String(100), nullable=False)
    year             = Column(String(50), nullable=False)
    mode             = Column(String(20), default=LectureMode.MANUAL)   # manual or auto
    status           = Column(String(20), default=LectureStatus.ONGOING)
    start_time       = Column(DateTime, default=func.now())
    end_time         = Column(DateTime, nullable=True)
    duration_minutes = Column(Float, nullable=True)   # filled on stop
    classroom        = Column(String(50), nullable=True)   # e.g. "Room 301"
    timetable_id     = Column(Integer, nullable=True)  # FK reference if auto-started

    def __repr__(self):
        return f"<Lecture {self.subject} - {self.status}>"
