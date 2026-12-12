"""意见箱 (migration 0041): anyone tells the site what's wrong or what they'd like; the site
maintainers (at most 3) read them, set where each stands and reply.

Anonymous ones keep no account: user_id is left empty, the screenshot's path has no account in
it, and the daily limits are counted under hashed keys in a table that never points at a
suggestion. Not signed in = anonymous.

Limits a day: anonymous ones 3 per device and 30 per network (a school shares one); with a name,
10 per account. Counted before anything else, so a flood stops cheaply."""

import hashlib
import hmac
import logging
import uuid
from datetime import UTC, datetime, timedelta, timezone
from html import escape

import httpx
from fastapi import HTTPException, UploadFile, status

from app.config import get_settings
from app.schemas.guide import CouncilPerson
from app.schemas.suggestions import (
    Kind,
    Maintainer,
    SuggestionInfo,
    SuggestionList,
    SuggestionMine,
    SuggestionRead,
    SuggestionSaved,
    SuggestionSent,
    SuggestionStatus,
    SuggestionUpdate,
)
from app.services.guide import find_people, people
from app.services.moderation import CONTENT_REJECTED, check_media, ensure_allowed
from app.supabase_client import get_supabase

log = logging.getLogger(__name__)

_TABLE = "suggestions"
BUCKET = "suggestions"
_FIELDS = (
    "id,kind,body,page,device,screenshot,user_id,status,reply,replied_by,replied_at,created_at"
)
_IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
_LIST_LIMIT = 200
_MINE_LIMIT = 50
_LINK_SECONDS = 3600
BEIJING = timezone(timedelta(hours=8))

PER_DEVICE = 3  # anonymous, a day
PER_NETWORK = 30  # not signed in, a day
PER_ACCOUNT = 10  # a day

TOO_MANY = "suggestion_too_many"
NOT_MAINTAINER = "maintainer_required"
EMPTY = "suggestion_empty"
_ADD_ERRORS = {
    "not_allowed": (status.HTTP_403_FORBIDDEN, NOT_MAINTAINER),
    "unknown": (status.HTTP_404_NOT_FOUND, "user_not_found"),
    "already": (status.HTTP_409_CONFLICT, "maintainer_already"),
    "full": (status.HTTP_409_CONFLICT, "maintainers_full"),
}
_REMOVE_ERRORS = {
    "not_allowed": (status.HTTP_403_FORBIDDEN, NOT_MAINTAINER),
    "unknown": (status.HTTP_404_NOT_FOUND, "user_not_found"),
    "last": (status.HTTP_409_CONFLICT, "maintainer_last"),
}
# How where it stands reads in the email (emails are in English).
_STATUS_WORDS = {"new": "received", "doing": "being worked on", "done": "done",
                 "declined": "not planned for now"}


# ---- who --------------------------------------------------------------------------------------
def is_maintainer(user_id: str) -> bool:
    return bool(get_supabase().rpc("is_site_maintainer", {"p_user": user_id}).execute().data)


def _require_maintainer(user_id: str) -> None:
    if not is_maintainer(user_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=NOT_MAINTAINER)


def _maintainer_rows() -> list[dict]:
    return (
        get_supabase().table("appointments").select("user_id,started_at")
        .eq("role", "site_maintainer").is_("ended_at", "null").order("started_at")
        .execute().data
        or []
    )


def info() -> SuggestionInfo:
    rows = _maintainer_rows()
    found = people([r["user_id"] for r in rows])
    return SuggestionInfo(
        maintainers=[found[r["user_id"]].display_name for r in rows if r["user_id"] in found]
    )


def maintainers(user_id: str) -> list[Maintainer]:
    _require_maintainer(user_id)
    rows = _maintainer_rows()
    found = people([r["user_id"] for r in rows])
    return [
        Maintainer(person=found[r["user_id"]], since=r["started_at"])
        for r in rows if r["user_id"] in found
    ]


def add_maintainer(user_id: str, new_id: str) -> list[Maintainer]:
    res = get_supabase().rpc(
        "site_maintainer_add", {"p_by": user_id, "p_user": new_id}
    ).execute().data
    if res in _ADD_ERRORS:
        code, detail = _ADD_ERRORS[res]
        raise HTTPException(status_code=code, detail=detail)
    return maintainers(user_id)


def remove_maintainer(user_id: str, gone_id: str) -> list[Maintainer]:
    """Removes a maintainer (oneself too: then the list comes back empty for the caller)."""
    res = get_supabase().rpc(
        "site_maintainer_remove", {"p_by": user_id, "p_user": gone_id}
    ).execute().data
    if res in _REMOVE_ERRORS:
        code, detail = _REMOVE_ERRORS[res]
        raise HTTPException(status_code=code, detail=detail)
    return maintainers(user_id) if gone_id != user_id else []


def search_people(user_id: str, query: str) -> list[CouncilPerson]:
    _require_maintainer(user_id)
    return find_people(query)


# ---- sending ----------------------------------------------------------------------------------
def _hash(kind: str, value: str) -> str:
    """A key for counting that can't be turned back into the device, network or account."""
    secret = (get_settings().supabase_service_role_key or "coral-study").encode()
    return kind + ":" + hmac.new(secret, value.encode(), hashlib.sha256).hexdigest()[:32]


def _take_quota(user_id: str | None, anonymous: bool, device_key: str, ip: str | None) -> None:
    """Anonymous ones are counted by device and network only, never by account: not even the
    counts can tie one to whoever sent it."""
    if anonymous:
        keys = [_hash("dev", device_key), _hash("ip", ip or "unknown")]
        limits = [PER_DEVICE, PER_NETWORK]
    else:
        keys, limits = [_hash("user", user_id or "")], [PER_ACCOUNT]
    ok = get_supabase().rpc(
        "suggestion_take_quota", {"p_keys": keys, "p_limits": limits}
    ).execute().data
    if not ok:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=TOO_MANY)


def _store_screenshot(file: UploadFile) -> str:
    mime_type = (file.content_type or "").lower()
    if mime_type not in _IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="unsupported_media_type"
        )
    data = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="file_too_large"
        )
    if check_media("image", mime_type, data) is False:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=CONTENT_REJECTED
        )
    path = f"{uuid.uuid4()}.{_IMAGE_TYPES[mime_type]}"  # nothing about who sent it
    get_supabase().storage.from_(BUCKET).upload(path, data, {"content-type": mime_type})
    return path


def send(
    user_id: str | None,
    *,
    kind: Kind,
    body: str,
    page: str | None,
    device: str | None,
    anonymous: bool,
    device_key: str,
    ip: str | None,
    screenshot: UploadFile | None,
) -> SuggestionSent:
    """Stores one (429 suggestion_too_many past the day's limit; 422 content_rejected)."""
    anonymous = anonymous or not user_id
    body = body.strip()
    if not body:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=EMPTY)
    _take_quota(user_id, anonymous, device_key, ip)
    moderated = ensure_allowed(body)
    path = _store_screenshot(screenshot) if screenshot is not None else None
    row = (
        get_supabase().table(_TABLE).insert({
            "kind": kind,
            "body": body,
            "page": (page or "").strip()[:200] or None,
            "device": (device or "").strip()[:120] or None,
            "screenshot": path,
            "user_id": None if anonymous else user_id,
            "moderated": moderated,
        }).execute().data
    )[0]
    return SuggestionSent(id=row["id"], anonymous=anonymous)


# ---- the sender's own -------------------------------------------------------------------------
def mine(user_id: str) -> list[SuggestionMine]:
    rows = (
        get_supabase().table(_TABLE)
        .select("id,kind,body,status,reply,replied_at,created_at,unseen")
        .eq("user_id", user_id).order("created_at", desc=True).limit(_MINE_LIMIT)
        .execute().data
        or []
    )
    return [SuggestionMine(**r) for r in rows]


def mark_seen(user_id: str) -> None:
    get_supabase().table(_TABLE).update({"unseen": False}).eq("user_id", user_id).eq(
        "unseen", True
    ).execute()


def status_of(user_id: str) -> SuggestionStatus:
    unseen = (
        get_supabase().table(_TABLE).select("id", count="exact").eq("user_id", user_id)
        .eq("unseen", True).limit(1).execute().count
        or 0
    )
    if not is_maintainer(user_id):
        return SuggestionStatus(maintainer=False, unseen=unseen)
    waiting = (
        get_supabase().table(_TABLE).select("id", count="exact").eq("status", "new")
        .limit(1).execute().count
        or 0
    )
    return SuggestionStatus(maintainer=True, waiting=waiting, unseen=unseen)


# ---- maintainers ------------------------------------------------------------------------------
def _links(paths: list[str]) -> dict[str, str]:
    if not paths:
        return {}
    try:
        got = get_supabase().storage.from_(BUCKET).create_signed_urls(paths, _LINK_SECONDS)
    except Exception:  # noqa: BLE001 — a missing picture shouldn't hide the list
        log.exception("suggestion screenshot links failed")
        return {}
    base = get_settings().supabase_url.rstrip("/") + "/storage/v1"
    out = {}
    for g in got:
        url = g.get("signedURL") or g.get("signedUrl")
        if url:
            out[g["path"]] = url if url.startswith("http") else base + url
    return out


def _reads(rows: list[dict]) -> list[SuggestionRead]:
    found = people(list({
        u for r in rows for u in (r.get("user_id"), r.get("replied_by")) if u
    }))
    links = _links([r["screenshot"] for r in rows if r.get("screenshot")])
    return [
        SuggestionRead(
            id=r["id"],
            kind=r["kind"],
            body=r["body"],
            page=r.get("page"),
            device=r.get("device"),
            screenshot_url=links.get(r.get("screenshot") or ""),
            sender=found.get(r.get("user_id") or ""),
            status=r["status"],
            reply=r.get("reply"),
            replied_by=found.get(r.get("replied_by") or ""),
            replied_at=r.get("replied_at"),
            created_at=r["created_at"],
        )
        for r in rows
    ]


def list_all(user_id: str, which: str | None) -> SuggestionList:
    """The latest 200 (of one status, or all), newest first, and how many of each status."""
    _require_maintainer(user_id)
    q = get_supabase().table(_TABLE).select(_FIELDS)
    if which:
        q = q.eq("status", which)
    rows = q.order("created_at", desc=True).limit(_LIST_LIMIT).execute().data or []
    counts = {}
    for s in ("new", "doing", "done", "declined"):
        counts[s] = (
            get_supabase().table(_TABLE).select("id", count="exact").eq("status", s)
            .limit(1).execute().count
            or 0
        )
    return SuggestionList(items=_reads(rows), counts=counts)


def update(user_id: str, suggestion_id: int, payload: SuggestionUpdate) -> SuggestionSaved:
    """Sets where it stands and/or replies. The sender (if not anonymous) gets a red dot for
    either, and an email for a reply."""
    _require_maintainer(user_id)
    rows = (
        get_supabase().table(_TABLE).select(_FIELDS).eq("id", suggestion_id).limit(1)
        .execute().data
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="suggestion_not_found")
    row = rows[0]
    now = datetime.now(UTC).isoformat()
    changes: dict = {}
    if payload.status and payload.status != row["status"]:
        changes["status"] = payload.status
    reply = payload.reply or None
    if payload.reply is not None and reply != row.get("reply"):
        changes.update(reply=reply, replied_by=user_id if reply else None,
                       replied_at=now if reply else None)
    if not changes:
        return SuggestionSaved(item=_reads([row])[0], email="none")
    changes["updated_at"] = now
    if row.get("user_id"):
        changes["unseen"] = True
    saved = (
        get_supabase().table(_TABLE).update(changes).eq("id", suggestion_id).execute().data
    )[0]
    item = _reads([saved])[0]
    if not (reply and "reply" in changes and row.get("user_id")):
        return SuggestionSaved(item=item, email="none")
    email, detail = _email_reply(row["user_id"], saved, user_id)
    return SuggestionSaved(item=item, email=email, detail=detail)


def _email_reply(sender_id: str, row: dict, maintainer_id: str) -> tuple[str, str | None]:
    """Best effort: the reply stands whether or not the email goes."""
    key = get_settings().resend_api_key
    if not key:
        log.error("suggestion reply email: RESEND_API_KEY is not set")
        return "no_key", None
    try:
        email = get_supabase().auth.admin.get_user_by_id(sender_id).user.email
    except Exception as exc:  # noqa: BLE001 — no address, no email
        log.exception("suggestion reply: no email for %s", sender_id)
        return "no_address", str(exc)[:200]
    if not email:
        return "no_address", None
    found = people([sender_id, maintainer_id])
    name = found[sender_id].display_name if sender_id in found else "there"
    by = found[maintainer_id].display_name if maintainer_id in found else "The site maintainer"
    sent_on = datetime.fromisoformat(row["created_at"]).astimezone(BEIJING).strftime("%-d %B")
    body = row["body"] if len(row["body"]) <= 300 else row["body"][:300] + "…"
    where = _STATUS_WORDS.get(row["status"], row["status"])
    link = "https://studycoral.com"
    text = (
        f"Hi {name},\n\n{by}, who looks after Coral Study, replied to the feedback you sent on "
        f"{sent_on}:\n\n> {body}\n\n{row['reply']}\n\nIt is now marked {where}.\n\n"
        f"You can see all you've sent under the feedback button at the bottom right of "
        f"{link}."
    )
    html = (
        f"<p>Hi {escape(name)},</p>"
        f"<p>{escape(by)}, who looks after Coral Study, replied to the feedback you sent on "
        f"{sent_on}:</p>"
        f'<blockquote style="color:#666;border-left:3px solid #ddd;margin:0;padding-left:10px">'
        f"{escape(body)}</blockquote>"
        f'<p style="font-size:15px">{escape(row["reply"])}</p>'
        f"<p>It is now marked <b>{where}</b>.</p>"
        f'<p><a href="{link}">You can see all you\'ve sent</a> under the feedback button at the '
        f"bottom right of the site.</p>"
    )
    try:
        res = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {key}"},
            json={
                "from": "Coral Study <noreply@studycoral.com>",
                "to": [email],
                "subject": "Coral Study: a reply to your feedback",
                "text": text,
                "html": html,
            },
            timeout=10.0,
        )
    except httpx.HTTPError as exc:
        log.exception("suggestion reply email failed")
        return "failed", str(exc)[:200]
    if res.status_code >= 300:
        log.error("suggestion reply email failed %s %s", res.status_code, res.text)
        return "failed", f"{res.status_code} {res.text}"[:200]
    return "sent", None
