from sqlalchemy import Column, Integer, Float, Boolean, DateTime, ForeignKey, func
from backend.database import Base

class Attendance(Base):
    __tablename__ = "attendance"

    id                 = Column(Integer, primary_key=True, index=True, autoincrement=True)
    student_id         = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    lecture_id         = Column(Integer, ForeignKey("lectures.id"), nullable=False, index=True)
    first_seen         = Column(DateTime, nullable=True)    # first time detected in this lecture
    last_seen          = Column(DateTime, nullable=True)    # last time detected in this lecture
    total_seen_seconds = Column(Float, default=0.0)         # cumulative seconds the student was detected
    percentage         = Column(Float, default=0.0)         # (total_seen / lecture_duration) * 100
    is_present         = Column(Boolean, default=False)     # True if percentage >= 70
    created_at         = Column(DateTime, default=func.now())

    def __repr__(self):
        return f"<Attendance student={self.student_id} lecture={self.lecture_id} {self.percentage:.1f}%>"
