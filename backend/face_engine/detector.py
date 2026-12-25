"""
detector.py — Lightweight face detection for laptop CPU
Uses smaller detection size (320x320) to prevent freezing.
"""
import cv2
import numpy as np
from typing import List, Dict, Any

_app = None

def _get_insightface_app():
    global _app
    if _app is None:
        import insightface
        from insightface.app import FaceAnalysis
        print("⏳ Loading InsightFace model...")
        _app = FaceAnalysis(
            name      = "buffalo_l",
            providers = ["CPUExecutionProvider"]
        )
        # Use 320x320 instead of 640x640 — 4x faster on CPU, still accurate
        _app.prepare(ctx_id=0, det_size=(320, 320))
        print("✅ InsightFace model loaded")
    return _app

def apply_clahe(frame: np.ndarray) -> np.ndarray:
    lab     = cv2.cvtColor(frame, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    clahe   = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    l_clahe = clahe.apply(l)
    return cv2.cvtColor(cv2.merge((l_clahe, a, b)), cv2.COLOR_LAB2BGR)

def detect_faces(frame: np.ndarray, apply_preprocessing: bool = True) -> List[Dict[str, Any]]:
    if frame is None or frame.size == 0:
        return []

    # Resize frame to smaller size before detection — much faster
    h, w    = frame.shape[:2]
    scale   = min(480 / w, 360 / h)
    small   = cv2.resize(frame, (int(w * scale), int(h * scale)))

    processed = apply_clahe(small) if apply_preprocessing else small

    app   = _get_insightface_app()
    faces = app.get(processed)

    if not faces:
        return []

    results = []
    for face in faces:
        if face.det_score < 0.5:
            continue

        # Scale bbox back to original frame size
        bbox = face.bbox.astype(int)
        x1   = max(0, int(bbox[0] / scale))
        y1   = max(0, int(bbox[1] / scale))
        x2   = min(w, int(bbox[2] / scale))
        y2   = min(h, int(bbox[3] / scale))

        if (x2 - x1) < 30 or (y2 - y1) < 30:
            continue

        results.append({
            "bbox"     : [x1, y1, x2, y2],
            "embedding": face.embedding,
            "score"    : float(face.det_score),
            "face_img" : frame[y1:y2, x1:x2]
        })

    return results

def draw_detections(frame: np.ndarray, detections: List[Dict], labels: Dict[int, str] = None) -> np.ndarray:
    annotated = frame.copy()
    labels    = labels or {}

    for i, det in enumerate(detections):
        x1, y1, x2, y2 = det["bbox"]
        name            = labels.get(i, "Detecting...")
        score           = det.get("score", 0.9)

        color = (0, 0, 220) if name == "Unknown" else (0, 165, 255) if name == "Detecting..." else (0, 210, 0)

        cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 2)
        label = f"{name} ({score:.2f})"
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 1)
        cv2.rectangle(annotated, (x1, y1 - th - 10), (x1 + tw + 6, y1), color, -1)
        cv2.putText(annotated, label, (x1 + 3, y1 - 5),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1, cv2.LINE_AA)

    cv2.putText(annotated, f"Faces: {len(detections)}", (10, 25),
                cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 255, 255), 2, cv2.LINE_AA)
    return annotated
