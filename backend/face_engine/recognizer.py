"""
recognizer.py
─────────────
Two responsibilities:

1. ENROLLMENT  — Takes 8 photos of a new student, extracts face embeddings
                 from each, averages them into one master embedding, saves
                 it as a .npy file.

2. RECOGNITION — Given a new face embedding (from detector.py), compares it
                 against all stored student embeddings using cosine similarity.
                 Returns the matched student ID + confidence score.

Why average 8 embeddings?
  → Each photo captures a slightly different angle/expression.
  → Averaging creates a more robust, generalized face representation.
  → This is the same strategy used in production face recognition systems.
"""

import os
import numpy as np
import cv2
from typing import List, Optional, Tuple, Dict

from backend.face_engine.detector import detect_faces, apply_clahe

# ── Configuration ────────────────────────────────────────────────────────────
BASE_DIR          = os.path.dirname(os.path.abspath(__file__))
EMBEDDINGS_DIR    = os.path.join(BASE_DIR, "embeddings")
RECOGNITION_THRESHOLD = 0.45    # Cosine similarity threshold
                                 # Below this → "Unknown"
                                 # Higher = stricter (less false positives)

os.makedirs(EMBEDDINGS_DIR, exist_ok=True)


# ── Utility: Cosine Similarity ────────────────────────────────────────────────

def cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
    """
    Measure how similar two face embeddings are.
    Returns value between -1 and 1.
      > 0.45 → same person (confident match)
      > 0.35 → possible match (low confidence)
      < 0.35 → different person
    """
    norm_a = np.linalg.norm(vec_a)
    norm_b = np.linalg.norm(vec_b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(np.dot(vec_a, vec_b) / (norm_a * norm_b))


# ── Enrollment ────────────────────────────────────────────────────────────────

def generate_embedding(student_id: int, roll_no: str, photo_paths: List[str]) -> str:
    """
    Called during student registration.

    Steps:
      1. Load each photo
      2. Apply CLAHE preprocessing
      3. Run face detection (InsightFace)
      4. Extract 512-dim embedding from each
      5. Average all valid embeddings → master embedding
      6. Save as {roll_no}.npy in embeddings folder
      7. Return path to saved file

    Args:
        student_id  : Student DB ID
        roll_no     : Used as filename (e.g. CE2301.npy)
        photo_paths : List of paths to the 5–10 captured photos

    Returns:
        Path to saved .npy embedding file

    Raises:
        ValueError : If no valid face found in any photo
    """
    all_embeddings = []
    failed_photos  = []

    print(f"📸 Generating embedding for student {roll_no} from {len(photo_paths)} photos...")

    for i, path in enumerate(photo_paths):
        try:
            frame = cv2.imread(path)
            if frame is None:
                print(f"  ⚠️ Could not read photo {i+1}: {path}")
                failed_photos.append(i+1)
                continue

            # Apply CLAHE before detection
            frame = apply_clahe(frame)

            # Detect face in this photo
            faces = detect_faces(frame, apply_preprocessing=False)  # CLAHE already applied

            if not faces:
                print(f"  ⚠️ No face detected in photo {i+1}")
                failed_photos.append(i+1)
                continue

            # If multiple faces in photo, use the largest (most prominent) one
            best_face = max(faces, key=lambda f: (f["bbox"][2]-f["bbox"][0]) * (f["bbox"][3]-f["bbox"][1]))
            all_embeddings.append(best_face["embedding"])
            print(f"  ✅ Photo {i+1}: face detected (confidence: {best_face['score']:.3f})")

        except Exception as e:
            print(f"  ❌ Error processing photo {i+1}: {e}")
            failed_photos.append(i+1)

    if not all_embeddings:
        raise ValueError(
            f"No valid face found in any of the {len(photo_paths)} photos. "
            "Please retake photos with better lighting and clear face visibility."
        )

    if len(all_embeddings) < 3:
        raise ValueError(
            f"Only {len(all_embeddings)} valid photos out of {len(photo_paths)}. "
            "Need at least 3 valid face photos. Please retake."
        )

    # Average all embeddings → robust master embedding
    master_embedding = np.mean(all_embeddings, axis=0)

    # Normalize the embedding (unit vector — improves cosine similarity)
    master_embedding = master_embedding / np.linalg.norm(master_embedding)

    # Save to embeddings directory
    embedding_filename = f"{roll_no}_{student_id}.npy"
    embedding_path     = os.path.join(EMBEDDINGS_DIR, embedding_filename)
    np.save(embedding_path, master_embedding)

    print(f"✅ Embedding saved → {embedding_path}")
    print(f"   Photos used: {len(all_embeddings)}/{len(photo_paths)} | Failed: {failed_photos or 'None'}")

    return embedding_path


# ── In-Memory Embedding Cache ─────────────────────────────────────────────────

_embedding_cache: Dict[int, Tuple[str, np.ndarray]] = {}
# Format: { student_id: (student_name, embedding_vector) }

def load_all_embeddings(db) -> int:
    """
    Load all student embeddings from disk into memory cache.
    Called once when the face engine starts.
    Reloading is fast — each .npy file is tiny (~4KB).

    Returns: Number of embeddings loaded
    """
    global _embedding_cache
    _embedding_cache = {}

    from backend.models.student import Student
    students = db.query(Student).filter(Student.embedding_path != None).all()

    for student in students:
        if student.embedding_path and os.path.exists(student.embedding_path):
            embedding = np.load(student.embedding_path)
            _embedding_cache[student.id] = (student.name, student.roll_no, embedding)
            print(f"  ✅ Loaded embedding: {student.name} ({student.roll_no})")

    print(f"📦 {len(_embedding_cache)} student embeddings loaded into memory")
    return len(_embedding_cache)


def reload_embedding(student_id: int, student_name: str, roll_no: str, embedding_path: str):
    """
    Add or update a single student's embedding in the cache.
    Called after a new student is enrolled — no need to restart the engine.
    """
    global _embedding_cache
    if embedding_path and os.path.exists(embedding_path):
        embedding = np.load(embedding_path)
        _embedding_cache[student_id] = (student_name, roll_no, embedding)
        print(f"🔄 Cache updated for: {student_name}")


def remove_embedding(student_id: int):
    """Remove a student from the cache when they are deleted."""
    global _embedding_cache
    if student_id in _embedding_cache:
        del _embedding_cache[student_id]


# ── Recognition ───────────────────────────────────────────────────────────────

def recognize_face(
    query_embedding: np.ndarray,
    threshold: float = RECOGNITION_THRESHOLD
) -> Tuple[Optional[int], Optional[str], Optional[str], float]:
    """
    Match a detected face embedding against all enrolled students.

    Args:
        query_embedding : 512-dim embedding from detector.py
        threshold       : Minimum cosine similarity to count as a match

    Returns:
        Tuple of (student_id, student_name, roll_no, similarity_score)
        If no match → (None, "Unknown", None, best_score)
    """
    if not _embedding_cache:
        return None, "Unknown", None, 0.0

    # Normalize query embedding
    norm = np.linalg.norm(query_embedding)
    if norm > 0:
        query_embedding = query_embedding / norm

    best_id    = None
    best_name  = "Unknown"
    best_roll  = None
    best_score = 0.0

    for student_id, (name, roll_no, stored_embedding) in _embedding_cache.items():
        similarity = cosine_similarity(query_embedding, stored_embedding)

        if similarity > best_score:
            best_score = similarity
            if similarity >= threshold:
                best_id   = student_id
                best_name = name
                best_roll = roll_no

    return best_id, best_name, best_roll, round(best_score, 4)


def recognize_batch(
    face_embeddings: List[np.ndarray],
    threshold: float = RECOGNITION_THRESHOLD
) -> List[Dict]:
    """
    Recognize multiple faces in one call (used during frame processing).

    Returns:
        List of recognition results, one per embedding.
    """
    results = []
    for embedding in face_embeddings:
        student_id, name, roll_no, score = recognize_face(embedding, threshold)
        results.append({
            "student_id" : student_id,
            "name"       : name,
            "roll_no"    : roll_no,
            "score"      : score,
            "is_known"   : student_id is not None
        })
    return results


# ── Embedding Info ────────────────────────────────────────────────────────────

def get_cache_info() -> Dict:
    """Return info about loaded embeddings (for debugging/API status)."""
    return {
        "total_loaded"   : len(_embedding_cache),
        "student_ids"    : list(_embedding_cache.keys()),
        "threshold_used" : RECOGNITION_THRESHOLD
    }
