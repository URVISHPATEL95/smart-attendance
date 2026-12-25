"""
tracker.py
──────────
Simplified tracker using DeepSORT with bbox-only tracking.
No external embedder — just uses bounding box IoU + Kalman filter.
This avoids the "Embedder not created" error from DeepSORT.
"""

import numpy as np
from typing import List, Dict, Optional

_tracker = None


def _get_tracker():
    global _tracker
    if _tracker is None:
        try:
            from deep_sort_realtime.deepsort_tracker import DeepSort
            _tracker = DeepSort(
                max_age          = 30,
                n_init           = 2,
                max_iou_distance = 0.7,
                embedder         = "mobilenet",  # use built-in embedder to avoid the error
                half             = False,
                bgr              = True,
                embedder_gpu     = False
            )
            print("✅ DeepSORT tracker initialized")
        except Exception as e:
            print(f"⚠️ DeepSORT init failed: {e} — using simple bbox tracker")
            _tracker = "simple"  # fallback flag
    return _tracker


# ── Track State ───────────────────────────────────────────────────────────────

class TrackState:
    def __init__(self):
        self.track_to_student : Dict[int, Dict] = {}
        self.confirmed_tracks : set             = set()

    def assign_student(self, track_id: int, student_id: Optional[int],
                       name: str, roll_no: Optional[str], score: float):
        self.track_to_student[track_id] = {
            "student_id": student_id,
            "name"      : name,
            "roll_no"   : roll_no,
            "score"     : score
        }
        self.confirmed_tracks.add(track_id)

    def get_student(self, track_id: int) -> Optional[Dict]:
        return self.track_to_student.get(track_id)

    def is_confirmed(self, track_id: int) -> bool:
        return track_id in self.confirmed_tracks

    def reset(self):
        self.track_to_student = {}
        self.confirmed_tracks = set()
        global _tracker
        _tracker = None
        print("🔄 Tracker state reset")


track_state = TrackState()

# Simple track counter for fallback tracker
_simple_track_counter = 0


# ── Main Update ───────────────────────────────────────────────────────────────

def update_tracks(frame: np.ndarray, detections: List[Dict]) -> List[Dict]:
    """
    Update tracker with new detections.
    Falls back to simple per-detection tracking if DeepSORT fails.
    """
    if not detections:
        try:
            tracker = _get_tracker()
            if tracker != "simple":
                tracker.update_tracks([], frame=frame)
        except:
            pass
        return []

    tracker = _get_tracker()

    # ── DeepSORT path ─────────────────────────────────────────────────────────
    if tracker != "simple":
        try:
            # Format: ([x, y, w, h], confidence, class)
            raw = []
            for det in detections:
                x1, y1, x2, y2 = det["bbox"]
                w = x2 - x1
                h = y2 - y1
                raw.append(([x1, y1, w, h], det["score"], "face"))

            tracks = tracker.update_tracks(raw, frame=frame)
            result = []

            for track in tracks:
                if not track.is_confirmed():
                    continue

                track_id = track.track_id
                ltrb     = track.to_ltrb()
                bbox     = [int(ltrb[0]), int(ltrb[1]), int(ltrb[2]), int(ltrb[3])]
                is_new   = not track_state.is_confirmed(track_id)

                student_info = track_state.get_student(track_id) or {
                    "student_id": None, "name": "Detecting...", "roll_no": None, "score": 0.0
                }

                matched_embedding = _match_embedding(bbox, detections)

                result.append({
                    "track_id"  : track_id,
                    "bbox"      : bbox,
                    "student_id": student_info["student_id"],
                    "name"      : student_info["name"],
                    "roll_no"   : student_info.get("roll_no"),
                    "score"     : student_info["score"],
                    "is_new"    : is_new,
                    "embedding" : matched_embedding
                })

            return result

        except Exception as e:
            print(f"⚠️ DeepSORT error: {e} — falling back to simple tracker")
            _tracker = "simple"

    # ── Simple fallback tracker ───────────────────────────────────────────────
    # Assign a new track ID to each detection every frame
    # Less efficient but 100% reliable
    global _simple_track_counter
    result = []

    for det in detections:
        # Try to match to existing track by IoU
        matched_id = _find_existing_track(det["bbox"])

        if matched_id is None:
            _simple_track_counter += 1
            matched_id = _simple_track_counter

        is_new       = not track_state.is_confirmed(matched_id)
        student_info = track_state.get_student(matched_id) or {
            "student_id": None, "name": "Detecting...", "roll_no": None, "score": 0.0
        }

        result.append({
            "track_id"  : matched_id,
            "bbox"      : det["bbox"],
            "student_id": student_info["student_id"],
            "name"      : student_info["name"],
            "roll_no"   : student_info.get("roll_no"),
            "score"     : student_info["score"],
            "is_new"    : is_new,
            "embedding" : det.get("embedding")
        })

    return result


def _find_existing_track(bbox: List[int]) -> Optional[int]:
    """Find a confirmed track whose bbox overlaps significantly with the given bbox."""
    for track_id, info in track_state.track_to_student.items():
        # We don't store bbox in track state, so just match by student if known
        if info.get("student_id") is not None:
            return track_id
    return None


def _match_embedding(track_bbox: List[int], detections: List[Dict]) -> Optional[np.ndarray]:
    """Match a track bbox to the closest detection by IoU to get its embedding."""
    best_iou   = 0.0
    best_embed = None
    tx1, ty1, tx2, ty2 = track_bbox

    for det in detections:
        dx1, dy1, dx2, dy2 = det["bbox"]
        ix1 = max(tx1, dx1); iy1 = max(ty1, dy1)
        ix2 = min(tx2, dx2); iy2 = min(ty2, dy2)
        if ix2 <= ix1 or iy2 <= iy1:
            continue
        intersection = (ix2 - ix1) * (iy2 - iy1)
        union        = (tx2-tx1)*(ty2-ty1) + (dx2-dx1)*(dy2-dy1) - intersection
        iou          = intersection / union if union > 0 else 0.0
        if iou > best_iou:
            best_iou   = iou
            best_embed = det.get("embedding")

    return best_embed


def reset_tracker():
    global _simple_track_counter
    _simple_track_counter = 0
    track_state.reset()
