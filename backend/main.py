from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
import asyncio

from backend.database import init_db
from backend.utils.auth import router as auth_router, is_logged_in, FRONTEND_ORIGIN
from backend.routes import students, lectures, timetable, reports
from backend.camera.stream import router as camera_router
from backend.utils.scheduler import timetable_scheduler

app = FastAPI(
    title       = "Smart Attendance System",
    description = "Face recognition based automatic attendance system",
    version     = "1.0.0"
)

@app.middleware("http")
async def require_login(request: Request, call_next):
    public = request.url.path in ("/", "/health", "/auth/login")
    if request.method != "OPTIONS" and not public and not is_logged_in(request.cookies):
        return JSONResponse(status_code=401, content={"detail": "Login required"})
    return await call_next(request)

# Added last so that 401 responses also carry CORS headers
app.add_middleware(
    CORSMiddleware,
    allow_origins     = [FRONTEND_ORIGIN],
    allow_credentials = True,
    allow_methods     = ["*"],
    allow_headers     = ["*"],
)

app.include_router(auth_router)
app.include_router(students.router)
app.include_router(lectures.router)
app.include_router(timetable.router)
app.include_router(reports.router)
app.include_router(camera_router)

@app.on_event("startup")
async def startup_event():
    init_db()
    print("🚀 Smart Attendance System backend started")
    print("📖 API Docs  → http://localhost:8000/docs")
    print("📷 Camera WS → ws://localhost:8000/camera/ws")
    asyncio.create_task(timetable_scheduler())
    print("⏰ Timetable scheduler running")

@app.on_event("shutdown")
async def shutdown_event():
    from backend.camera.stream import camera_manager
    camera_manager.close()
    print("🛑 Smart Attendance System backend stopped")

@app.get("/", tags=["Health"])
def root():
    return {"status": "running", "app": "Smart Attendance System", "version": "1.0.0"}

@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "healthy", "database": "connected"}

@app.get("/engine/status", tags=["Face Engine"])
def engine_status():
    from backend.face_engine.engine     import get_engine_status
    from backend.face_engine.recognizer import get_cache_info
    return {"engine": get_engine_status(), "cache": get_cache_info()}