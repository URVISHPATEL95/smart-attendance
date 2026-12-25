"""
engine.py — Simplified orchestrator without DeepSORT
Runs face detection + recognition every N seconds.
Keeps camera stream smooth by separating detection from streaming.
"""
import cv2
import numpy as np
from datetime import datetime
from typing import Optional, Dict, List

from backend.face_engine.detector   import detect_faces, draw_detections
from backend.face_engine.recognizer import recognize_face, load_all_embeddings, reload_embedding
from backend.utils.attendance_logic import log_detection

# ── Engine State ──────────────────────────────────────────────────────────────

class EngineState:
    def __init__(self):
        self.is_running            : bool             = False
        self.current_lecture_id    : Optional[int]    = None
        self.frame_count           : int              = 0
        self.detected_this_lecture : Dict[int, str]   = {}
        self.last_detections       : List[Dict]       = []  # cached from last detection run
        self.last_labels           : Dict[int, str]   = {}  # cached labels

engine_state = EngineState()


def start_engine(lecture_id: int, db) -> bool:
    global engine_state
    print(f"🚀 Starting face engine for lecture {lecture_id}...")
    count = load_all_embeddings(db)
    if count == 0:
        print("⚠️ No student embeddings found!")

    engine_state.is_running            = True
    engine_state.current_lecture_id   = lecture_id
    engine_state.frame_count          = 0
    engine_state.detected_this_lecture = {}
    engine_state.last_detections      = []
    engine_state.last_labels          = {}
    print(f"✅ Face engine started | Lecture: {lecture_id} | Students: {count}")
    return True


def stop_engine():
    global engine_state
    engine_state.is_running          = False
    engine_state.current_lecture_id  = None
    engine_state.last_detections     = []
    engine_state.last_labels         = {}
    print("🛑 Face engine stopped")


def process_frame(frame: np.ndarray, db) -> Dict:
    """
    Process one frame — detect faces, recognize students, log attendance.
    Returns annotated frame + detection info.
    """
    if not engine_state.is_running or frame is None:
        return {
            "annotated_frame": frame,
            "detections"     : [],
            "active_students": {},
            "frame_number"   : 0
        }

    engine_state.frame_count += 1
    lecture_id = engine_state.current_lecture_id

    # ── Detect faces ──────────────────────────────────────────────────────────
    raw_detections = detect_faces(frame, apply_preprocessing=True)

    frame_detections = []
    label_map        = {}

    for i, det in enumerate(raw_detections):
        embedding  = det.get("embedding")
        student_id = None
        name       = "Unknown"
        roll_no    = None
        score      = 0.0

        # ── Recognize face ────────────────────────────────────────────────────
        if embedding is not None:
            student_id, name, roll_no, score = recognize_face(embedding)

        # ── Log attendance ────────────────────────────────────────────────────
        if student_id and lecture_id:
            log_detection(student_id=student_id, lecture_id=lecture_id, db=db)
            engine_state.detected_this_lecture[student_id] = name

        label_map[i] = name
        frame_detections.append({
            "track_id"  : i,
            "student_id": student_id,
            "name"      : name,
            "roll_no"   : roll_no,
            "score"     : score,
            "bbox"      : det["bbox"]
        })

    # Cache for annotation on non-detection frames
    engine_state.last_detections = frame_detections
    engine_state.last_labels     = label_map

    # ── Annotate frame ────────────────────────────────────────────────────────
    det_format = [{"bbox": d["bbox"], "score": d["score"]} for d in frame_detections]
    annotated  = draw_detections(frame, det_format, label_map)
    _draw_overlay(annotated)

    return {
        "annotated_frame": annotated,
        "detections"     : frame_detections,
        "active_students": dict(engine_state.detected_this_lecture),
        "frame_number"   : engine_state.frame_count
    }


def annotate_only(frame: np.ndarray) -> np.ndarray:
    """
    Annotate a frame using the LAST detection result.
    Used for frames between detection runs — keeps video smooth
    without running the expensive ML model every frame.
    """
    if not engine_state.last_detections:
        return frame

    det_format = [{"bbox": d["bbox"], "score": d["score"]} for d in engine_state.last_detections]
    annotated  = draw_detections(frame, det_format, engine_state.last_labels)
    _draw_overlay(annotated)
    return annotated


def _draw_overlay(frame: np.ndarray):
    h, w = frame.shape[:2]
    overlay = frame.copy()
    cv2.rectangle(overlay, (0, h - 36), (w, h), (20, 20, 20), -1)
    cv2.addWeighted(overlay, 0.7, frame, 0.3, 0, frame)
    now     = datetime.now().strftime("%d-%m-%Y  %H:%M:%S")
    count   = len(engine_state.detected_this_lecture)
    txt     = f"LIVE  |  {now}  |  Students detected: {count}"
    cv2.putText(frame, txt, (10, h - 10),
                cv2.FONT_HERSHEY_SIMPLEX, 0.45, (200, 200, 200), 1, cv2.LINE_AA)


def get_engine_status() -> Dict:
    return {
        "is_running"         : engine_state.is_running,
        "lecture_id"         : engine_state.current_lecture_id,
        "frames_processed"   : engine_state.frame_count,
        "students_detected"  : len(engine_state.detected_this_lecture),
        "detected_student_ids": list(engine_state.detected_this_lecture.keys())
    }


def add_student_to_engine(student_id: int, name: str, roll_no: str, embedding_path: str):
    reload_embedding(student_id, name, roll_no, embedding_path)
    print(f"➕ Added {name} to running face engine")
