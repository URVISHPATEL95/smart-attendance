from sqlalchemy import Column, Integer, String, Boolean, Time, func, DateTime
from backend.database import Base

class Timetable(Base):
    __tablename__ = "timetable"

    id         = Column(Integer, primary_key=True, index=True, autoincrement=True)
    subject    = Column(String(100), nullable=False)
    teacher    = Column(String(100), nullable=False)
    branch     = Column(String(100), nullable=False)
    year       = Column(String(50), nullable=False)          # e.g. "3rd Year, Sem 5"
    day        = Column(String(20), nullable=False)          # Monday, Tuesday, etc.
    start_time = Column(String(10), nullable=False)          # "09:00" stored as string HH:MM
    end_time   = Column(String(10), nullable=False)          # "10:00"
    classroom  = Column(String(50), nullable=True)           # e.g. "Room 301"
    is_active  = Column(Boolean, default=True)               # can disable without deleting
    created_at = Column(DateTime, default=func.now())

    def __repr__(self):
        return f"<Timetable {self.day} {self.start_time} - {self.subject}>"
