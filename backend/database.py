from sqlalchemy import create_engine, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
import os

BASE_DIR     = os.path.dirname(os.path.abspath(__file__))
DATABASE_URL = f"sqlite:///{os.path.join(BASE_DIR, 'smart_attendance.db')}"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base         = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def _run_migrations():
    """
    Safely add new columns to existing tables without losing data.
    SQLite doesn't support ALTER TABLE ADD COLUMN IF NOT EXISTS,
    so we catch the error if the column already exists.
    """
    migrations = [
        ("lectures",  "classroom", "VARCHAR(50)"),
        ("timetable", "classroom", "VARCHAR(50)"),
    ]
    with engine.connect() as conn:
        for table, column, col_type in migrations:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {col_type}"))
                conn.commit()
                print(f"✅ Migration: added '{column}' to '{table}'")
            except Exception:
                pass  # Column already exists — no action needed

def init_db():
    """Create all tables then run migrations for new columns."""
    from backend.models import student, lecture, attendance, timetable  # noqa
    Base.metadata.create_all(bind=engine)
    _run_migrations()
    print("✅ Database initialized successfully")
