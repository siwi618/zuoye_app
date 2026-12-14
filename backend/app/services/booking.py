"""场地预约 (migrations 0037, 0040): the big and small meeting rooms and the dance studio.

Anyone signed in books, first come first served: any half hours from 7:30 to 22:00 Beijing, within
one day. A 「本月每周 X」 is several rows sharing series_id, booked together or not at all. The
database's exclusion constraint keeps two bookings of a room from overlapping even when they are
made at the same moment; the check here only finds who is in the way and suggests other times.
The booker changes and cancels their own; the student council president cancels anyone's, with a
reason emailed to the booker. Checked here — the table has no policies."""

import logging
import uuid
from datetime import UTC, date, datetime, time, timedelta, timezone
from html import escape

import httpx
from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.config import get_settings
from app.schemas.booking import (
    ROOMS,
    BookingCreate,
    BookingDefaults,
    BookingFields,
    BookingRead,
    BookingRemoved,
    BookingUpdate,
    Room,
    Scope,
    Slot,
    SlotCheck,
)
from app.schemas.guide import CouncilPerson
from app.services.guide import council_role, find_people, people
from app.services.moderation import ensure_allowed
from app.supabase_client import get_supabase

log = logging.getLogger(__name__)

_TABLE = "room_bookings"
_EXCLUSION_VIOLATION = "23P01"
_FIELDS = (
    "id,series_id,room,starts_at,ends_at,title,booker_name,contact,member_ids,member_names,"
    "department,created_by"
)

BEIJING = timezone(timedelta(hours=8))  # no daylight saving
OPENS = time(7, 30)
CLOSES = time(22, 0)
# Times are booked in half hours (the teachers asked, 2026-12-12); 5-minute times are still
# accepted, so bookings made before then can still be changed.
STEP = timedelta(minutes=30)
_GRID = 5  # minutes
_MAX_AHEAD = timedelta(days=180)
_MAX_RANGE = timedelta(days=62)  # one listing
_PAST_SHOWN = 30
# Who sees what others' bookings are for (Ken, 2026-12-14): everyone else sees only the time, room,
# department and who booked it, so they know whom to ask; the title, contact and members go only
# to the booker, its members and the council's president and vice.
_SEES_ALL = ("president", "vice")

TAKEN = "booking_taken"  # someone else has (part of) that time
BAD_TIME = "booking_bad_time"  # not 5-minute steps within 7:30–22:00 of one day, or over
NOT_ALLOWED = "booking_not_allowed"  # not the booker (or, to cancel anyone's, the president)

# English names of the rooms, as on the site (emails are in English).
_ROOM_NAMES = {"large": "Big Meeting Room", "small": "Small Meeting Room", "dance": "Dance Studio"}
_DEPARTMENT_NAMES = {"ib": "IB", "alevel": "A-Level", "sifls": "SIFLS"}


# ---- times -------------------------------------------------------------------------------------
def _bj(t: datetime) -> datetime:
    if t.tzinfo is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=BAD_TIME)
    return t.astimezone(BEIJING)


def _day_bounds(d: date) -> tuple[datetime, datetime]:
    return datetime.combine(d, OPENS, BEIJING), datetime.combine(d, CLOSES, BEIJING)


def _check_slot(slot: Slot, now: datetime) -> None:
    """On the 5-minute grid, 7:30–22:00 of one Beijing day, not over yet, at most 180 days ahead."""
    s, e = _bj(slot.starts_at), _bj(slot.ends_at)
    opens, closes = _day_bounds(s.date())
    on_grid = all(t.second == 0 and t.microsecond == 0 and t.minute % _GRID == 0 for t in (s, e))
    if not on_grid or not (opens <= s < e <= closes) or e <= now or s > now + _MAX_AHEAD:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=BAD_TIME)


def _check_slots(slots: list[Slot], now: datetime) -> None:
    """Each slot is a bookable time; several are the weeks of one month, on different days."""
    for slot in slots:
        _check_slot(slot, now)
    days = [_bj(s.starts_at).date() for s in slots]
    if len(set(days)) != len(days) or any(
        (d.year, d.month) != (days[0].year, days[0].month) for d in days
    ):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=BAD_TIME)


def _overlaps(a0: datetime, a1: datetime, b0: datetime, b1: datetime) -> bool:
    return a0 < b1 and b0 < a1


def _iso(t: datetime) -> str:
    return t.astimezone(UTC).isoformat()


# ---- reading -----------------------------------------------------------------------------------
def _rows_between(start: datetime, end: datetime, room: str | None = None) -> list[dict]:
    """Bookings overlapping [start, end), by start."""
    q = (
        get_supabase().table(_TABLE).select(_FIELDS)
        .lt("starts_at", _iso(end)).gt("ends_at", _iso(start))
    )
    if room:
        q = q.eq("room", room)
    return q.order("starts_at").limit(2000).execute().data or []


def _reads(rows: list[dict], user_id: str) -> list[BookingRead]:
    """Bookings with their members' names and their place in their 「本月每周 X」."""
    found = people(list({m for r in rows for m in r.get("member_ids") or []}))
    series_ids = list({r["series_id"] for r in rows if r.get("series_id")})
    weeks: dict[str, list[str]] = {}
    if series_ids:
        for r in (
            get_supabase().table(_TABLE).select("id,series_id,starts_at")
            .in_("series_id", series_ids).order("starts_at").execute().data
            or []
        ):
            weeks.setdefault(r["series_id"], []).append(r["id"])
    insider = {r["id"] for r in rows if _inside(r, user_id)}
    sees_all = len(insider) == len(rows) or council_role(user_id) in _SEES_ALL
    out = []
    for r in rows:
        week = weeks.get(r.get("series_id") or "", [])
        hidden = not sees_all and r["id"] not in insider
        out.append(
            BookingRead(
                id=r["id"],
                room=r["room"],
                starts_at=r["starts_at"],
                ends_at=r["ends_at"],
                title="" if hidden else r["title"],
                booker_name=r["booker_name"],
                contact="" if hidden else r["contact"],
                members=[]
                if hidden
                else [found[m] for m in r.get("member_ids") or [] if m in found],
                member_names=[] if hidden else r.get("member_names") or [],
                hidden=hidden,
                department=r.get("department"),
                series_id=r.get("series_id"),
                series_index=week.index(r["id"]) + 1 if r["id"] in week else None,
                series_total=len(week) or None,
                mine=r["created_by"] == user_id,
            )
        )
    return out


def _inside(row: dict, user_id: str) -> bool:
    """The caller booked it or is one of its members."""
    return row["created_by"] == user_id or user_id in (row.get("member_ids") or [])


def list_between(user_id: str, start: datetime, end: datetime) -> list[BookingRead]:
    """Every room's bookings overlapping [start, end) (at most 62 days)."""
    if end <= start or end - start > _MAX_RANGE:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=BAD_TIME)
    return _reads(_rows_between(start, end), user_id)


def mine(user_id: str, past: bool) -> list[BookingRead]:
    """The caller's bookings and those they are a member of: the ones not over yet, earliest
    first; or (past) the latest 30 that are over, latest first."""
    now = _iso(datetime.now(UTC))
    q = get_supabase().table(_TABLE).select(_FIELDS).or_(
        f"created_by.eq.{user_id},member_ids.cs.{{{user_id}}}"
    )
    if past:
        q = q.lte("ends_at", now).order("starts_at", desc=True).limit(_PAST_SHOWN)
    else:
        q = q.gt("ends_at", now).order("starts_at").limit(500)
    return _reads(q.execute().data or [], user_id)


def defaults(user_id: str, email: str | None) -> BookingDefaults:
    """The name, contact and department of the caller's last booking, or their nickname and
    email."""
    rows = (
        get_supabase().table(_TABLE).select("booker_name,contact,department")
        .eq("created_by", user_id)
        .order("created_at", desc=True).limit(1).execute().data
    )
    if rows:
        return BookingDefaults(**rows[0])
    me = people([user_id]).get(user_id)
    if not email:
        email = get_supabase().auth.admin.get_user_by_id(user_id).user.email
    name = me.display_name if me else ""
    return BookingDefaults(booker_name=name[:30], contact=(email or "")[:60])


def search_people(query: str) -> list[CouncilPerson]:
    return find_people(query)


# ---- checking ----------------------------------------------------------------------------------
def _nearest(
    busy: list[tuple[datetime, datetime]], want: tuple[datetime, datetime], now: datetime
) -> tuple[Slot | None, Slot | None]:
    """The free times of the same length nearest before and after `want`, the same day, in
    half-hour steps from 7:30 to 22:00 and not over yet."""
    start, end = want
    length = end - start
    opens, closes = _day_bounds(start.date())
    # Can't start in the past: the first step from now on.
    earliest = max(opens, now.astimezone(BEIJING))
    if earliest > opens:
        steps = -(-(earliest - opens) // STEP)
        earliest = opens + steps * STEP

    def free(s: datetime) -> bool:
        return s >= earliest and s + length <= closes and not any(
            _overlaps(s, s + length, b0, b1) for b0, b1 in busy
        )

    # Half hours from opening time (7:30, 8:00, …), whatever time was asked for.
    before = after = None
    s = opens + ((start - opens) // STEP) * STEP
    if s == start:
        s -= STEP
    while s >= opens:
        if free(s):
            before = Slot(starts_at=s, ends_at=s + length)
            break
        s -= STEP
    s = opens + ((start - opens) // STEP + 1) * STEP
    while s + length <= closes:
        if free(s):
            after = Slot(starts_at=s, ends_at=s + length)
            break
        s += STEP
    return before, after


def check(
    user_id: str, room: Room, slots: list[Slot], ignore_ids: list[str]
) -> list[SlotCheck]:
    """For each slot: who is in the way, and if anyone is, the nearest free times that day and the
    other rooms free then."""
    now = datetime.now(UTC)
    for slot in slots:
        _check_slot(slot, now)
    ignore = set(ignore_ids)
    out = []
    for slot in slots:
        s, e = _bj(slot.starts_at), _bj(slot.ends_at)
        opens, closes = _day_bounds(s.date())
        day = [r for r in _rows_between(opens, closes) if r["id"] not in ignore]
        spans = [
            (r, datetime.fromisoformat(r["starts_at"]), datetime.fromisoformat(r["ends_at"]))
            for r in day
        ]
        here = [x for x in spans if x[0]["room"] == room]
        clash = [r for r, b0, b1 in here if _overlaps(s, e, b0, b1)]
        result = SlotCheck(conflicts=_reads(clash, user_id))
        if clash:
            result.before, result.after = _nearest([(b0, b1) for _, b0, b1 in here], (s, e), now)
            result.free_rooms = [
                other for other in ROOMS
                if other != room
                and not any(r["room"] == other and _overlaps(s, e, b0, b1) for r, b0, b1 in spans)
            ]
        out.append(result)
    return out


# ---- writing -----------------------------------------------------------------------------------
def _fields(user_id: str, payload: BookingFields) -> dict:
    """The shared fields, past moderation (everyone signed in sees them), with members who are
    still on the site (not the booker themselves)."""
    ensure_allowed(payload.title, payload.booker_name, payload.contact, *payload.member_names)
    ids = list(dict.fromkeys(str(m) for m in payload.member_ids if str(m) != user_id))
    found = people(ids)
    return {
        "title": payload.title,
        "booker_name": payload.booker_name,
        "contact": payload.contact,
        "member_ids": [m for m in ids if m in found],
        "member_names": list(dict.fromkeys(payload.member_names)),
        "department": payload.department,
    }


def _taken(exc: APIError) -> HTTPException:
    if exc.code != _EXCLUSION_VIOLATION:
        raise exc
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=TAKEN)


def create(user_id: str, payload: BookingCreate) -> list[BookingRead]:
    """Books one slot or the weeks of a 「本月每周 X」, all or none (409 booking_taken)."""
    _check_slots(payload.slots, datetime.now(UTC))
    fields = _fields(user_id, payload)
    series = None
    if len(payload.slots) > 1:
        series = str(uuid.uuid4())
    rows = [
        {
            **fields,
            "room": payload.room,
            "starts_at": _iso(slot.starts_at),
            "ends_at": _iso(slot.ends_at),
            "series_id": series,
            "created_by": user_id,
        }
        for slot in sorted(payload.slots, key=lambda x: x.starts_at)
    ]
    try:
        saved = get_supabase().table(_TABLE).insert(rows).execute().data or []
    except APIError as exc:
        raise _taken(exc) from exc
    return _reads(saved, user_id)


def _fetch(booking_id: str) -> dict:
    rows = (
        get_supabase().table(_TABLE).select(_FIELDS + ",created_at").eq("id", booking_id)
        .limit(1).execute().data
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    return rows[0]


def _scope_rows(row: dict, scope: Scope) -> list[dict]:
    """The booking, or (following) it and the later weeks of its 「本月每周 X」."""
    if scope == "one" or not row.get("series_id"):
        return [row]
    return (
        get_supabase().table(_TABLE).select(_FIELDS + ",created_at")
        .eq("series_id", row["series_id"]).gte("starts_at", row["starts_at"])
        .order("starts_at").execute().data
        or [row]
    )


def _require_owner(user_id: str, row: dict) -> None:
    if row["created_by"] != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=NOT_ALLOWED)


def update(user_id: str, booking_id: str, payload: BookingUpdate) -> list[BookingRead]:
    """The booker changes a booking, or it and the later weeks of its series, which take the same
    room and clock times on their own days (409 booking_taken)."""
    row = _fetch(booking_id)
    _require_owner(user_id, row)
    now = datetime.now(UTC)
    targets = _scope_rows(row, payload.scope)
    s, e = _bj(payload.starts_at), _bj(payload.ends_at)
    if len(targets) > 1 and s.date() != _bj(datetime.fromisoformat(row["starts_at"])).date():
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=BAD_TIME)
    fields = _fields(user_id, payload)
    rows = []
    for t in targets:
        day = _bj(datetime.fromisoformat(t["starts_at"])).date()
        slot = Slot(
            starts_at=datetime.combine(day, s.timetz()),
            ends_at=datetime.combine(day, e.timetz()),
        )
        _check_slot(slot, now)
        rows.append({
            **t,
            **fields,
            "room": payload.room,
            "starts_at": _iso(slot.starts_at),
            "ends_at": _iso(slot.ends_at),
        })
    try:
        # One statement, so the weeks change together or not at all.
        saved = get_supabase().table(_TABLE).upsert(rows, on_conflict="id").execute().data or []
    except APIError as exc:
        raise _taken(exc) from exc
    saved.sort(key=lambda r: r["starts_at"])
    return _reads(saved, user_id)


def delete(user_id: str, booking_id: str, scope: Scope) -> None:
    """The booker cancels a booking, or it and the later weeks of its series."""
    row = _fetch(booking_id)
    _require_owner(user_id, row)
    ids = [r["id"] for r in _scope_rows(row, scope)]
    get_supabase().table(_TABLE).delete().in_("id", ids).execute()


def remove(user_id: str, booking_id: str, scope: Scope, reason: str) -> BookingRemoved:
    """The student council president cancels someone's booking (or it and the later weeks of its
    series), and the booker is emailed which, by whom and why. Says whether the email went, so
    the president knows to tell them some other way when it didn't."""
    if council_role(user_id) != "president":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=NOT_ALLOWED)
    row = _fetch(booking_id)
    targets = _scope_rows(row, scope)
    get_supabase().table(_TABLE).delete().in_("id", [r["id"] for r in targets]).execute()
    if row["created_by"] == user_id:
        return BookingRemoved(email="own")
    return _email_removed(row["created_by"], targets, reason)


def _when(r: dict) -> str:
    s = _bj(datetime.fromisoformat(r["starts_at"]))
    e = _bj(datetime.fromisoformat(r["ends_at"]))
    return f"{s:%A} {s.day} {s:%B}, {s:%H:%M}–{e:%H:%M}"


def _email_removed(booker_id: str, rows: list[dict], reason: str) -> BookingRemoved:
    """Tell the booker their booking was cancelled by the president, and why. Best effort: the
    cancellation stands whether or not the email goes; the outcome is returned."""
    key = get_settings().resend_api_key
    if not key:
        log.error("booking removal email: RESEND_API_KEY is not set")
        return BookingRemoved(email="no_key")
    try:
        email = get_supabase().auth.admin.get_user_by_id(booker_id).user.email
    except Exception as exc:  # noqa: BLE001 — no address, no email
        log.exception("booking removal: no email for %s", booker_id)
        return BookingRemoved(email="no_address", detail=str(exc)[:200])
    if not email:
        return BookingRemoved(email="no_address")
    first = rows[0]
    room = _ROOM_NAMES.get(first["room"], first["room"])
    whens = [_when(r) for r in rows]
    link = "https://studycoral.com/booking"
    times = "this booking" if len(whens) == 1 else f"these {len(whens)} bookings"
    dept = _DEPARTMENT_NAMES.get(first.get("department") or "")
    meeting = f"the {dept} meeting" if dept else "the meeting"
    subject = (
        f'Coral Study: your booking "{first["title"]}" '
        f"({f'{dept}, ' if dept else ''}{room}) was cancelled"
    )
    text = (
        f"Hi {first['booker_name']},\n\nThe student council president cancelled {times} "
        f'of the {room} for {meeting} "{first["title"]}" on Coral Study (Beijing time):\n'
        + "\n".join(f"- {w}" for w in whens)
        + f"\n\nReason: {reason}\n\nYou can book again if you need to: {link}"
    )
    html = (
        f"<p>Hi {escape(first['booker_name'])},</p>"
        f"<p>The student council president cancelled {times} of the <b>{room}</b> for "
        f"{meeting} <b>“{escape(first['title'])}”</b> on Coral Study (Beijing time):</p>"
        "<ul>" + "".join(f"<li>{w}</li>" for w in whens) + "</ul>"
        f"<p>Reason: {escape(reason)}</p>"
        f'<p><a href="{link}">Book again if you need to</a></p>'
    )
    try:
        res = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {key}"},
            json={
                "from": "Coral Study <noreply@studycoral.com>",
                "to": [email],
                "subject": subject,
                "text": text,
                "html": html,
            },
            timeout=10.0,
        )
    except httpx.HTTPError as exc:
        log.exception("booking removal email failed")
        return BookingRemoved(email="failed", detail=str(exc)[:200])
    if res.status_code >= 300:
        log.error("booking removal email failed %s %s", res.status_code, res.text)
        return BookingRemoved(email="failed", detail=f"{res.status_code} {res.text}"[:200])
    return BookingRemoved(email="sent")
