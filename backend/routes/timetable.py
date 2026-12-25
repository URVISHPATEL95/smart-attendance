from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional, List
from pydantic import BaseModel

from backend.database import get_db
from backend.models.timetable import Timetable

router     = APIRouter(prefix="/timetable", tags=["Timetable"])
VALID_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]


class TimetableCreate(BaseModel):
    subject    : str
    teacher    : str
    branches   : List[str]        # ["Computer Engineering", "Information Technology"]
    year       : str
    day        : str
    start_time : str
    end_time   : str
    classroom  : str = ''

class TimetableUpdate(BaseModel):
    subject    : Optional[str]       = None
    teacher    : Optional[str]       = None
    branches   : Optional[List[str]] = None
    day        : Optional[str]       = None
    start_time : Optional[str]       = None
    end_time   : Optional[str]       = None
    is_active  : Optional[bool]      = None
    classroom  : Optional[str]       = None


def branches_overlap(branches_a: List[str], branches_b: List[str]) -> bool:
    """Check if two branch lists share any common branch."""
    return bool(set(branches_a) & set(branches_b))


def parse_branches(branch_str: str) -> List[str]:
    """Parse comma-separated branch string to list."""
    return [b.strip() for b in branch_str.split(',') if b.strip()]


def format_branches(branches: List[str]) -> str:
    """Format branch list to comma-separated string for DB storage."""
    return ', '.join(branches)


@router.get("/", summary="Get full weekly timetable")
def get_timetable(
    branch    : Optional[str]  = None,
    year      : Optional[str]  = None,
    day       : Optional[str]  = None,
    is_active : Optional[bool] = None,
    db        : Session        = Depends(get_db)
):
    query = db.query(Timetable)
    if year:               query = query.filter(Timetable.year      == year)
    if day:                query = query.filter(Timetable.day       == day)
    if is_active is not None: query = query.filter(Timetable.is_active == is_active)

    slots  = query.all()

    # Filter by branch — check if requested branch is in the slot's branch list
    if branch:
        slots = [s for s in slots if branch in parse_branches(s.branch)]

    weekly = {d: [] for d in VALID_DAYS}
    for slot in slots:
        if slot.day in weekly:
            branches = parse_branches(slot.branch)
            weekly[slot.day].append({
                "id"        : slot.id,
                "subject"   : slot.subject,
                "teacher"   : slot.teacher,
                "branch"    : slot.branch,          # raw string e.g. "CE, IT"
                "branches"  : branches,             # list e.g. ["CE", "IT"]
                "year"      : slot.year,
                "classroom" : slot.classroom or '',
                "start_time": slot.start_time,
                "end_time"  : slot.end_time,
                "is_active" : slot.is_active,
                "is_combined": len(branches) > 1    # flag for UI
            })

    return {"weekly_timetable": weekly, "total_slots": len(slots)}


@router.get("/{slot_id}", summary="Get a single timetable slot")
def get_slot(slot_id: int, db: Session = Depends(get_db)):
    slot = db.query(Timetable).filter(Timetable.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    return slot


@router.post("/", summary="Add a new timetable slot")
def create_slot(data: TimetableCreate, db: Session = Depends(get_db)):
    if not data.branches:
        raise HTTPException(status_code=400, detail="At least one branch is required")
    if data.day not in VALID_DAYS:
        raise HTTPException(status_code=400, detail=f"Invalid day. Choose from: {VALID_DAYS}")

    all_slots = db.query(Timetable).filter(
        Timetable.day        == data.day,
        Timetable.year       == data.year,
        Timetable.is_active  == True,
        Timetable.start_time <  data.end_time,
        Timetable.end_time   >  data.start_time
    ).all()

    # Branch clash — only if branches overlap
    for existing in all_slots:
        existing_branches = parse_branches(existing.branch)
        if branches_overlap(data.branches, existing_branches):
            overlap = set(data.branches) & set(existing_branches)
            raise HTTPException(
                status_code=400,
                detail=f"Time clash for {', '.join(overlap)}: '{existing.subject}' already at {existing.start_time}–{existing.end_time}"
            )

    # Classroom clash — any branch combination can't share a room
    if data.classroom and data.classroom.strip():
        room_clash = db.query(Timetable).filter(
            Timetable.day        == data.day,
            Timetable.classroom  == data.classroom.strip(),
            Timetable.is_active  == True,
            Timetable.start_time <  data.end_time,
            Timetable.end_time   >  data.start_time
        ).first()
        if room_clash:
            raise HTTPException(
                status_code=400,
                detail=f"Classroom '{data.classroom}' already booked at {room_clash.start_time}–{room_clash.end_time} for {room_clash.branch} ({room_clash.subject})"
            )

    slot = Timetable(
        subject    = data.subject,
        teacher    = data.teacher,
        branch     = format_branches(data.branches),
        year       = data.year,
        day        = data.day,
        start_time = data.start_time,
        end_time   = data.end_time,
        classroom  = data.classroom.strip() if data.classroom else ''
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)
    return {"message": "Timetable slot added", "slot": slot}


@router.put("/{slot_id}", summary="Update a timetable slot")
def update_slot(slot_id: int, data: TimetableUpdate, db: Session = Depends(get_db)):
    slot = db.query(Timetable).filter(Timetable.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")

    new_branches  = data.branches  if data.branches  is not None else parse_branches(slot.branch)
    new_day       = data.day       if data.day       is not None else slot.day
    new_start     = data.start_time if data.start_time is not None else slot.start_time
    new_end       = data.end_time  if data.end_time  is not None else slot.end_time
    new_classroom = data.classroom if data.classroom is not None else slot.classroom

    # Branch clash check (excluding self)
    all_slots = db.query(Timetable).filter(
        Timetable.id         != slot_id,
        Timetable.day        == new_day,
        Timetable.year       == slot.year,
        Timetable.is_active  == True,
        Timetable.start_time <  new_end,
        Timetable.end_time   >  new_start
    ).all()

    for existing in all_slots:
        existing_branches = parse_branches(existing.branch)
        if branches_overlap(new_branches, existing_branches):
            overlap = set(new_branches) & set(existing_branches)
            raise HTTPException(
                status_code=400,
                detail=f"Time clash for {', '.join(overlap)}: '{existing.subject}' at {existing.start_time}–{existing.end_time}"
            )

    # Classroom clash check (excluding self)
    if new_classroom and new_classroom.strip():
        room_clash = db.query(Timetable).filter(
            Timetable.id         != slot_id,
            Timetable.day        == new_day,
            Timetable.classroom  == new_classroom.strip(),
            Timetable.is_active  == True,
            Timetable.start_time <  new_end,
            Timetable.end_time   >  new_start
        ).first()
        if room_clash:
            raise HTTPException(
                status_code=400,
                detail=f"Classroom '{new_classroom}' already booked at {room_clash.start_time}–{room_clash.end_time} ({room_clash.subject})"
            )

    if data.subject    is not None: slot.subject    = data.subject
    if data.teacher    is not None: slot.teacher    = data.teacher
    if data.branches   is not None: slot.branch     = format_branches(data.branches)
    if data.day        is not None: slot.day        = data.day
    if data.start_time is not None: slot.start_time = data.start_time
    if data.end_time   is not None: slot.end_time   = data.end_time
    if data.classroom  is not None: slot.classroom  = data.classroom
    if data.is_active  is not None: slot.is_active  = data.is_active

    db.commit()
    db.refresh(slot)
    return {"message": "Slot updated", "slot": slot}


@router.delete("/{slot_id}", summary="Delete a single slot")
def delete_slot(slot_id: int, db: Session = Depends(get_db)):
    slot = db.query(Timetable).filter(Timetable.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    db.delete(slot)
    db.commit()
    return {"message": f"Slot '{slot.subject}' deleted"}


@router.delete("/day/{day}", summary="Delete all slots for a day")
def delete_day_slots(day: str, db: Session = Depends(get_db)):
    if day not in VALID_DAYS:
        raise HTTPException(status_code=400, detail=f"Invalid day")
    deleted = db.query(Timetable).filter(Timetable.day == day).delete()
    db.commit()
    return {"message": f"Deleted {deleted} slot(s) for {day}"}


@router.patch("/{slot_id}/toggle", summary="Enable or disable a slot")
def toggle_slot(slot_id: int, db: Session = Depends(get_db)):
    slot = db.query(Timetable).filter(Timetable.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    slot.is_active = not slot.is_active
    db.commit()
    return {"message": f"Slot {'activated' if slot.is_active else 'deactivated'}", "is_active": slot.is_active}
