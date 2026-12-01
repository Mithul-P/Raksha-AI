"""
auth_api.py
-----------
Investigator accounts, profile, activity log and the emergency-triage demo
feed. These used to live in the frontend's Express mock server, which meant
the React UI could only run behind that server. Moving them here lets the UI
be deployed as a plain static site (Vercel) talking to this one backend.

Everything is held in memory: accounts reset whenever the service restarts,
which is what a public demo wants. With DEMO_LOGIN_ENABLED=true (the default)
visitors can be signed in as a full-access Guest with no password.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile
from pydantic import BaseModel

router = APIRouter(prefix="/api")

JWT_SECRET = os.getenv("JWT_SECRET") or secrets.token_hex(32)
JWT_ALG = "HS256"
DEMO_LOGIN_ENABLED = os.getenv("DEMO_LOGIN_ENABLED", "true").lower() in ("1", "true", "yes")
# Prototype second factor; a real deployment would use TOTP per user.
MFA_CODE = os.getenv("MFA_DEMO_CODE", "123456")
GUEST_ID = "guest"


def _hash(password: str) -> str:
    salt = secrets.token_hex(8)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 120_000).hex()
    return f"{salt}${digest}"


def _check(password: str, stored: str) -> bool:
    salt, digest = stored.split("$", 1)
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 120_000).hex()
    return hmac.compare_digest(candidate, digest)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat().replace("+00:00", "Z")


def _user(uid: int, investigator_id: str, name: str, rank: str, department: str, unit: str,
          service_number: str, joined: str, station: str, role: str, password: str, mfa: bool,
          email: Optional[str] = None, phone: str = "+91 44 2345 0000") -> dict:
    return {
        "id": uid, "investigator_id": investigator_id, "full_name": name, "display_name": name,
        "official_email": email or f"{investigator_id.lower()}@tnpolice.example",
        "official_phone": phone, "rank": rank, "department": department, "unit": unit,
        "service_number": service_number, "date_of_joining": joined, "state": "Tamil Nadu",
        "district": "Chennai", "city": "Chennai", "commissionerate": "Greater Chennai",
        "police_station": station, "office_address": f"{station}, Chennai",
        "profile_photo": None, "role": role, "password_hash": _hash(password), "is_active": True,
        "mfa_enabled": mfa, "failed_login_attempts": 0, "locked_until": None,
        "created_at": "2025-06-01T09:00:00Z",
    }


_DEMO_PASSWORD = os.getenv("DEMO_ACCOUNT_PASSWORD", "demosecure@123")
USERS: list[dict] = [
    _user(1, GUEST_ID, "Guest Investigator", "Inspector", "Anti-Human Trafficking Unit", "AHTU Chennai",
          "GUEST-001", "2026-01-01", "KK Nagar PS", "Investigator", secrets.token_hex(16), False,
          email="guest@raksha.demo"),
    _user(2, "demo@example.com", "Demo Investigator", "Inspector", "Demo Access", "Demo Unit",
          "DEMO-001", "2026-01-01", "Demo PS", "Investigator", _DEMO_PASSWORD, False, email="demo@example.com"),
    _user(3, "ANL-001", "Alice Analyst", "Sub-Inspector", "Intelligence", "Crime Branch",
          "CB-3210", "2018-04-20", "CB-CID Headquarters", "Analyst", _DEMO_PASSWORD, True),
    _user(4, "AUD-001", "Bob Auditor", "Deputy Superintendent", "Internal Affairs", "Audit Bureau",
          "IA-8832", "2010-09-01", "DGP Office", "Auditor", _DEMO_PASSWORD, False),
]
AUDIT_LOG: list[dict] = []


def log_event(event_type: str, user_id: Optional[str], details: str) -> None:
    AUDIT_LOG.append({"timestamp": _iso(_now()), "event_type": event_type, "user_id": user_id, "details": details})
    del AUDIT_LOG[:-1000]


def _find(investigator_id: str) -> Optional[dict]:
    return next((u for u in USERS if u["investigator_id"] == investigator_id), None)


def _public(u: dict) -> dict:
    return {k: v for k, v in u.items() if k != "password_hash"}


def _claims(u: dict) -> dict:
    return {"id": u["id"], "investigator_id": u["investigator_id"], "role": u["role"],
            "name": u["full_name"], "department": u["department"]}


def _token(payload: dict, minutes: int) -> str:
    return jwt.encode({**payload, "exp": _now() + timedelta(minutes=minutes)}, JWT_SECRET, algorithm=JWT_ALG)


def current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        claims = jwt.decode(authorization[7:], JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Session expired, please sign in again")
    if claims.get("mfa_pending") or not _find(claims.get("investigator_id", "")):
        raise HTTPException(status_code=401, detail="Unauthorized")
    return claims


# ---------------------------------------------------------------------
# AUTH
# ---------------------------------------------------------------------

class LoginBody(BaseModel):
    username: str
    password: str


class MfaBody(BaseModel):
    mfa_token: str
    code: str


class SignupBody(BaseModel):
    username: str
    password: str
    full_name: str
    rank: Optional[str] = None
    department: Optional[str] = None


@router.get("/auth/config")
def auth_config():
    return {"demo_login_enabled": DEMO_LOGIN_ENABLED}


@router.post("/auth/guest")
def guest_login():
    if not DEMO_LOGIN_ENABLED:
        raise HTTPException(status_code=403, detail="Guest access is disabled")
    u = _find(GUEST_ID)
    log_event("LOGIN_SUCCESS", GUEST_ID, "Guest session started.")
    return {"token": _token(_claims(u), 12 * 60), "user": _claims(u)}


@router.post("/auth/login")
def login(body: LoginBody):
    u = _find(body.username)
    if not u or u["investigator_id"] == GUEST_ID:
        log_event("LOGIN_FAILURE", body.username, "Invalid Investigator ID or password.")
        raise HTTPException(status_code=401, detail="Invalid Investigator ID or password.")
    if u["locked_until"] and u["locked_until"] > time.time():
        log_event("LOGIN_FAILURE", body.username, "Account locked.")
        raise HTTPException(status_code=401, detail="Too many unsuccessful attempts. Please try again later.")
    if not _check(body.password, u["password_hash"]):
        u["failed_login_attempts"] += 1
        if u["failed_login_attempts"] >= 5:
            u["locked_until"] = time.time() + 15 * 60
            log_event("ACCOUNT_LOCKED", body.username, "5 failed login attempts.")
        log_event("LOGIN_FAILURE", body.username, "Invalid password.")
        raise HTTPException(status_code=401, detail="Invalid Investigator ID or password.")
    u["failed_login_attempts"] = 0
    u["locked_until"] = None
    if u["mfa_enabled"]:
        log_event("LOGIN_PARTIAL", body.username, "Password verified, pending MFA.")
        return {"mfa_required": True,
                "mfa_token": _token({"investigator_id": u["investigator_id"], "mfa_pending": True}, 5)}
    log_event("LOGIN_SUCCESS", body.username, "Successful login.")
    return {"token": _token(_claims(u), 8 * 60), "user": _claims(u)}


@router.post("/auth/mfa/verify")
def verify_mfa(body: MfaBody):
    try:
        claims = jwt.decode(body.mfa_token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="MFA session expired or invalid.")
    u = _find(claims.get("investigator_id", ""))
    if not claims.get("mfa_pending") or not u:
        raise HTTPException(status_code=400, detail="Invalid MFA session")
    if body.code != MFA_CODE:
        log_event("MFA_FAILURE", u["investigator_id"], "Invalid MFA code.")
        raise HTTPException(status_code=401, detail="Invalid verification code.")
    log_event("LOGIN_SUCCESS", u["investigator_id"], "Successful login via MFA.")
    return {"token": _token(_claims(u), 8 * 60), "user": _claims(u)}


@router.post("/auth/signup")
def signup(body: SignupBody):
    if _find(body.username):
        raise HTTPException(status_code=400, detail="Investigator ID or Email already exists.")
    if len(body.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters.")
    u = _user(len(USERS) + 1, body.username, body.full_name, body.rank or "Investigator",
              body.department or "Police Department", "Unassigned", f"REQ-{secrets.randbelow(10000):04d}",
              _now().date().isoformat(), "Pending", "Investigator", body.password, False,
              email=body.username if "@" in body.username else None)
    u["created_at"] = _iso(_now())
    USERS.append(u)
    log_event("ACCOUNT_CREATED", body.username, "New account registered via signup form.")
    return {"success": True}


@router.post("/auth/logout")
def logout(user: dict = Depends(current_user)):
    log_event("LOGOUT", user["investigator_id"], "User logged out.")
    return {"success": True}


@router.get("/auth/me")
def me(user: dict = Depends(current_user)):
    return {"user": _claims(_find(user["investigator_id"]))}


@router.get("/audit/logs")
def audit_logs(user: dict = Depends(current_user)):
    return list(reversed(AUDIT_LOG))[:200]


# ---------------------------------------------------------------------
# PROFILE
# ---------------------------------------------------------------------

EDITABLE = ["full_name", "display_name", "official_email", "official_phone", "unit", "office_address",
            "rank", "department", "state", "district", "city", "police_station"]


@router.get("/profile")
def get_profile(user: dict = Depends(current_user)):
    return _public(_find(user["investigator_id"]))


@router.patch("/profile")
def update_profile(body: dict, user: dict = Depends(current_user)):
    u = _find(user["investigator_id"])
    changed = [f for f in EDITABLE if f in body and isinstance(body[f], str) and body[f] != u[f]]
    for f in changed:
        u[f] = body[f][:200]
    if changed:
        log_event("PROFILE_UPDATED", u["investigator_id"], f"Changed fields: {', '.join(changed)}")
    return _public(u)


@router.get("/profile/activity")
def profile_activity(user: dict = Depends(current_user)):
    mine = [e for e in AUDIT_LOG if e["user_id"] == user["investigator_id"]]
    return list(reversed(mine))[:50]


class PasswordBody(BaseModel):
    currentPassword: str
    newPassword: str


@router.post("/profile/change-password")
def change_password(body: PasswordBody, user: dict = Depends(current_user)):
    u = _find(user["investigator_id"])
    if u["investigator_id"] == GUEST_ID:
        raise HTTPException(status_code=400, detail="The guest account has no password to change.")
    if not _check(body.currentPassword, u["password_hash"]):
        raise HTTPException(status_code=400, detail="Invalid current password")
    u["password_hash"] = _hash(body.newPassword)
    log_event("PASSWORD_CHANGED", u["investigator_id"], "Password changed.")
    return {"success": True}


@router.post("/profile/photo")
async def profile_photo(photo: UploadFile = File(...), user: dict = Depends(current_user)):
    u = _find(user["investigator_id"])
    data = await photo.read()
    if len(data) > 2_000_000 or not (photo.content_type or "").startswith("image/"):
        raise HTTPException(status_code=400, detail="Upload an image under 2 MB.")
    import base64
    u["profile_photo"] = f"data:{photo.content_type};base64,{base64.b64encode(data).decode()}"
    log_event("PROFILE_PHOTO_UPDATED", u["investigator_id"], "Profile photo updated.")
    return _public(u)


class MfaToggleBody(BaseModel):
    action: str
    password: Optional[str] = ""


@router.post("/profile/mfa")
def toggle_mfa(body: MfaToggleBody, user: dict = Depends(current_user)):
    u = _find(user["investigator_id"])
    if u["investigator_id"] != GUEST_ID and not _check(body.password or "", u["password_hash"]):
        raise HTTPException(status_code=400, detail="Invalid password")
    u["mfa_enabled"] = body.action == "enable"
    log_event("MFA_ENABLED" if u["mfa_enabled"] else "MFA_DISABLED", u["investigator_id"],
              f"MFA was {'enabled' if u['mfa_enabled'] else 'disabled'}.")
    return {"success": True, "profile": _public(u)}


# ---------------------------------------------------------------------
# EMERGENCY TRIAGE (demo feed)
# ---------------------------------------------------------------------
# Missing-person triage is a different data domain from the FIR/CDR/financial
# investigations in dataset_v2, so this feed is illustrative. Times are
# relative to "now" so the 24-hour clocks on the page stay live.

_BOOT = _now()


def _case(cid, case_id, kind, victim, hours_ago, location, update, reasons, timeline, score):
    reported = _BOOT - timedelta(hours=hours_ago)
    elapsed = (_now() - reported).total_seconds() / 3600
    status = "CRITICAL" if score >= 85 else "HIGH" if score >= 65 else "MEDIUM"
    return {
        "id": cid, "case_id": case_id, "type": kind, "victim": victim, "status": status, "score": score,
        "time_elapsed_hours": round(elapsed), "time_remaining_hours": max(0, round(24 - elapsed)),
        "reported_time": _iso(reported), "last_known_location": location, "last_update": update,
        "reasons": reasons, "timeline": timeline,
    }


@router.get("/emergency/cases")
def emergency_cases(user: dict = Depends(current_user)):
    return [
        _case("EMG-2026-089", "MP-2026-0182", "Missing Child", {"name": "Aarav S.", "age": 8, "gender": "M"}, 19,
              "Jeeva Park, KK Nagar", "Vehicle TN09 BX 4417 linked to an earlier trafficking FIR.",
              ["Minor involved", "19 hours since report", "Vehicle appears in case C0003",
               "Phone of interest active near last known location"],
              [{"time": "00:00", "event": "Case registered", "description": "Parent reported the child missing from the park."},
               {"time": "02:10", "event": "CCTV processed", "description": "Park gate camera shows a white van leaving at 18:42."},
               {"time": "06:30", "event": "Related entity", "description": "Number 9154303911 pinged the KK Nagar tower."},
               {"time": "14:05", "event": "Cross-case link", "description": "Van plate matches a vehicle in case C0003."},
               {"time": "18:20", "event": "Risk raised", "description": "Phone moved towards the Poonamallee bypass."}], 91),
        _case("EMG-2026-090", "MW-2026-0211", "Missing Woman", {"name": "Priya R.", "age": 24, "gender": "F"}, 12,
              "OMR Tech Park, Thoraipakkam", "Phone active in a new cell zone near Kelambakkam.",
              ["Sudden loss of contact", "Answered a Telegram job post linked to C0001",
               "Phone traced away from usual route"],
              [{"time": "00:00", "event": "Case registered", "description": "Flatmate reported her missing after a night shift."},
               {"time": "03:40", "event": "Cab trip extracted", "description": "Last ride ended 2 km short of home."},
               {"time": "09:15", "event": "Location ping", "description": "Phone pinged an industrial estate tower."}], 78),
        _case("EMG-2026-091", "MP-2026-0190", "Missing Teen", {"name": "Kavya M.", "age": 16, "gender": "F"}, 5,
              "Egmore railway station", "Instagram contact flagged by social media monitoring.",
              ["Minor involved", "Contacted by an account posting 'easy jobs abroad'"],
              [{"time": "00:00", "event": "Case registered", "description": "School reported her absent; family could not reach her."},
               {"time": "03:00", "event": "Social media link", "description": "Account matches a handle in case C0002."}], 64),
    ]


@router.get("/emergency/alerts")
def emergency_alerts(user: dict = Depends(current_user)):
    t = _now()
    return [
        {"id": "ALT-991", "case_id": "MP-2026-0182", "level": "CRITICAL", "timestamp": _iso(t - timedelta(minutes=18)),
         "title": "Cross-case vehicle connection",
         "what_changed": "Vehicle TN09 BX 4417 was seen on CCTV near the child's last known location.",
         "why_it_matters": "The same vehicle appears in case C0003 (human trafficking, T Nagar PS).",
         "evidence": [{"doc_id": "SUR0004", "type": "Surveillance report", "description": "Jeeva Park gate camera"},
                      {"doc_id": "C0003", "type": "Linked case", "description": "Vehicle record in trafficking FIR"}],
         "related_entities": ["Vehicle TN09 BX 4417", "Phone 9154303911"], "confidence": 94,
         "recommendation": "Alert checkposts on the Poonamallee bypass and dispatch the nearest patrol unit."},
        {"id": "ALT-990", "case_id": "MW-2026-0211", "level": "HIGH PRIORITY", "timestamp": _iso(t - timedelta(hours=2, minutes=5)),
         "title": "Suspicious location ping",
         "what_changed": "The missing woman's phone pinged a tower at an industrial estate in Kelambakkam.",
         "why_it_matters": "It is off her usual route, and she replied to a job post tied to case C0001.",
         "evidence": [{"doc_id": "CDR-882", "type": "Call records", "description": "Tower ping, Kelambakkam sector 2"},
                      {"doc_id": "POST000002", "type": "Social media", "description": "'Urgent requirement: hostess' post"}],
         "related_entities": ["Selvi Reddy", "Kelambakkam industrial estate"], "confidence": 86,
         "recommendation": "Ask the local station to check the estate and request live tower data."},
    ]
