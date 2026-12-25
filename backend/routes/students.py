from backend.utils.attendance_logic import student_stats
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
from pydantic import BaseModel
import os, shutil

from backend.database import get_db
from backend.models.student import Student
from backend.models.attendance import Attendance

router = APIRouter(prefix="/students", tags=["Students"])

# ─────────────────────────────────────────────
# Pydantic Schemas
# ─────────────────────────────────────────────

class StudentCreate(BaseModel):
    name    : str
    roll_no : str
    branch  : str
    year    : str

class StudentUpdate(BaseModel):
    name   : Optional[str]
    branch : Optional[str]
    year   : Optional[str]

class StudentResponse(BaseModel):
    id             : int
    name           : str
    roll_no        : str
    branch         : str
    year           : str
    embedding_path : Optional[str]
    created_at     : str
    avg_attendance : Optional[float] = None   # calculated field

    class Config:
        from_attributes = True


# ─────────────────────────────────────────────
# Routes
# ─────────────────────────────────────────────

@router.get("/", summary="Get all students with optional attendance % filter")
def get_all_students(
    min_percentage : Optional[float] = None,   # e.g. 0
    max_percentage : Optional[float] = None,   # e.g. 75
    branch         : Optional[str]   = None,
    year           : Optional[str]   = None,
    db             : Session = Depends(get_db)
):
    """
    Returns all students.
    Optional filters:
    - min_percentage / max_percentage  → filter by average attendance %
    - branch                           → filter by branch
    - year                             → filter by year
    """
    students = db.query(Student)

    if branch:
        students = students.filter(Student.branch == branch)
    if year:
        students = students.filter(Student.year == year)

    students = students.all()

    # Attach average attendance percentage to each student
    result = []
    for s in students:
        _, _, avg = student_stats(s, db)

        # Apply percentage filter
        if min_percentage is not None and avg < min_percentage:
            continue
        if max_percentage is not None and avg > max_percentage:
            continue

        result.append({
            "id"             : s.id,
            "name"           : s.name,
            "roll_no"        : s.roll_no,
            "branch"         : s.branch,
            "year"           : s.year,
            "embedding_path" : s.embedding_path,
            "created_at"     : str(s.created_at),
            "avg_attendance" : avg,
            "has_embedding"  : s.embedding_path is not None
        })

    return result


@router.get("/{student_id}", summary="Get single student by ID")
def get_student(student_id: int, db: Session = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return student


@router.post("/", summary="Register a new student")
def create_student(data: StudentCreate, db: Session = Depends(get_db)):
    # Check if roll number already exists
    existing = db.query(Student).filter(Student.roll_no == data.roll_no).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Roll number {data.roll_no} already registered")

    student = Student(
        name    = data.name,
        roll_no = data.roll_no,
        branch  = data.branch,
        year    = data.year
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    return {"message": "Student registered successfully", "student_id": student.id, "student": student}


@router.put("/{student_id}", summary="Update student details")
def update_student(student_id: int, data: StudentUpdate, db: Session = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    if data.name:   student.name   = data.name
    if data.branch: student.branch = data.branch
    if data.year:   student.year   = data.year

    db.commit()
    db.refresh(student)
    return {"message": "Student updated successfully", "student": student}


@router.delete("/{student_id}", summary="Delete a student")
def delete_student(student_id: int, db: Session = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Delete embedding file if exists
    if student.embedding_path and os.path.exists(student.embedding_path):
        os.remove(student.embedding_path)

    # Delete attendance records
    db.query(Attendance).filter(Attendance.student_id == student_id).delete()

    db.delete(student)
    db.commit()
    return {"message": f"Student {student.name} deleted successfully"}


@router.post("/{student_id}/upload-photos", summary="Upload face photos and generate embedding")
async def upload_photos(
    student_id : int,
    files      : List[UploadFile] = File(...),
    db         : Session = Depends(get_db)
):
    """
    Accepts 5-10 face photos, passes them to the face engine
    to generate and store a face embedding (.npy file).
    """
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    if len(files) < 5:
        raise HTTPException(status_code=400, detail="Please upload at least 5 photos for accuracy")

    # Save uploaded photos temporarily
    BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    temp_dir = os.path.join(BASE_DIR, "face_engine", "temp", str(student_id))
    os.makedirs(temp_dir, exist_ok=True)

    saved_paths = []
    for i, file in enumerate(files):
        path = os.path.join(temp_dir, f"photo_{i}.jpg")
        with open(path, "wb") as f:
            shutil.copyfileobj(file.file, f)
        saved_paths.append(path)

    # Generate embedding via face engine
    try:
        from backend.face_engine.recognizer import generate_embedding
        embedding_path = generate_embedding(student_id, student.roll_no, saved_paths)

        student.embedding_path = embedding_path
        db.commit()

        # Cleanup temp photos
        shutil.rmtree(temp_dir)

        return {
            "message"        : "Face embedding generated successfully",
            "embedding_path" : embedding_path,
            "photos_used"    : len(saved_paths)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Embedding generation failed: {str(e)}")


@router.get("/{student_id}/attendance", summary="Get full attendance history of a student")
def get_student_attendance(student_id: int, db: Session = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    records = db.query(Attendance).filter(Attendance.student_id == student_id).all()
    total, present, percent = student_stats(student, db)

    return {
        "student"         : student,
        "total_lectures"  : total,
        "present"         : present,
        "absent"          : total - present,
        "overall_percent" : percent,
        "records"         : records
    }
