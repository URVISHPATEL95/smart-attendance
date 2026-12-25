# Smart Attendance System

Marks classroom attendance from a webcam using face recognition.

**Stack:** React, FastAPI, SQLite, InsightFace, OpenCV

![Dashboard](screenshots/dashboard.png)

## Features
- Enrol students from face photos
- Recognise faces on a live camera feed
- Manual or timetable-based lectures; present means seen for at least 70% of the time
- Manual correction, and PDF and Excel reports
- Admin password login

## How it works
1. Each student's photos are turned into a face embedding (InsightFace `buffalo_l`).
2. During a lecture, faces in the camera feed are compared using cosine similarity.
3. Time seen is added up, and attendance is calculated when the lecture ends.

## Setup
Needs Python 3.11 or 3.12, Node.js and a webcam.

1. Copy `.env.example` to `.env` and set `ADMIN_PASSWORD`.
2. Backend, from the project folder:
```
python -m venv .venv
.venv\Scripts\activate
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload
```
3. Frontend, in a second terminal:
```
cd frontend
npm install
npm run dev
```
4. Open http://localhost:5173 (use `localhost`, not `127.0.0.1`).

The face model downloads on first use.

## Limitations
- The Live Monitor page must be open for attendance to be recorded.
- There is no liveness check, so a photo could be mistaken for a person.
- Built for one classroom camera and one admin, run locally.
- InsightFace's pretrained models are for non-commercial research use.
