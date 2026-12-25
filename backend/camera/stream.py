"""
stream.py - Queue-based architecture
─────────────────────────────────────
Camera streaming and face detection run in COMPLETELY SEPARATE threads.
WebSocket ALWAYS streams at ~10 FPS regardless of how slow detection is.

Architecture:
  Thread 1 (camera_thread)    → reads frames continuously → puts in frame_queue
  Thread 2 (detection_thread) → grabs latest frame → runs InsightFace → stores result
  Async WebSocket loop         → reads from frame_queue → sends to browser
"""

import cv2
import asyncio
import base64
import json
import numpy as np
import threading
import queue
import time
from datetime import datetime
from typing import Optional
from fastapi import WebSocket, WebSocketDisconnect, APIRouter
from fastapi.responses import JSONResponse
from backend.utils.auth import is_logged_in, FRONTEND_ORIGIN

router = APIRouter(prefix="/camera", tags=["Camera"])

# ── Shared State ──────────────────────────────────────────────────────────────

class SharedState:
    def __init__(self):
        self.latest_frame        = None      # most recent camera frame
        self.latest_result       = None      # most recent detection result
        self.frame_lock          = threading.Lock()
        self.result_lock         = threading.Lock()
        self.detecting           = False
        self.lecture_mode        = False
        self.lecture_id          = None
        self.db                  = None
        self.stop_detection      = threading.Event()

shared = SharedState()

# ── Camera Manager ─────────────────────────────────────────────────────────────

class CameraManager:
    def __init__(self):
        self.cap          : Optional[cv2.VideoCapture] = None
        self.is_open      : bool = False
        self.camera_index : int  = 0
        self.active_connections : list = []

    def open(self) -> bool:
        if self.cap and self.cap.isOpened():
            return True

        for index, label in [(1, "External webcam"), (2, "External webcam 2"), (0, "Built-in camera")]:
            print(f"📷 Trying {label} (index {index})...")
            cap = cv2.VideoCapture(index)
            if cap.isOpened():
                ret, frame = cap.read()
                if ret and frame is not None:
                    self.cap          = cap
                    self.camera_index = index
                    self.is_open      = True
                    cap.set(cv2.CAP_PROP_FRAME_WIDTH,  640)
                    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
                    cap.set(cv2.CAP_PROP_FPS, 30)
                    print(f"✅ Using {label}")
                    return True
                cap.release()

        self.is_open = False
        print("❌ No camera found")
        return False

    def read_frame(self):
        if not self.is_open or not self.cap:
            return None
        ret, frame = self.cap.read()
        return frame if ret else None

    def close(self):
        if self.cap:
            self.cap.release()
            self.cap     = None
            self.is_open = False

camera_manager = CameraManager()


# ── Detection Thread ───────────────────────────────────────────────────────────

def detection_worker():
    """
    Runs in a background thread.
    Continuously grabs the latest frame and runs InsightFace on it.
    Stores result in shared.latest_result.
    Never affects the camera stream — completely independent.
    """
    print("🔍 Detection thread started")

    while not shared.stop_detection.is_set():
        if not shared.lecture_mode or shared.db is None:
            time.sleep(0.5)
            continue

        # Grab latest frame
        with shared.frame_lock:
            frame = shared.latest_frame.copy() if shared.latest_frame is not None else None

        if frame is None:
            time.sleep(0.1)
            continue

        # Run face engine (can take 1-3 seconds — doesn't matter, stream is independent)
        try:
            from backend.face_engine.engine import process_frame
            result = process_frame(frame, shared.db)

            with shared.result_lock:
                shared.latest_result = result

        except Exception as e:
            print(f"⚠️ Detection error: {e}")

        # Wait 2 seconds before next detection
        time.sleep(2.0)

    print("🔍 Detection thread stopped")


# Detection thread instance
_detection_thread = None

def start_detection_thread():
    global _detection_thread
    shared.stop_detection.clear()
    if _detection_thread is None or not _detection_thread.is_alive():
        _detection_thread = threading.Thread(target=detection_worker, daemon=True)
        _detection_thread.start()

def stop_detection_thread():
    shared.stop_detection.set()


# ── Utilities ──────────────────────────────────────────────────────────────────

def encode_frame(frame: np.ndarray, quality: int = 65) -> str:
    _, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, quality])
    return base64.b64encode(buf).decode("utf-8")


def get_annotated_frame(frame: np.ndarray) -> np.ndarray:
    """
    Overlay last known detection boxes on current frame.
    Called every frame — uses cached results, never runs ML.
    """
    with shared.result_lock:
        result = shared.latest_result

    if result is None or not result.get("detections"):
        return frame

    annotated = frame.copy()
    for det in result["detections"]:
        x1, y1, x2, y2 = det["bbox"]
        name  = det.get("name", "")
        score = det.get("score", 0)
        color = (0, 210, 0) if det.get("student_id") else (0, 0, 220)

        cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 2)
        label = f"{name} ({score:.2f})"
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 1)
        cv2.rectangle(annotated, (x1, y1 - th - 10), (x1 + tw + 6, y1), color, -1)
        cv2.putText(annotated, label, (x1 + 3, y1 - 5),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1, cv2.LINE_AA)

    # Info overlay at bottom
    h, w = annotated.shape[:2]
    students = len(result.get("active_students", {}))
    cv2.putText(annotated,
                f"LIVE | {datetime.now().strftime('%H:%M:%S')} | Students: {students}",
                (10, h - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (200, 200, 200), 1)
    return annotated


# ── REST Endpoints ─────────────────────────────────────────────────────────────

@router.get("/status")
def camera_status():
    camera_manager.open()
    return {
        "available"   : camera_manager.is_open,
        "camera_index": camera_manager.camera_index,
        "camera_type" : "External" if camera_manager.camera_index > 0 else "Built-in"
    }


@router.post("/snapshot")
async def capture_snapshot():
    import os, uuid
    if not camera_manager.open():
        return JSONResponse(status_code=503, content={"error": "No camera"})
    for _ in range(5):
        camera_manager.read_frame()
    frame = camera_manager.read_frame()
    if frame is None:
        return JSONResponse(status_code=500, content={"error": "Capture failed"})
    temp_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "face_engine", "temp")
    os.makedirs(temp_dir, exist_ok=True)
    path = os.path.join(temp_dir, f"snap_{uuid.uuid4().hex[:8]}.jpg")
    cv2.imwrite(path, frame)
    return {"success": True, "filepath": path, "preview_b64": encode_frame(frame, 90)}


# ── WebSocket ─────────────────────────────────────────────────────────────────

@router.websocket("/ws")
async def websocket_stream(websocket: WebSocket):
    if (websocket.headers.get("origin") != FRONTEND_ORIGIN
            or not is_logged_in(websocket.cookies)):
        await websocket.close(code=1008)
        return
    await websocket.accept()
    camera_manager.active_connections.append(websocket)
    print("🔌 WebSocket connected")

    loop = asyncio.get_event_loop()

    try:
        if not camera_manager.open():
            await websocket.send_text(json.dumps({"type": "error", "message": "No camera found"}))
            return

        await websocket.send_text(json.dumps({
            "type"       : "camera_info",
            "camera_type": "External" if camera_manager.camera_index > 0 else "Built-in"
        }))

        # Start background detection thread
        start_detection_thread()

        send_every  = 3    # send a frame to browser every 3 iterations
        counter     = 0
        SLEEP       = 0.033  # ~30 FPS loop

        while True:
            # ── Check for messages ────────────────────────────────────────────
            try:
                msg    = await asyncio.wait_for(websocket.receive_text(), timeout=0.001)
                data   = json.loads(msg)
                action = data.get("action")

                if action == "start_lecture":
                    lecture_id = data.get("lecture_id")
                    from backend.database import SessionLocal
                    from backend.face_engine.engine import start_engine
                    shared.db         = SessionLocal()
                    shared.lecture_id = lecture_id
                    start_engine(lecture_id, shared.db)
                    shared.lecture_mode   = True
                    shared.latest_result  = None
                    await websocket.send_text(json.dumps({
                        "type": "status", "message": f"Lecture {lecture_id} started"
                    }))

                elif action == "stop_lecture":
                    shared.lecture_mode  = False
                    shared.latest_result = None
                    from backend.face_engine.engine import stop_engine
                    stop_engine()
                    if shared.db:
                        shared.db.close()
                        shared.db = None

                elif action == "stop":
                    break

            except asyncio.TimeoutError:
                pass

            # ── Read frame ────────────────────────────────────────────────────
            frame = await loop.run_in_executor(None, camera_manager.read_frame)
            if frame is None:
                await asyncio.sleep(SLEEP)
                continue

            # Store latest frame for detection thread
            with shared.frame_lock:
                shared.latest_frame = frame.copy()

            counter += 1
            if counter % send_every != 0:
                await asyncio.sleep(0.01)
                continue

            # ── Encode and send frame ─────────────────────────────────────────
            if shared.lecture_mode:
                # Overlay last known detections (no ML — instant)
                display = await loop.run_in_executor(None, lambda f=frame: get_annotated_frame(f))
            else:
                display = frame

            encoded = await loop.run_in_executor(None, lambda f=display: encode_frame(f, 65))

            # Build message
            msg_data = {
                "type"     : "frame",
                "frame"    : encoded,
                "mode"     : "lecture" if shared.lecture_mode else "preview",
                "timestamp": datetime.now().strftime("%H:%M:%S")
            }

            # Add detection info if available
            with shared.result_lock:
                result = shared.latest_result
            if result and shared.lecture_mode:
                msg_data["detections"]      = result.get("detections", [])
                msg_data["active_students"] = result.get("active_students", {})
                msg_data["frame_number"]    = result.get("frame_number", 0)

            await websocket.send_text(json.dumps(msg_data))
            await asyncio.sleep(SLEEP)

    except WebSocketDisconnect:
        print("🔌 Disconnected")
    except Exception as e:
        print(f"❌ WebSocket error: {e}")
    finally:
        shared.lecture_mode = False
        if websocket in camera_manager.active_connections:
            camera_manager.active_connections.remove(websocket)
        if shared.db:
            shared.db.close()
            shared.db = None
        print(f"🔌 Cleaned up")
