"""CAS: 校内社团 and the CAS 负责人 (migration 0036).

Anyone applies to found a club; the CAS lead (the school's CAS teacher, set by the student
council president) approves or rejects it, fills in what the school decides (advisor, when,
where), changes a club's 社长 and closes it. Checked here — the tables have no policies. Who is
the CAS lead and their badge are kept by the database functions cas_*."""

from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.schemas.cas import CasMe, ClubApply, ClubRead, ClubSchoolInfo
from app.schemas.guide import CouncilPerson
from app.services import media as media_svc
from app.services.guide import find_people, people
from app.services.moderation import ensure_allowed
from app.supabase_client import get_supabase

_TABLE = "clubs"
_UNIQUE_VIOLATION = "23505"
_LIST_LIMIT = 300
# A rejected application stays in the applicant's list this long, with its reason.
_REJECTED_SHOWN = timedelta(days=30)

CAS_LEAD_REQUIRED = "cas_lead_required"
NAME_TAKEN = "club_name_taken"  # a waiting or running club has that name
ALREADY_PRESIDENT = "club_already_president"  # one waiting or running club per person
NOT_PENDING = "club_not_pending"
NOT_ACTIVE = "club_not_active"


# ---- who ---------------------------------------------------------------------------------------
def lead_id() -> str | None:
    return get_supabase().rpc("cas_lead", {}).execute().data or None


def is_lead(user_id: str) -> bool:
    return lead_id() == user_id


def _require_lead(user_id: str) -> None:
    if not is_lead(user_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=CAS_LEAD_REQUIRED)


def waiting() -> tuple[int, datetime | None]:
    """How many applications wait, and since when the oldest."""
    rows = (
        get_supabase().table(_TABLE).select("created_at").eq("status", "pending")
        .order("created_at").limit(_LIST_LIMIT).execute().data
        or []
    )
    return len(rows), (datetime.fromisoformat(rows[0]["created_at"]) if rows else None)


# ---- reading -----------------------------------------------------------------------------------
def _not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Club not found")


def _reads(rows: list[dict], private: bool = False) -> list[ClubRead]:
    """Clubs with their 社长 and logo; `private` adds the note to the lead and the reason."""
    found = people([r["president_id"] for r in rows if r.get("president_id")])
    logos = media_svc.fetch({r["logo_id"] for r in rows if r.get("logo_id")})
    out = []
    for r in rows:
        out.append(
            ClubRead(
                id=r["id"],
                name=r["name"],
                tagline=r["tagline"],
                intro=r["intro"],
                cas_types=r["cas_types"],
                logo=logos.get(r.get("logo_id") or ""),
                status=r["status"],
                president=found.get(r.get("president_id") or ""),
                advisor=r["advisor"],
                schedule=r["schedule"],
                place=r["place"],
                created_at=r["created_at"],
                decided_at=r.get("decided_at"),
                archived_at=r.get("archived_at"),
                note=r["note"] if private else None,
                reject_reason=r.get("reject_reason") if private else None,
            )
        )
    return out


def _fetch(club_id: str) -> dict:
    rows = get_supabase().table(_TABLE).select("*").eq("id", club_id).limit(1).execute().data
    if not rows:
        raise _not_found()
    return rows[0]


def list_clubs(archived: bool) -> list[ClubRead]:
    """Running clubs, by name; or the closed ones (往届社团), latest closed first."""
    q = get_supabase().table(_TABLE).select("*").eq("status", "archived" if archived else "active")
    q = q.order("archived_at", desc=True) if archived else q.order("name")
    return _reads(q.limit(_LIST_LIMIT).execute().data or [])


def me(user_id: str) -> CasMe:
    since = (datetime.now(UTC) - _REJECTED_SHOWN).strftime("%Y-%m-%dT%H:%M:%SZ")
    rows = (
        get_supabase().table(_TABLE).select("*").eq("applied_by", user_id)
        .or_(f"status.eq.pending,and(status.eq.rejected,decided_at.gte.{since})")
        .order("created_at", desc=True).limit(20).execute().data
        or []
    )
    out = CasMe(applications=_reads(rows, private=True))
    if is_lead(user_id):
        out.is_lead = True
        out.waiting = waiting()[0]
    return out


def list_applications(user_id: str) -> list[ClubRead]:
    """For the CAS lead: the applications waiting, oldest first."""
    _require_lead(user_id)
    rows = (
        get_supabase().table(_TABLE).select("*").eq("status", "pending")
        .order("created_at").limit(_LIST_LIMIT).execute().data
        or []
    )
    return _reads(rows, private=True)


# ---- writing -----------------------------------------------------------------------------------
def _conflict(exc: APIError) -> HTTPException:
    """A unique index said no: the name is taken, or the person already has a club."""
    if exc.code != _UNIQUE_VIOLATION:
        raise exc
    detail = ALREADY_PRESIDENT if "president" in (exc.message or "") else NAME_TAKEN
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def _check_logo(user_id: str, logo_id: str) -> None:
    rows = (
        get_supabase().table("media").select("owner_id,kind,moderation_flagged")
        .eq("id", logo_id).limit(1).execute().data
    )
    if not rows or rows[0]["owner_id"] != user_id or rows[0]["kind"] != "image" or (
        rows[0]["moderation_flagged"]
    ):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid logo")


def apply(user_id: str, payload: ClubApply) -> ClubRead:
    """Applies to found a club (409 club_name_taken / club_already_president). The name, line and
    intro are shown to everyone once approved: they go past moderation first."""
    ensure_allowed(payload.name, payload.tagline, payload.intro, payload.note)
    if payload.logo_id:
        _check_logo(user_id, str(payload.logo_id))
    try:
        rows = (
            get_supabase().table(_TABLE).insert({
                "name": payload.name,
                "tagline": payload.tagline,
                "intro": payload.intro,
                "cas_types": payload.cas_types,
                "logo_id": str(payload.logo_id) if payload.logo_id else None,
                "note": payload.note,
                "president_id": user_id,
                "applied_by": user_id,
            }).execute().data
        )
    except APIError as exc:
        raise _conflict(exc) from exc
    return _reads(rows, private=True)[0]


def withdraw(user_id: str, club_id: str) -> None:
    """The applicant takes back an application still waiting."""
    row = _fetch(club_id)
    if row["applied_by"] != user_id or row["status"] != "pending":
        raise _not_found()
    get_supabase().table(_TABLE).delete().eq("id", club_id).eq("status", "pending").execute()


def _decide(user_id: str, club_id: str, values: dict) -> ClubRead:
    _require_lead(user_id)
    rows = (
        get_supabase().table(_TABLE)
        .update({**values, "decided_at": datetime.now(UTC).isoformat(), "decided_by": user_id})
        .eq("id", club_id).eq("status", "pending").execute().data
    )
    if not rows:
        _fetch(club_id)  # 404 if it is gone
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=NOT_PENDING)
    return _reads(rows, private=True)[0]


def approve(user_id: str, club_id: str) -> ClubRead:
    return _decide(user_id, club_id, {"status": "active"})


def reject(user_id: str, club_id: str, reason: str) -> ClubRead:
    return _decide(user_id, club_id, {"status": "rejected", "reject_reason": reason})


def _update_active(club_id: str, values: dict) -> ClubRead:
    try:
        rows = (
            get_supabase().table(_TABLE).update(values)
            .eq("id", club_id).eq("status", "active").execute().data
        )
    except APIError as exc:
        raise _conflict(exc) from exc
    if not rows:
        _fetch(club_id)
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=NOT_ACTIVE)
    return _reads(rows)[0]


def set_school_info(user_id: str, club_id: str, payload: ClubSchoolInfo) -> ClubRead:
    """The CAS lead fills in the advisor, when and where."""
    _require_lead(user_id)
    return _update_active(club_id, payload.model_dump())


def set_president(user_id: str, club_id: str, president_id: str) -> ClubRead:
    """The CAS lead changes a club's 社长 (409 club_already_president if they run another)."""
    _require_lead(user_id)
    found = people([president_id])
    if president_id not in found:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return _update_active(club_id, {"president_id": president_id})


def archive(user_id: str, club_id: str) -> ClubRead:
    """The CAS lead closes a club (停办); it stays under 往届社团."""
    _require_lead(user_id)
    return _update_active(
        club_id, {"status": "archived", "archived_at": datetime.now(UTC).isoformat()}
    )


def search_people(user_id: str, query: str) -> list[CouncilPerson]:
    """People by name, for the CAS lead picking a club's 社长."""
    _require_lead(user_id)
    return find_people(query)
