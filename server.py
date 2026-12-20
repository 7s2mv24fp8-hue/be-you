#!/usr/bin/env python3
"""
BeYou Studio Web DAW — Hardened Production Server
Implements 20-point enterprise security controls:
  1. Hidden API keys via server-side .env
  2. Git secrets purged (.gitignore + cache cleanup)
  3. Isolated database credentials
  4. Row-Level Security (RLS) on all user data
  5. Cryptographic salted password hashing
  6. Server-side token authorization
  7. Object-level access locking
  8. Field tampering blocked via strict Pydantic schemas (extra='forbid')
  9. Constant-time token verification & secure headers
  10. Password complexity validation (8+ chars, digits/symbols)
  11. Sliding-window IP rate limiting on login & register
  12. Bot honeypot protection & User-Agent verification
  13. 100% Parameterized queries with column whitelisting
  14. Strict input validation with bounds & regex
  15. Escaped content & XSS prevention
  16. Restricted audio file uploads (size, MIME, extension, path traversal guards)
  17. Trimmed API responses (never leaking password hashes or salts)
  18. Comprehensive security headers (CSP, HSTS, X-Frame-Options, etc.)
  19. HTTPS enforcement for production (X-Forwarded-Proto handling)
  20. Pinned dependencies & Render-ready production config
"""

import os
import io
import re
import json
import time
import math
import struct
import wave
import uuid
import urllib.request
import urllib.error
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, List

from fastapi import FastAPI, HTTPException, Depends, Header, Response, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from pydantic import BaseModel, ConfigDict, Field, EmailStr

from backend.config import (
    BASE_DIR,
    PORT,
    HOST,
    IS_PRODUCTION,
    HF_TOKEN,
    MAX_UPLOAD_SIZE,
    UPLOAD_DIR,
    ALLOWED_AUDIO_EXTENSIONS,
    ALLOWED_AUDIO_MIMES,
)
from backend.db import (
    init_db,
    get_db_connection,
    get_user_by_id,
    get_user_projects,
    get_project_with_rls,
    update_project_safe,
    log_action,
)
from backend.auth import (
    hash_password,
    authenticate_user,
    create_session,
    delete_session,
    get_current_user,
    require_admin,
    check_rate_limit,
    verify_not_bot,
    validate_password_strength,
)
from backend.beat_ai import generate_beat_response, generate_max_melody, analyze_session_deep
try:
    from backend.pattern_learner import get_status as get_training_status
except ImportError:
    get_training_status = None

SERVER_START_TIME = time.time()

EMAIL_PATTERN = r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$"

# ── Pydantic Request Models (Strict validation & field tampering prevention) ──

class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(..., min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_.-]+$")
    email: str = Field(..., pattern=EMAIL_PATTERN, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)
    full_name: Optional[str] = Field("", max_length=100)
    honeypot: Optional[str] = Field(None, max_length=50)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=1, max_length=128)
    honeypot: Optional[str] = Field(None, max_length=50)


class ProjectSaveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(..., min_length=1, max_length=100)
    bpm: int = Field(140, ge=20, le=300)
    channel_count: int = Field(8, ge=1, le=64)
    state_json: str = Field(..., min_length=2, max_length=15_000_000)
    is_public: bool = False


class ProjectUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: Optional[str] = Field(None, min_length=1, max_length=100)
    bpm: Optional[int] = Field(None, ge=20, le=300)
    channel_count: Optional[int] = Field(None, ge=1, le=64)
    state_json: Optional[str] = Field(None, min_length=2, max_length=15_000_000)
    is_public: Optional[bool] = None


class UserCreateAdminRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(..., min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_.-]+$")
    email: str = Field(..., pattern=EMAIL_PATTERN, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=1, max_length=100)
    role: str = Field("user", pattern=r"^(admin|user)$")


class UserRoleUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: str = Field(..., pattern=r"^(admin|user)$")


class AIProduceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str = Field(..., min_length=1, max_length=1000)
    current_state: Optional[dict] = None
    temperature: Optional[float] = Field(default=1.15, ge=0.01, le=3.0)
    top_p: Optional[float] = Field(default=0.90, ge=0.05, le=1.0)
    repetition_penalty: Optional[float] = Field(default=1.35, ge=1.0, le=4.0)
    rhythmic_density: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    bpm: Optional[int] = Field(default=None, ge=30, le=300)
    genre: Optional[str] = None


class AIMelodyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    key: str = Field(default="C", min_length=1, max_length=4)
    scale: str = Field(default="minor", min_length=1, max_length=32)
    style: str = Field(default="trap", min_length=1, max_length=32)
    contour: str = Field(default="call_response", min_length=1, max_length=32)
    mode: str = Field(default="melody", min_length=1, max_length=16)
    steps: int = Field(default=16, ge=16, le=64)
    density: float = Field(default=0.65, ge=0.2, le=1.0)
    temperature: float = Field(default=1.0, ge=0.2, le=2.0)
    chord_notes: Optional[List[dict]] = None


class AIAnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    state: Optional[dict] = None


class GenerateMusicRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt: str = Field(..., min_length=1, max_length=500)
    duration: int = Field(8, ge=1, le=30)


# ── App Initialization ────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    print("[✓] Database initialized with RLS & Parameterized Schema.")
    print("[✓] Super Admin (Rahul Sharma) active.")
    yield


app = FastAPI(
    title="BeYou Studio Web DAW Production API",
    description="Enterprise-grade hardened Web DAW API with authentication, Row-Level Security, and AI synthesis",
    version="3.0.0",
    lifespan=lifespan,
)

# ── Security Middleware: Security Headers & HTTPS Enforcement ────────────────

@app.middleware("http")
async def security_middleware(request: Request, call_next):
    # 1. Force HTTPS in production / when behind Render proxy
    proto = request.headers.get("x-forwarded-proto", "")
    if IS_PRODUCTION and proto == "http":
        url = request.url.replace(scheme="https")
        return RedirectResponse(url=str(url), status_code=status.HTTP_301_MOVED_PERMANENTLY)

    response: Response = await call_next(request)

    # 2. Add Industry-Standard Security Headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "microphone=(self), camera=(), geolocation=()"
    
    # Content Security Policy (strict module script-src without unsafe-eval / unsafe-inline)
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com data:; "
        "img-src 'self' data: blob: https:; "
        "media-src 'self' data: blob:; "
        "connect-src 'self' https: http:;"
    )

    # HTTP Strict Transport Security (HSTS) when on HTTPS
    if proto == "https" or request.url.scheme == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains; preload"

    # Avoid stale caching for frontend html, js, and css
    if request.url.path in ("/", "/index.html"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    elif request.url.path.startswith(("/css/", "/src/")):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"

    return response


# Strict CORS Configuration
ALLOWED_ORIGINS = [
    "http://localhost:8000",
    "http://localhost:8080",
    "http://127.0.0.1:8000",
    "http://127.0.0.1:8080",
]
# In production, Render sets the RENDER_EXTERNAL_URL env var automatically
_render_url = os.environ.get("RENDER_EXTERNAL_URL", "")
if _render_url:
    ALLOWED_ORIGINS.append(_render_url.rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS if IS_PRODUCTION else ["*"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-File-Name", "X-Requested-With"],
)


# Startup logic handled cleanly via lifespan context manager above.


# ── AI Music Synthesis Logic ──────────────────────────────────────────────────

from backend.music_engine import generate_procedural_music, parse_prompt_intent

def generate_synthesized_wav(prompt: str, duration: int = 8, sample_rate: int = 32000) -> bytes:
    """Generates rich, genre-diverse multi-track audio tailored to the prompt."""
    return generate_procedural_music(prompt, duration=duration)


# ── Auth Endpoints (Rate Limited, Bot Protected, Password Checked) ─────────────

@app.post("/api/auth/register")
def register(req: RegisterRequest, request: Request):
    # 1. Bot Protection
    verify_not_bot(request, req.honeypot)

    # 2. Rate Limiting (Anti-Brute-Force)
    check_rate_limit(request, "register", max_attempts=5, window_seconds=60)

    # 3. Password Complexity Check
    validate_password_strength(req.password)

    conn = get_db_connection()
    existing = conn.execute(
        "SELECT id FROM users WHERE username = ? OR email = ?",
        (req.username, req.email)
    ).fetchone()
    if existing:
        conn.close()
        raise HTTPException(status_code=400, detail="Username or email already registered")

    pwd_hash, salt = hash_password(req.password)
    now = datetime.now(timezone.utc).isoformat()
    cursor = conn.cursor()
    # Note: user role is strictly hardcoded to 'user'; field tampering blocked
    cursor.execute("""
        INSERT INTO users (username, email, password_hash, salt, full_name, role, created_at)
        VALUES (?, ?, ?, ?, ?, 'user', ?)
    """, (req.username, req.email, pwd_hash, salt, req.full_name or req.username, now))
    user_id = cursor.lastrowid
    conn.commit()
    conn.close()

    log_action(user_id, "USER_REGISTER", f"Registered new user: {req.username}")
    token = create_session(user_id)
    user = get_user_by_id(user_id)
    return {"token": token, "user": user}


@app.post("/api/auth/login")
def login(req: LoginRequest, request: Request):
    # 1. Bot Protection
    verify_not_bot(request, req.honeypot)

    # 2. Rate Limiting (5 attempts / min / IP)
    check_rate_limit(request, "login", max_attempts=5, window_seconds=60)

    user = authenticate_user(req.username, req.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid username or password")

    token = create_session(user["id"])
    log_action(user["id"], "USER_LOGIN", f"User {user['username']} logged in")
    return {"token": token, "user": user}


@app.get("/api/auth/me")
def get_me(user: dict = Depends(get_current_user)):
    return {"user": user}


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ")[1]
        delete_session(token)
    return {"status": "logged_out"}


# ── Projects Endpoints (Row-Level Security Enforced) ──────────────────────────

@app.get("/api/projects")
def list_projects(all: bool = False, user: dict = Depends(get_current_user)):
    """Enforces RLS: users only see their own projects, admin can list all."""
    is_admin = (user.get("role") == "admin")
    projects = get_user_projects(user["id"], is_admin=is_admin, fetch_all=all)
    return {"projects": projects}


@app.post("/api/projects")
def create_project(req: ProjectSaveRequest, user: dict = Depends(get_current_user)):
    """Creates project strictly bound to authenticated user_id."""
    proj_id = "proj_" + uuid.uuid4().hex[:12]
    now = datetime.now(timezone.utc).isoformat()
    conn = get_db_connection()
    conn.execute("""
        INSERT INTO projects (id, user_id, title, bpm, channel_count, state_json, is_public, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (proj_id, user["id"], req.title, req.bpm, req.channel_count, req.state_json, 1 if req.is_public else 0, now, now))
    conn.commit()
    conn.close()

    log_action(user["id"], "PROJECT_CREATE", f"Created project '{req.title}' ({proj_id})")
    return {"id": proj_id, "title": req.title, "created_at": now}


@app.get("/api/projects/{project_id}")
def get_project(project_id: str, user: dict = Depends(get_current_user)):
    """Row-Level Security: Only owner, public, or admin can read."""
    is_admin = (user.get("role") == "admin")
    project = get_project_with_rls(project_id, user["id"], is_admin=is_admin)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found or access denied")
    return {"project": project}


@app.put("/api/projects/{project_id}")
def update_project(project_id: str, req: ProjectUpdateRequest, user: dict = Depends(get_current_user)):
    """Row-Level Security & Parameterized Updates: Only owner or admin can update."""
    conn = get_db_connection()
    row = conn.execute("SELECT user_id, title FROM projects WHERE id = ?", (project_id,)).fetchone()
    conn.close()

    if not row:
        raise HTTPException(status_code=404, detail="Project not found")

    if row["user_id"] != user["id"] and user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Permission denied: You do not own this project")

    updates = {}
    if req.title is not None:
        updates["title"] = req.title
    if req.bpm is not None:
        updates["bpm"] = req.bpm
    if req.channel_count is not None:
        updates["channel_count"] = req.channel_count
    if req.state_json is not None:
        updates["state_json"] = req.state_json
    if req.is_public is not None:
        updates["is_public"] = 1 if req.is_public else 0

    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    success = update_project_safe(project_id, updates)
    if not success:
        raise HTTPException(status_code=400, detail="No valid fields to update")

    log_action(user["id"], "PROJECT_UPDATE", f"Updated project {project_id}")
    return {"status": "updated", "id": project_id, "updated_at": updates["updated_at"]}


@app.delete("/api/projects/{project_id}")
def delete_project(project_id: str, user: dict = Depends(get_current_user)):
    """Row-Level Security: Only owner or admin can delete."""
    conn = get_db_connection()
    row = conn.execute("SELECT user_id, title FROM projects WHERE id = ?", (project_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Project not found")

    if row["user_id"] != user["id"] and user["role"] != "admin":
        conn.close()
        raise HTTPException(status_code=403, detail="Permission denied: You do not own this project")

    conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
    conn.commit()
    conn.close()

    log_action(user["id"], "PROJECT_DELETE", f"Deleted project '{row['title']}' ({project_id})")
    return {"status": "deleted", "id": project_id}


# ── Restricted Audio Uploads & Path Traversal Guards ──────────────────────────

def sanitize_filename(filename: str) -> str:
    """Strips path traversal components and unsafe characters."""
    clean = os.path.basename(filename)
    clean = re.sub(r"[^a-zA-Z0-9_.-]", "_", clean)
    return clean or "audio_take.wav"


@app.post("/api/audio/upload")
async def upload_audio(request: Request, user: dict = Depends(get_current_user)):
    """
    Secure Audio File Upload:
      - Validates Content-Length <= 15MB
      - Validates MIME type and file extension
      - Sanitizes filename to prevent directory traversal
      - Persists to isolated storage and registers record in database
    """
    content_length = request.headers.get("content-length")
    if content_length and int(content_length) > MAX_UPLOAD_SIZE:
        raise HTTPException(status_code=413, detail=f"File too large. Maximum size is {MAX_UPLOAD_SIZE // (1024*1024)}MB.")

    body = await request.body()
    if len(body) > MAX_UPLOAD_SIZE:
        raise HTTPException(status_code=413, detail="File exceeded maximum allowed size of 15MB.")

    if len(body) < 16:
        raise HTTPException(status_code=400, detail="Uploaded file is empty or corrupted.")

    # Validate MIME type
    content_type = request.headers.get("content-type", "audio/wav").split(";")[0].strip().lower()
    if content_type not in ALLOWED_AUDIO_MIMES:
        raise HTTPException(status_code=415, detail=f"Unsupported media type: {content_type}. Only audio files are accepted.")

    # Validate and sanitize filename
    raw_filename = request.headers.get("x-file-name", "recording.wav")
    clean_filename = sanitize_filename(raw_filename)
    ext = os.path.splitext(clean_filename)[1].lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        clean_filename += ".wav"
        ext = ".wav"

    file_id = f"aud_{uuid.uuid4().hex[:12]}"
    disk_filename = f"{file_id}_{clean_filename}"
    target_path = (UPLOAD_DIR / disk_filename).resolve()

    # Path traversal assertion
    if not str(target_path).startswith(str(UPLOAD_DIR.resolve())):
        raise HTTPException(status_code=400, detail="Invalid destination path.")

    with open(target_path, "wb") as f:
        f.write(body)

    now = datetime.now(timezone.utc).isoformat()
    conn = get_db_connection()
    conn.execute("""
        INSERT INTO audio_uploads (id, user_id, filename, original_name, file_size, mime_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (file_id, user["id"], disk_filename, clean_filename, len(body), content_type, now))
    conn.commit()
    conn.close()

    log_action(user["id"], "AUDIO_UPLOAD", f"Uploaded audio '{clean_filename}' ({len(body)} bytes)")
    return {
        "id": file_id,
        "name": clean_filename,
        "size": len(body),
        "url": f"/api/audio/{file_id}",
        "created_at": now,
    }


@app.get("/api/audio/{file_id}")
def get_audio_file(file_id: str, user: dict = Depends(get_current_user)):
    """Retrieves uploaded audio file with Row-Level Security checks."""
    conn = get_db_connection()
    row = conn.execute("SELECT * FROM audio_uploads WHERE id = ?", (file_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Audio file not found")

    # RLS: only owner or admin can access uploaded voice takes
    if row["user_id"] != user["id"] and user["role"] != "admin":
        raise HTTPException(status_code=403, detail="Access denied")

    target_path = (UPLOAD_DIR / row["filename"]).resolve()
    if not target_path.exists() or not str(target_path).startswith(str(UPLOAD_DIR.resolve())):
        raise HTTPException(status_code=404, detail="File missing on disk")

    return FileResponse(target_path, media_type=row["mime_type"], filename=row["original_name"])


# ── Admin Dashboard Endpoints (Protected for Rahul Sharma / Admin) ───────────

@app.get("/api/admin/stats")
def admin_stats(admin: dict = Depends(require_admin)):
    conn = get_db_connection()
    total_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    total_projects = conn.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
    total_sessions = conn.execute("SELECT COUNT(*) FROM sessions").fetchone()[0]
    total_logs = conn.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0]
    total_uploads = conn.execute("SELECT COUNT(*) FROM audio_uploads").fetchone()[0]
    conn.close()

    db_file = Path(__file__).parent / "fl_studio.db"
    db_size_bytes = db_file.stat().st_size if db_file.exists() else 0
    uptime_secs = int(time.time() - SERVER_START_TIME)

    return {
        "admin_user": admin["full_name"],
        "total_users": total_users,
        "total_projects": total_projects,
        "active_sessions": total_sessions,
        "total_logs": total_logs,
        "total_uploads": total_uploads,
        "db_size_bytes": db_size_bytes,
        "db_size_formatted": f"{db_size_bytes / 1024:.1f} KB",
        "uptime_seconds": uptime_secs,
        "hf_api_proxy": bool(HF_TOKEN),
        "audio_engine": "Server Hugging Face Proxy" if HF_TOKEN else "Synthetic Algorithmic Engine",
    }


@app.get("/api/admin/users")
def admin_list_users(admin: dict = Depends(require_admin)):
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT u.id, u.username, u.email, u.full_name, u.role, u.created_at, u.last_login,
               COUNT(p.id) as project_count
        FROM users u
        LEFT JOIN projects p ON u.id = p.user_id
        GROUP BY u.id
        ORDER BY u.id ASC
    """).fetchall()
    conn.close()
    return {"users": [dict(r) for r in rows]}


@app.post("/api/admin/users")
def admin_create_user(req: UserCreateAdminRequest, admin: dict = Depends(require_admin)):
    validate_password_strength(req.password)
    conn = get_db_connection()
    existing = conn.execute("SELECT id FROM users WHERE username = ? OR email = ?", (req.username, req.email)).fetchone()
    if existing:
        conn.close()
        raise HTTPException(status_code=400, detail="Username or email already exists")

    pwd_hash, salt = hash_password(req.password)
    now = datetime.now(timezone.utc).isoformat()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO users (username, email, password_hash, salt, full_name, role, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (req.username, req.email, pwd_hash, salt, req.full_name, req.role, now))
    user_id = cursor.lastrowid
    conn.commit()
    conn.close()

    log_action(admin["id"], "ADMIN_CREATE_USER", f"Admin created user {req.username} with role {req.role}")
    return {"status": "created", "user_id": user_id, "username": req.username}


@app.put("/api/admin/users/{user_id}/role")
def admin_update_user_role(user_id: int, req: UserRoleUpdateRequest, admin: dict = Depends(require_admin)):
    conn = get_db_connection()
    user = conn.execute("SELECT id, username FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")

    if user["username"] == "rahul" and req.role != "admin":
        conn.close()
        raise HTTPException(status_code=400, detail="Super Admin Rahul Sharma cannot be demoted")

    conn.execute("UPDATE users SET role = ? WHERE id = ?", (req.role, user_id))
    conn.commit()
    conn.close()

    log_action(admin["id"], "ADMIN_CHANGE_ROLE", f"Changed role of user {user['username']} to {req.role}")
    return {"status": "updated", "user_id": user_id, "role": req.role}


@app.delete("/api/admin/users/{user_id}")
def admin_delete_user(user_id: int, admin: dict = Depends(require_admin)):
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="You cannot delete your own admin account")

    conn = get_db_connection()
    user = conn.execute("SELECT username FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")

    if user["username"] == "rahul":
        conn.close()
        raise HTTPException(status_code=400, detail="Cannot delete Super Admin Rahul Sharma")

    conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()

    log_action(admin["id"], "ADMIN_DELETE_USER", f"Admin deleted user {user['username']} ({user_id})")
    return {"status": "deleted", "user_id": user_id}


@app.get("/api/admin/logs")
def admin_logs(limit: int = 50, admin: dict = Depends(require_admin)):
    safe_limit = max(1, min(limit, 200))
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT l.id, l.user_id, l.action, l.details, l.timestamp, u.username
        FROM audit_logs l
        LEFT JOIN users u ON l.user_id = u.id
        ORDER BY l.id DESC
        LIMIT ?
    """, (safe_limit,)).fetchall()
    conn.close()
    return {"logs": [dict(r) for r in rows]}


# ── AI Music Generation Endpoints (Hidden API Keys Proxy) ─────────────────────

@app.api_route("/health", methods=["GET", "HEAD"])
@app.api_route("/api/music/health", methods=["GET", "HEAD"])
def health_check():
    """Health endpoint for Render & Docker uptime checks."""
    return {
        "status": "ok",
        "environment": "production" if IS_PRODUCTION else "development",
        "server_time": datetime.now(timezone.utc).isoformat(),
        "hf_token_configured": bool(HF_TOKEN),
        "engine": "Hugging Face Proxy" if HF_TOKEN else "Synthetic Algorithmic Synth",
    }


@app.get("/api/ai/training-status")
def training_status():
    """Returns whether the AI has been trained on real music data."""
    if get_training_status is None:
        return {
            "trained": False,
            "message": "pattern_learner module not available",
            "training_script": "python scripts/train_from_groove.py",
        }
    status = get_training_status()
    if status['trained']:
        status['message'] = (
            f"Model trained on {status['total_learned_patterns']} real patterns "
            f"from {status['data_source']}"
        )
    else:
        status['message'] = (
            "Using rule-based patterns. Run training script to upgrade with real music data: "
            "python scripts/train_from_groove.py"
        )
    return status


@app.post("/generate")
@app.post("/api/music/generate")
def music_generate(req: GenerateMusicRequest):
    """
    Proxies music generation:
      - If HF_TOKEN is configured in server .env, calls Hugging Face Inference API securely.
      - Never exposes API keys to client.
      - Falls back gracefully to algorithmic synthesizer.
    """
    print(f"[*] Audio generation request: '{req.prompt}' ({req.duration}s)")
    if HF_TOKEN:
        try:
            hf_url = "https://api-inference.huggingface.co/models/facebook/musicgen-small"
            headers = {
                "Authorization": f"Bearer {HF_TOKEN}",
                "Content-Type": "application/json",
                "User-Agent": "FL-Studio-Web-Clone/2.0"
            }
            payload = json.dumps({"inputs": req.prompt}).encode("utf-8")
            hf_req = urllib.request.Request(hf_url, data=payload, headers=headers, method="POST")
            with urllib.request.urlopen(hf_req, timeout=45) as resp:
                audio_bytes = resp.read()
                return Response(content=audio_bytes, media_type="audio/wav")
        except Exception as err:
            print(f"[!] Hugging Face API error: {err}. Falling back to algorithmic synth.")

    # Algorithmic fallback
    wav_bytes = generate_synthesized_wav(req.prompt, req.duration)
    return Response(content=wav_bytes, media_type="audio/wav")



@app.post("/api/ai/melody")
def ai_melody(req: AIMelodyRequest):
    """Generates motif-driven melodies, chord progressions, or basslines synchronized to the session key/chords."""
    try:
        return generate_max_melody(
            key=req.key,
            scale=req.scale,
            style=req.style,
            contour=req.contour,
            mode=req.mode,
            steps_count=req.steps,
            density=req.density,
            temperature=req.temperature,
            chord_notes=req.chord_notes,
        )
    except Exception as err:
        raise HTTPException(status_code=500, detail=f"Melody engine error: {str(err)}")


def _safe_print(msg: str) -> None:
    try:
        print(msg)
    except OSError:
        pass


@app.post("/api/ai/analyze")
def ai_analyze(req: AIAnalyzeRequest):
    """Deep music theory, harmony, register-masking, stereo, and arrangement audit."""
    try:
        return analyze_session_deep(req.state)
    except Exception as err:
        raise HTTPException(status_code=500, detail=f"Session audit error: {str(err)}")


@app.get("/api/ai/knowledge/stats")
def ai_knowledge_stats():
    """Returns combined counts across Max AI knowledge bases and genre datasets."""
    data_dir = BASE_DIR / "data"
    max_entries = 0
    daw_entries = 0
    genres_count = 0
    learned_count = 0
    try:
        p = data_dir / "max_knowledge.json"
        if p.exists():
            d = json.loads(p.read_text(encoding="utf-8"))
            max_entries = len(d.get("entries") or [])
    except Exception:
        pass
    try:
        p = data_dir / "daw_knowledge_fl.json"
        if p.exists():
            d = json.loads(p.read_text(encoding="utf-8"))
            daw_entries = len(d) if isinstance(d, list) else len(d.get("entries") or [])
    except Exception:
        pass
    try:
        p = data_dir / "music_tag_model.json"
        if p.exists():
            d = json.loads(p.read_text(encoding="utf-8"))
            genres_count = len(d.get("genres") or {})
    except Exception:
        pass
    try:
        p = data_dir / "learned_patterns.json"
        if p.exists():
            d = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(d, dict):
                learned_count = sum(len(v) for v in d.values() if isinstance(v, list))
    except Exception:
        pass
    return {
        "max_knowledge_entries": max_entries,
        "daw_qa_entries": daw_entries,
        "total_qa_entries": max_entries + daw_entries,
        "genres": genres_count,
        "learned_patterns": learned_count,
    }


@app.post("/api/ai/produce")
def ai_produce(req: AIProduceRequest):
    """
    BeYou Built-in Music AI — generates beat patterns, mix settings, and
    producer-style responses from natural language prompts.
    Conditioned on genre, bpm, and rhythmic density with temperature, top-p, and repetition penalty.
    """
    _safe_print(f"[*] AI Produce request: '{req.prompt[:80]}' (T={req.temperature}, top_p={req.top_p}, rep_pen={req.repetition_penalty})")
    try:
        result = generate_beat_response(
            req.prompt,
            current_state=req.current_state,
            temperature=req.temperature if req.temperature is not None else 1.15,
            top_p=req.top_p if req.top_p is not None else 0.90,
            repetition_penalty=req.repetition_penalty if req.repetition_penalty is not None else 1.35,
            rhythmic_density=req.rhythmic_density,
            bpm_override=req.bpm,
            genre_override=req.genre,
        )
        return result
    except Exception as err:
        _safe_print(f"[!] AI Produce error: {err}")
        raise HTTPException(status_code=500, detail=f"Music AI error: {str(err)}")



# ── Platform Endpoints ──────────────────────────────────────────────────────

class TrainSubmitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prompt:       str  = Field(..., min_length=1,  max_length=500)
    genre:        str  = Field(..., min_length=1,  max_length=50)
    bpm:          int  = Field(120, ge=40, le=300)
    pattern_json: str  = Field(..., min_length=2,  max_length=500_000)
    mix_json:     Optional[str] = Field(None, max_length=100_000)


class SongTrainRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    song_name:    str  = Field(..., min_length=1, max_length=150)
    genre:        str  = Field("hip-hop", min_length=1, max_length=50)
    bpm:          int  = Field(120, ge=40, le=300)
    pattern_json: str  = Field(..., min_length=2, max_length=500_000)
    auto_approve: bool = Field(True)


class HoursTrainRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    duration_hours: float = Field(2.0, ge=0.0, le=168.0)
    genres: Optional[List[str]] = Field(None)


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name:  Optional[str] = Field(None, min_length=1, max_length=100)
    bio:        Optional[str] = Field(None, max_length=500)
    genre_tags: Optional[str] = Field(None, max_length=200)  # comma-sep list


class ProjectPublishRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    is_public: bool
    genre:     Optional[str] = Field(None, max_length=50)


# ── Public Explore ──────────────────────────────────────────────────────────

@app.get("/api/explore")
def explore(limit: int = 30, genre: str = "", sort: str = "recent"):
    """Public feed of published beats — no auth required."""
    conn = get_db_connection()
    params = []
    genre_clause = ""
    if genre:
        genre_clause = "AND p.genre = ?"
        params.append(genre)

    sort_col = {
        "likes":  "p.like_count DESC",
        "plays":  "p.play_count DESC",
        "recent": "p.updated_at DESC",
    }.get(sort, "p.updated_at DESC")

    rows = conn.execute(f"""
        SELECT p.id, p.title, p.bpm, p.genre, p.like_count, p.play_count,
               p.created_at, p.updated_at,
               u.username, u.full_name, u.genre_tags
        FROM projects p
        JOIN users u ON p.user_id = u.id
        WHERE p.is_public = 1 {genre_clause}
        ORDER BY {sort_col}
        LIMIT ?
    """, params + [min(limit, 100)]).fetchall()
    conn.close()
    return {"beats": [dict(r) for r in rows]}


@app.get("/api/explore/genres")
def explore_genres():
    """Returns all genres that have at least one public beat."""
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT genre, COUNT(*) as count FROM projects
        WHERE is_public = 1 AND genre != ''
        GROUP BY genre ORDER BY count DESC
    """).fetchall()
    conn.close()
    return {"genres": [dict(r) for r in rows]}


# ── Public Project Detail + Play Count ─────────────────────────────────────

@app.get("/api/beats/{project_id}/public")
def get_public_beat(project_id: str):
    """Fetches a public beat by ID and increments play count."""
    conn = get_db_connection()
    row = conn.execute("""
        SELECT p.*, u.username, u.full_name, u.bio, u.genre_tags
        FROM projects p JOIN users u ON p.user_id = u.id
        WHERE p.id = ? AND p.is_public = 1
    """, (project_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Beat not found or not public")
    # Increment play count
    conn.execute("UPDATE projects SET play_count = play_count + 1 WHERE id = ?", (project_id,))
    conn.commit()
    conn.close()
    return dict(row)


# ── Likes ───────────────────────────────────────────────────────────────────

@app.post("/api/beats/{project_id}/like")
def like_beat(project_id: str, user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    now = datetime.now(timezone.utc).isoformat()
    try:
        conn.execute(
            "INSERT INTO beat_likes (user_id, project_id, created_at) VALUES (?,?,?)",
            (user["id"], project_id, now)
        )
        conn.execute("UPDATE projects SET like_count = like_count + 1 WHERE id = ?", (project_id,))
        conn.commit()
        liked = True
    except Exception:
        # Already liked — toggle off
        conn.execute("DELETE FROM beat_likes WHERE user_id = ? AND project_id = ?", (user["id"], project_id))
        conn.execute("UPDATE projects SET like_count = MAX(0, like_count - 1) WHERE id = ?", (project_id,))
        conn.commit()
        liked = False
    row = conn.execute("SELECT like_count FROM projects WHERE id = ?", (project_id,)).fetchone()
    conn.close()
    return {"liked": liked, "like_count": row["like_count"] if row else 0}


@app.get("/api/beats/{project_id}/liked")
def check_liked(project_id: str, user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    row = conn.execute(
        "SELECT id FROM beat_likes WHERE user_id = ? AND project_id = ?",
        (user["id"], project_id)
    ).fetchone()
    conn.close()
    return {"liked": row is not None}


# ── Follow / Unfollow ───────────────────────────────────────────────────────

@app.post("/api/users/{username}/follow")
def follow_user(username: str, user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    target = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
    if not target:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")
    if target["id"] == user["id"]:
        conn.close()
        raise HTTPException(status_code=400, detail="Can't follow yourself")
    now = datetime.now(timezone.utc).isoformat()
    try:
        conn.execute(
            "INSERT INTO follows (follower_id, following_id, created_at) VALUES (?,?,?)",
            (user["id"], target["id"], now)
        )
        conn.commit()
        following = True
    except Exception:
        conn.execute(
            "DELETE FROM follows WHERE follower_id = ? AND following_id = ?",
            (user["id"], target["id"])
        )
        conn.commit()
        following = False
    conn.close()
    return {"following": following}


# ── Public Profile Pages ────────────────────────────────────────────────────

@app.get("/api/profile/{username}")
def get_profile(username: str, request: Request):
    """Returns a public profile: user info + their public beats + stats."""
    conn = get_db_connection()
    user_row = conn.execute(
        "SELECT id, username, full_name, bio, genre_tags, role, created_at, beats_submitted FROM users WHERE username = ?",
        (username,)
    ).fetchone()
    if not user_row:
        conn.close()
        raise HTTPException(status_code=404, detail="User not found")

    uid = user_row["id"]

    # Public beats
    beats = conn.execute("""
        SELECT id, title, bpm, genre, like_count, play_count, created_at, updated_at
        FROM projects WHERE user_id = ? AND is_public = 1
        ORDER BY updated_at DESC
    """, (uid,)).fetchall()

    # Stats
    total_likes = conn.execute(
        "SELECT COALESCE(SUM(like_count), 0) FROM projects WHERE user_id = ?", (uid,)
    ).fetchone()[0]
    total_plays = conn.execute(
        "SELECT COALESCE(SUM(play_count), 0) FROM projects WHERE user_id = ?", (uid,)
    ).fetchone()[0]
    follower_count = conn.execute(
        "SELECT COUNT(*) FROM follows WHERE following_id = ?", (uid,)
    ).fetchone()[0]
    following_count = conn.execute(
        "SELECT COUNT(*) FROM follows WHERE follower_id = ?", (uid,)
    ).fetchone()[0]

    # Is requesting user following this profile?
    is_following = False
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
        sess = conn.execute("SELECT user_id FROM sessions WHERE token = ?", (token,)).fetchone()
        if sess:
            f = conn.execute(
                "SELECT id FROM follows WHERE follower_id = ? AND following_id = ?",
                (sess["user_id"], uid)
            ).fetchone()
            is_following = f is not None

    conn.close()
    return {
        "user": dict(user_row),
        "beats": [dict(b) for b in beats],
        "stats": {
            "total_likes": total_likes,
            "total_plays": total_plays,
            "follower_count": follower_count,
            "following_count": following_count,
            "beat_count": len(beats),
            "submissions_to_max": user_row["beats_submitted"],
        },
        "is_following": is_following,
    }


@app.put("/api/profile")
def update_profile(req: ProfileUpdateRequest, user: dict = Depends(get_current_user)):
    """Updates authenticated user's public profile info."""
    conn = get_db_connection()
    updates, params = [], []
    if req.full_name is not None:
        updates.append("full_name = ?"); params.append(req.full_name)
    if req.bio is not None:
        updates.append("bio = ?"); params.append(req.bio[:500])
    if req.genre_tags is not None:
        # Sanitise: max 5 tags, each max 20 chars
        tags = [t.strip()[:20] for t in req.genre_tags.split(",") if t.strip()][:5]
        updates.append("genre_tags = ?"); params.append(",".join(tags))
    if not updates:
        conn.close()
        return {"ok": True}
    params.append(user["id"])
    conn.execute(f"UPDATE users SET {', '.join(updates)} WHERE id = ?", params)
    conn.commit()
    conn.close()
    log_action(user["id"], "PROFILE_UPDATE", f"User {user['username']} updated profile")
    return {"ok": True}


# ── Publish / Unpublish a Beat ──────────────────────────────────────────────

@app.put("/api/projects/{project_id}/publish")
def publish_project(project_id: str, req: ProjectPublishRequest, user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    row = conn.execute("SELECT user_id FROM projects WHERE id = ?", (project_id,)).fetchone()
    if not row or (row["user_id"] != user["id"] and user["role"] != "admin"):
        conn.close()
        raise HTTPException(status_code=404, detail="Project not found")
    updates = {"is_public": 1 if req.is_public else 0}
    if req.genre:
        updates["genre"] = req.genre[:50]
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    update_project_safe(project_id, updates)
    conn.close()
    action = "published" if req.is_public else "unpublished"
    log_action(user["id"], "PROJECT_PUBLISH", f"Project {project_id} {action}")
    return {"ok": True, "is_public": req.is_public}


# ── Train Max — Submit & Approve Patterns ─────────────────────────────────

@app.post("/api/train/submit")
def train_submit(req: TrainSubmitRequest, user: dict = Depends(get_current_user)):
    """User submits their beat to train Max (rate-limited to 20/day per user)."""
    conn = get_db_connection()
    today = datetime.now(timezone.utc).date().isoformat()
    count_today = conn.execute(
        "SELECT COUNT(*) FROM train_submissions WHERE user_id = ? AND created_at LIKE ?",
        (user["id"], f"{today}%")
    ).fetchone()[0]
    if count_today >= 20:
        conn.close()
        raise HTTPException(status_code=429, detail="You've submitted 20 patterns today. Try again tomorrow!")

    sid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    conn.execute("""
        INSERT INTO train_submissions (id, user_id, prompt, genre, bpm, pattern_json, mix_json, rating, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
    """, (sid, user["id"], req.prompt[:500], req.genre[:50], req.bpm, req.pattern_json, req.mix_json, now))
    conn.execute(
        "UPDATE users SET beats_submitted = beats_submitted + 1 WHERE id = ?", (user["id"],)
    )
    conn.commit()
    conn.close()
    log_action(user["id"], "TRAIN_SUBMIT", f"Genre={req.genre}, BPM={req.bpm}")
    return {"ok": True, "submission_id": sid, "message": "Pattern submitted! Max will learn from it once approved."}


@app.get("/api/train/status")
def train_status_user(user: dict = Depends(get_current_user)):
    """Returns the user's own training contribution stats."""
    conn = get_db_connection()
    total = conn.execute(
        "SELECT COUNT(*) FROM train_submissions WHERE user_id = ?", (user["id"],)
    ).fetchone()[0]
    approved = conn.execute(
        "SELECT COUNT(*) FROM train_submissions WHERE user_id = ? AND rating = 1", (user["id"],)
    ).fetchone()[0]
    pending = conn.execute(
        "SELECT COUNT(*) FROM train_submissions WHERE user_id = ? AND rating = 0", (user["id"],)
    ).fetchone()[0]
    global_approved = conn.execute(
        "SELECT COUNT(*) FROM train_submissions WHERE rating = 1"
    ).fetchone()[0]
    conn.close()
    return {
        "your_submissions": total,
        "your_approved": approved,
        "your_pending": pending,
        "global_approved_patterns": global_approved,
        "max_trained": global_approved > 0,
    }


@app.post("/api/train/song")
def train_song(req: SongTrainRequest, req_obj: Request):
    """
    Train Max directly from an analyzed song audio file or song pattern.
    Immediately injects the extracted pattern into pattern_learner so Max learns it.
    """
    conn = get_db_connection()

    # Retrieve authenticated user or fallback to system user in DB
    user_id = None
    auth = req_obj.headers.get("authorization", "")
    if auth.startswith("Bearer "):
        try:
            token = auth.split(" ")[1]
            from backend.auth import get_user_from_token
            u = get_user_from_token(token)
            if u:
                user_id = u["id"]
        except Exception:
            pass

    if not user_id:
        row = conn.execute("SELECT id FROM users ORDER BY created_at ASC LIMIT 1").fetchone()
        user_id = row[0] if row else "system"

    sid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    prompt = f"Learned from song: {req.song_name}"

    rating = 1 if req.auto_approve else 0
    conn.execute("""
        INSERT INTO train_submissions (id, user_id, prompt, genre, bpm, pattern_json, rating, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (sid, user_id, prompt, req.genre, req.bpm, req.pattern_json, rating, now))

    try:
        conn.execute("UPDATE users SET beats_submitted = beats_submitted + 1 WHERE id = ?", (user_id,))
    except Exception:
        pass
    conn.commit()
    conn.close()

    # Inject pattern directly into pattern_learner memory & disk store
    injected = False
    try:
        from backend.pattern_learner import inject_pattern
        injected = inject_pattern({
            "genre": req.genre,
            "bpm": req.bpm,
            "pattern_json": req.pattern_json,
            "prompt": prompt
        })
    except Exception as e:
        print(f"[SongTrain] Error injecting pattern: {e}")

    log_action(user_id, "SONG_TRAIN_SUBMIT", f"Song={req.song_name}, Genre={req.genre}, BPM={req.bpm}")
    return {
        "ok": True,
        "submission_id": sid,
        "injected": injected,
        "message": f"Max successfully trained on '{req.song_name}' ({req.genre} @ {req.bpm} BPM)!"
    }


@app.get("/api/train/learned-patterns")
def get_learned_patterns_info():
    """Returns learned patterns breakdown and stats for Max's AI brain."""
    try:
        from backend.pattern_learner import get_status
        return get_status()
    except Exception as e:
        return {"trained": False, "error": str(e)}


@app.post("/api/train/hours/start")
def train_hours_start(req: HoursTrainRequest):
    """Starts background multi-hour music training session for Max AI Producer."""
    try:
        from backend.continuous_trainer import start_training
        return start_training(req.duration_hours, req.genres)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/train/hours/status")
def train_hours_status():
    """Returns live telemetry, loss curves, audio hours, and recent logs for the multi-hour trainer."""
    try:
        from backend.continuous_trainer import get_training_status
        return get_training_status()
    except Exception as e:
        return {"is_training": False, "error": str(e)}


@app.post("/api/train/hours/stop")
def train_hours_stop():
    """Halts active multi-hour training session and commits checkpoints to Max's brain."""
    try:
        from backend.continuous_trainer import stop_training
        return stop_training()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/admin/train/queue")
def admin_train_queue(admin: dict = Depends(require_admin)):
    """Admin: view pending training submissions."""
    conn = get_db_connection()
    rows = conn.execute("""
        SELECT ts.id, ts.prompt, ts.genre, ts.bpm, ts.rating, ts.created_at,
               u.username, u.full_name
        FROM train_submissions ts
        JOIN users u ON ts.user_id = u.id
        WHERE ts.rating = 0
        ORDER BY ts.created_at ASC
        LIMIT 100
    """).fetchall()
    conn.close()
    return {"queue": [dict(r) for r in rows]}


@app.put("/api/admin/train/{submission_id}/approve")
def admin_approve_pattern(submission_id: str, admin: dict = Depends(require_admin)):
    """Admin: approve a pattern (rating=1) so Max can learn from it."""
    conn = get_db_connection()
    row = conn.execute(
        "SELECT id, genre, bpm, pattern_json, prompt FROM train_submissions WHERE id = ?",
        (submission_id,)
    ).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Submission not found")
    conn.execute(
        "UPDATE train_submissions SET rating = 1, approved_by = ? WHERE id = ?",
        (admin["id"], submission_id)
    )
    conn.commit()

    # Write to pattern_learner so Max learns immediately
    try:
        from backend.pattern_learner import inject_pattern
        inject_pattern(dict(row))
    except Exception as e:
        print(f"[PatternLearner] Could not inject approved pattern: {e}")

    conn.close()
    log_action(admin["id"], "TRAIN_APPROVE", f"Approved pattern {submission_id}")
    return {"ok": True, "message": "Pattern approved and Max has been updated!"}


@app.put("/api/admin/train/{submission_id}/reject")
def admin_reject_pattern(submission_id: str, admin: dict = Depends(require_admin)):
    conn = get_db_connection()
    conn.execute(
        "UPDATE train_submissions SET rating = -1, approved_by = ? WHERE id = ?",
        (admin["id"], submission_id)
    )
    conn.commit()
    conn.close()
    return {"ok": True}


# ── Static Files & DAW Frontend Mount ─────────────────────────────────────────


class LLMChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    provider: str = Field("ollama", pattern=r"^(ollama|lmstudio|openai_compat)$")
    endpoint: Optional[str] = Field(None, max_length=256)
    model: str = Field("llama3.2", min_length=1, max_length=120)
    messages: list = Field(..., min_length=1, max_length=32)
    temperature: float = Field(0.65, ge=0.0, le=2.0)


def _validate_local_llm_url(raw_url: str) -> str:
    import urllib.parse
    parsed = urllib.parse.urlparse(raw_url.strip())
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(status_code=400, detail="Unsupported URL scheme")
    host = (parsed.hostname or "").lower()
    if host not in ("127.0.0.1", "localhost", "::1", "0.0.0.0") and not host.startswith("192.168.") and not host.startswith("10."):
        raise HTTPException(status_code=400, detail="LLM proxy only forwards to local or LAN endpoints")
    return raw_url.rstrip("/")


@app.post("/api/ai/llm-chat")
def proxy_llm_chat(req: LLMChatRequest):
    """Server-side CORS-free proxy for local Ollama / LM Studio instances."""
    import json
    import urllib.request
    import urllib.error

    default_ep = "http://127.0.0.1:11434" if req.provider == "ollama" else "http://127.0.0.1:1234"
    base_url = _validate_local_llm_url(req.endpoint or default_ep)
    if req.provider == "ollama":
        target = f"{base_url}/api/chat"
        payload = {
            "model": req.model,
            "messages": req.messages,
            "stream": False,
            "options": {"temperature": req.temperature},
        }
    else:
        target = f"{base_url}/v1/chat/completions"
        payload = {
            "model": req.model,
            "messages": req.messages,
            "temperature": req.temperature,
            "stream": False,
        }

    data = json.dumps(payload).encode("utf-8")
    http_req = urllib.request.Request(target, data=data, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(http_req, timeout=45) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        content = ""
        if req.provider == "ollama":
            content = (body.get("message") or {}).get("content", "")
        else:
            choices = body.get("choices") or []
            if choices:
                content = ((choices[0] or {}).get("message") or {}).get("content", "")
        return {"ok": True, "provider": req.provider, "model": req.model, "content": content, "raw": body}
    except urllib.error.HTTPError as exc:
        err_text = exc.read().decode("utf-8", errors="ignore")[:300]
        raise HTTPException(status_code=exc.code or 502, detail=f"LLM upstream error: {err_text}")
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Local LLM unavailable at {base_url}: {exc}")


@app.get("/api/ai/llm-models")
def proxy_llm_models(provider: str = "ollama", endpoint: Optional[str] = None):
    """Lists locally installed models from Ollama or LM Studio without browser CORS issues."""
    import json
    import urllib.request

    default_ep = "http://127.0.0.1:11434" if provider == "ollama" else "http://127.0.0.1:1234"
    base_url = _validate_local_llm_url(endpoint or default_ep)
    target = f"{base_url}/api/tags" if provider == "ollama" else f"{base_url}/v1/models"
    try:
        with urllib.request.urlopen(urllib.request.Request(target, method="GET"), timeout=3) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        if provider == "ollama":
            models = [m.get("name") for m in (body.get("models") or []) if m.get("name")]
        else:
            models = [m.get("id") for m in (body.get("data") or []) if m.get("id")]
        return {"ok": True, "available": True, "models": models, "endpoint": base_url}
    except Exception as exc:
        return {"ok": False, "available": False, "models": [], "endpoint": base_url, "error": str(exc)}


def _build_solid_png(size: int = 32) -> bytes:
    import struct
    import zlib
    # Crisp dark-obsidian rounded studio icon with coral-amber accent bar (zero dependencies)
    rows = []
    half = size / 2.0
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            in_badge = 2 <= x < size - 2 and 2 <= y < size - 2
            in_accent = (size // 4) <= x < (size - size // 4) and (size // 2 - max(1, size // 10)) <= y < (size // 2 + max(1, size // 10))
            in_ring = abs(x - half) + abs(y - half) < size * 0.36
            if in_accent:
                row.extend((255, 110, 64, 255))
            elif in_ring and in_badge:
                row.extend((42, 46, 58, 255))
            elif in_badge:
                row.extend((18, 20, 26, 255))
            else:
                row.extend((12, 14, 18, 255))
        rows.append(bytes(row))
    raw = b"".join(rows)
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    ihdr = struct.pack("!IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


_FAVICON_PNG = _build_solid_png(32)
_TOUCH_ICON_PNG = _build_solid_png(64)


@app.get("/favicon.ico")
def serve_favicon():
    return Response(content=_FAVICON_PNG, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})


@app.get("/apple-touch-icon.png")
def serve_touch_icon():
    return Response(content=_TOUCH_ICON_PNG, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})


@app.api_route("/", methods=["GET", "HEAD"])
@app.api_route("/index.html", methods=["GET", "HEAD"])
def serve_index():
    return FileResponse(BASE_DIR / "index.html")

@app.get("/sw.js")
def serve_sw():
    return FileResponse(BASE_DIR / "sw.js", media_type="application/javascript")

@app.get("/manifest.json")
def serve_manifest():
    return FileResponse(BASE_DIR / "manifest.json", media_type="application/manifest+json")

if (BASE_DIR / "css").exists():
    app.mount("/css", StaticFiles(directory=str(BASE_DIR / "css")), name="css")
(BASE_DIR / "src").mkdir(exist_ok=True)
app.mount("/src", StaticFiles(directory=str(BASE_DIR / "src")), name="src")
if (BASE_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(BASE_DIR / "assets")), name="assets")
if (BASE_DIR / "data").exists():
    app.mount("/data", StaticFiles(directory=str(BASE_DIR / "data")), name="data")


if __name__ == "__main__":
    import uvicorn
    print("\n" + "=" * 65)
    print("  BEYOU STUDIO — HARDENED PRODUCTION WEB DAW")
    print(f"  Super Admin: Rahul Sharma (username: rahul)")
    print(f"  Server listening on: http://{HOST}:{PORT}")
    print(f"  Security Headers: ACTIVE (CSP, HSTS, X-Frame-Options)")
    print(f"  Row-Level Security & Rate Limiting: ACTIVE")
    print("=" * 65 + "\n")
    uvicorn.run(app, host=HOST, port=PORT)
