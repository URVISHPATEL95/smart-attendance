from sqlalchemy import Column, Integer, String, DateTime, func
from backend.database import Base

class Student(Base):
    __tablename__ = "students"

    id             = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name           = Column(String(100), nullable=False)
    roll_no        = Column(String(50), unique=True, nullable=False, index=True)
    branch         = Column(String(100), nullable=False)
    year           = Column(String(50), nullable=False)       # e.g. "3rd Year, Sem 5"
    embedding_path = Column(String(255), nullable=True)       # path to .npy face embedding file
    created_at     = Column(DateTime, default=func.now())

    def __repr__(self):
        return f"<Student {self.roll_no} - {self.name}>"
