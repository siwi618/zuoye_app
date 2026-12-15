"""主页广告位 (migration 0044): which banners the home page shows, and the council's ads.

The rules (Ken, 2026-12-15), so the slot runs itself:
- system ads (the month's champion, new-feature notices) need no review;
- a council member puts up one of the council's events; the president or vice reviews it, unless
  whoever posted has had 2 approved since their last takedown (a takedown sends them back to
  review); an ad waiting a day emails the president and vice (the Worker, once per ad), and never
  goes up by itself;
- an event's ad shows from at most 14 days before its first day until its last day; at most 2 a
  week per person;
- the home page shows at most 5 (Ken 12-15; was 3): today's events first, then the champion,
  the coming events (the nearest first), then notices; at most 2 from the council at once (1 per
  club once clubs post);
- an ad at least 30 people saw and more than half of them closed (✕) goes to the back;
- 3 reports hide an ad until the president or vice looks.
"""

from datetime import UTC, date, datetime, timedelta, timezone

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.schemas.ads import (
    AdCreate,
    AdManaged,
    AdReview,
    Champion,
    CheerState,
    CouncilAds,
    HomeAd,
    SystemAdRead,
)
from app.services.guide import COUNCIL_REQUIRED, council_role, people
from app.services.moderation import ensure_allowed
from app.supabase_client import get_supabase

_ADS = "home_ads"
_SEEN = "home_ad_seen"
_CHEERS = "home_ad_cheers"
_REPORTS = "home_ad_reports"
_UNIQUE_VIOLATION = "23505"
_BEIJING = timezone(timedelta(hours=8))
_LEADERS = ("president", "vice")

SHOWN = 5  # Ken 12-15: up to 5 at once (was 3); may grow
ORG_CAP = {"council": 2, "system": 2}  # at most this many at once from each
LEAD_DAYS = 14  # an event's ad goes up at most this many days before it
WEEKLY = 2  # ads one person may post in 7 days
TRUST_AFTER = 2  # approved ads (since the last takedown) after which no review is needed
REPORTS_TO_HIDE = 3
DEMOTE_MIN_SEEN = 30
DEMOTE_SHARE = 0.5

# Errors the frontend turns into words (api/client.ts KNOWN_ERRORS).
NOT_FOUND = "ad_not_found"
EVENT_DATES = "ad_event_dates"  # the event has no days set, or they are over
BAD_DATES = "ad_bad_dates"  # show_from outside [14 days before, the last day]
WEEKLY_LIMIT = "ad_weekly_limit"
EVENT_TAKEN = "ad_event_taken"  # the event already has an ad up or waiting
BAD_STATE = "ad_bad_state"  # e.g. approving one already taken down
NOT_YOURS = "ad_not_yours"


def _today() -> date:
    return datetime.now(_BEIJING).date()


def _err(code: int, detail: str) -> HTTPException:
    return HTTPException(status_code=code, detail=detail)


def _d(value: str | None) -> date | None:
    return date.fromisoformat(value) if value else None


def _events(ids: list[str]) -> dict[str, dict]:
    if not ids:
        return {}
    rows = (
        get_supabase().table("guide_events").select("id,title,open_from,open_to")
        .in_("id", ids).execute().data
        or []
    )
    return {r["id"]: r for r in rows}


def _window(ad: dict, event: dict | None) -> tuple[date, date] | None:
    """The Beijing days an ad may be on the home page, or None if it may not be (an event with
    no days)."""
    start = date.fromisoformat(ad["show_from"])
    if ad["kind"] != "event":
        return start, date.fromisoformat(ad["show_to"])
    lo, hi = _d((event or {}).get("open_from")), _d((event or {}).get("open_to"))
    if not lo or not hi:
        return None
    return max(start, lo - timedelta(days=LEAD_DAYS)), hi


def _counts(table: str, ids: list[str]) -> list[dict]:
    if not ids:
        return []
    cols = "ad_id,user_id,dismissed_at" if table == _SEEN else "ad_id,user_id"
    return get_supabase().table(table).select(cols).in_("ad_id", ids).execute().data or []


# ---- the home page -----------------------------------------------------------------------------
def home(user_id: str) -> list[HomeAd]:
    today = _today()
    rows = (
        get_supabase().table(_ADS).select("*")
        .eq("status", "approved").lte("show_from", today.isoformat())
        .execute().data
        or []
    )
    events = _events([r["guide_event_id"] for r in rows if r.get("guide_event_id")])
    live = []
    for r in rows:
        window = _window(r, events.get(r.get("guide_event_id") or ""))
        if window and window[0] <= today <= window[1]:
            live.append(r)
    ids = [r["id"] for r in live]
    seen = _counts(_SEEN, ids)
    closed_by_me = {s["ad_id"] for s in seen if s["user_id"] == user_id and s["dismissed_at"]}
    live = [r for r in live if r["id"] not in closed_by_me]

    def demoted(ad_id: str) -> bool:
        mine = [s for s in seen if s["ad_id"] == ad_id]
        closed = sum(1 for s in mine if s["dismissed_at"])
        return len(mine) >= DEMOTE_MIN_SEEN and closed / len(mine) > DEMOTE_SHARE

    def order(r: dict) -> tuple:
        ev = events.get(r.get("guide_event_id") or "") or {}
        lo = _d(ev.get("open_from"))
        if r["kind"] == "event" and lo and lo <= today:
            group = 0  # today
        elif r["kind"] == "champion":
            group = 1
        elif r["kind"] == "event":
            group = 2
        else:
            group = 3
        return (demoted(r["id"]), group, lo or date.max, r["created_at"])

    picked: list[dict] = []
    per_org: dict[str, int] = {}
    for r in sorted(live, key=order):
        if per_org.get(r["org"], 0) >= ORG_CAP.get(r["org"], 1):
            continue
        per_org[r["org"]] = per_org.get(r["org"], 0) + 1
        picked.append(r)
        if len(picked) == SHOWN:
            break

    cheers = _counts(_CHEERS, [r["id"] for r in picked])
    champions = _champions([r["champion_month"] for r in picked if r.get("champion_month")])
    out = []
    for r in picked:
        ev = events.get(r.get("guide_event_id") or "") or {}
        champ = champions.get(r.get("champion_month") or "")
        if r["kind"] == "champion" and not champ:
            continue  # the account is gone
        if r["kind"] == "event":
            title, link = ev.get("title", ""), f"/tools/guide/{r['guide_event_id']}"
        else:
            title, link = champ.display_name if champ else r["title"], r.get("link")
        out.append(
            HomeAd(
                id=r["id"],
                kind=r["kind"],
                title=title,
                line=r["line"],
                link=link,
                palette=r["palette"],
                starts_on=_d(ev.get("open_from")),
                ends_on=_d(ev.get("open_to")),
                champion=champ,
                cheers=sum(1 for c in cheers if c["ad_id"] == r["id"]),
                cheered=any(c["ad_id"] == r["id"] and c["user_id"] == user_id for c in cheers),
            )
        )
    return out


def _champions(months: list[str]) -> dict[str, Champion]:
    if not months:
        return {}
    db = get_supabase()
    rows = (
        db.table("monthly_champions").select("month,user_id,avg_rating,feedback_count")
        .in_("month", months).execute().data
        or []
    )
    ids = [r["user_id"] for r in rows if r.get("user_id")]
    names = {
        p["id"]: p
        for p in (
            db.table("profiles").select("id,display_name,avatar_url").in_("id", ids)
            .eq("is_deleted", False).execute().data
            or []
        )
    } if ids else {}
    return {
        r["month"]: Champion(
            user_id=r["user_id"],
            display_name=names[r["user_id"]]["display_name"],
            avatar_url=names[r["user_id"]].get("avatar_url"),
            month=date.fromisoformat(r["month"]),
            avg_rating=r.get("avg_rating"),
            feedback_count=r.get("feedback_count"),
        )
        for r in rows
        if r.get("user_id") in names
    }


def _live_ad(ad_id: str) -> dict:
    """An approved ad, for the things anyone may do to one (seen, ✕, cheer, report)."""
    rows = get_supabase().table(_ADS).select("*").eq("id", ad_id).limit(1).execute().data
    if not rows or rows[0]["status"] != "approved":
        raise _err(status.HTTP_404_NOT_FOUND, NOT_FOUND)
    return rows[0]


def _mark(user_id: str, ad_id: str, dismissed: bool) -> None:
    _live_ad(ad_id)
    db = get_supabase()
    row = {"ad_id": ad_id, "user_id": user_id}
    try:
        db.table(_SEEN).insert(
            row | ({"dismissed_at": datetime.now(UTC).isoformat()} if dismissed else {})
        ).execute()
    except APIError as exc:
        if exc.code != _UNIQUE_VIOLATION:
            raise
        if dismissed:
            db.table(_SEEN).update({"dismissed_at": datetime.now(UTC).isoformat()}).eq(
                "ad_id", ad_id
            ).eq("user_id", user_id).execute()


def seen(user_id: str, ad_id: str) -> None:
    _mark(user_id, ad_id, dismissed=False)


def dismiss(user_id: str, ad_id: str) -> None:
    _mark(user_id, ad_id, dismissed=True)


def cheer(user_id: str, ad_id: str) -> CheerState:
    """「想去」 / 「祝贺」, on or off."""
    _live_ad(ad_id)
    db = get_supabase()
    existing = (
        db.table(_CHEERS).select("ad_id").eq("ad_id", ad_id).eq("user_id", user_id)
        .limit(1).execute().data
    )
    if existing:
        db.table(_CHEERS).delete().eq("ad_id", ad_id).eq("user_id", user_id).execute()
    else:
        try:
            db.table(_CHEERS).insert({"ad_id": ad_id, "user_id": user_id}).execute()
        except APIError as exc:
            if exc.code != _UNIQUE_VIOLATION:
                raise
    return CheerState(cheers=len(_counts(_CHEERS, [ad_id])), cheered=not existing)


def report(user_id: str, ad_id: str, reason: str) -> None:
    """Reports go to the president and vice; the third hides the ad until one of them looks."""
    ad = _live_ad(ad_id)
    db = get_supabase()
    try:
        db.table(_REPORTS).insert({"ad_id": ad_id, "user_id": user_id, "reason": reason}).execute()
    except APIError as exc:
        if exc.code != _UNIQUE_VIOLATION:
            raise
        return  # once per person
    if ad["kind"] == "event" and len(_counts(_REPORTS, [ad_id])) >= REPORTS_TO_HIDE:
        db.table(_ADS).update({"status": "hidden", "reminded_at": None}).eq("id", ad_id).eq(
            "status", "approved"
        ).execute()


# ---- the council's ads -------------------------------------------------------------------------
def _trusted(user_id: str) -> bool:
    rows = (
        get_supabase().table(_ADS).select("status,reviewed_at,created_at")
        .eq("created_by", user_id).execute().data
        or []
    )
    def when(r: dict) -> datetime:
        return datetime.fromisoformat(r["reviewed_at"] or r["created_at"])

    downs = [when(r) for r in rows if r["status"] == "removed"]
    since = max(downs) if downs else datetime.min.replace(tzinfo=UTC)
    ok = [r for r in rows if r["status"] in ("approved", "hidden") and when(r) > since]
    return len(ok) >= TRUST_AFTER


def _posted_this_week(user_id: str) -> int:
    since = (datetime.now(UTC) - timedelta(days=7)).isoformat()
    return len(
        get_supabase().table(_ADS).select("id").eq("created_by", user_id)
        .gte("created_at", since).execute().data
        or []
    )


def _require_council(user_id: str) -> str:
    role = council_role(user_id)
    if role is None:
        raise _err(status.HTTP_403_FORBIDDEN, COUNCIL_REQUIRED)
    return role


def _managed(rows: list[dict], user_id: str, leader: bool) -> list[AdManaged]:
    ids = [r["id"] for r in rows]
    events = _events([r["guide_event_id"] for r in rows])
    who = people(
        list({x for r in rows for x in (r.get("created_by"), r.get("reviewed_by")) if x})
    )
    seen = _counts(_SEEN, ids)
    cheers = _counts(_CHEERS, ids)
    reports = (
        get_supabase().table(_REPORTS).select("ad_id,reason").in_("ad_id", ids).execute().data
        or []
    ) if leader and ids else []
    today = _today()
    out = []
    for r in rows:
        ev = events.get(r["guide_event_id"]) or {}
        window = _window(r, ev)
        out.append(
            AdManaged(
                id=r["id"],
                guide_event_id=r["guide_event_id"],
                event_title=ev.get("title", ""),
                starts_on=_d(ev.get("open_from")),
                ends_on=_d(ev.get("open_to")),
                line=r["line"],
                palette=r["palette"],
                show_from=r["show_from"],
                status=r["status"],
                created_by=who.get(r.get("created_by") or ""),
                created_at=r["created_at"],
                reviewed_by=who.get(r.get("reviewed_by") or ""),
                review_note=r.get("review_note") or "",
                seen=sum(1 for s in seen if s["ad_id"] == r["id"]),
                dismissed=sum(1 for s in seen if s["ad_id"] == r["id"] and s["dismissed_at"]),
                cheers=sum(1 for c in cheers if c["ad_id"] == r["id"]),
                reports=[x["reason"] for x in reports if x["ad_id"] == r["id"]],
                mine=r.get("created_by") == user_id,
                live=r["status"] == "approved" and bool(window) and window[0] <= today <= window[1],
            )
        )
    return out


def waiting() -> int:
    """Council ads a leader should look at: waiting for review, or hidden by reports."""
    return len(
        get_supabase().table(_ADS).select("id").eq("org", "council")
        .in_("status", ["pending", "hidden"]).execute().data
        or []
    )


def _fetch(ad_id: str) -> dict:
    rows = get_supabase().table(_ADS).select("*").eq("id", ad_id).limit(1).execute().data
    if not rows or rows[0]["kind"] != "event":
        raise _err(status.HTTP_404_NOT_FOUND, NOT_FOUND)
    return rows[0]


def council_ads(user_id: str) -> CouncilAds:
    """The council's ads: waiting and hidden ones first, then the newest (the last 60 days)."""
    role = _require_council(user_id)
    leader = role in _LEADERS
    since = (datetime.now(UTC) - timedelta(days=60)).isoformat()
    rows = (
        get_supabase().table(_ADS).select("*").eq("org", "council")
        .gte("created_at", since).order("created_at", desc=True).limit(50).execute().data
        or []
    )
    waiting = {"pending": 0, "hidden": 1}
    rows.sort(key=lambda r: waiting.get(r["status"], 2))
    return CouncilAds(
        ads=_managed(rows, user_id, leader),
        system=_system_ads(),
        can_review=leader,
        trusted=_trusted(user_id),
        week_left=max(0, WEEKLY - _posted_this_week(user_id)),
    )


def _system_ads() -> list[SystemAdRead]:
    """The site's own ads up now, coming, or ended within the last 30 days: up now first, then
    coming, then ended, the newest first in each."""
    today = _today()
    rows = (
        get_supabase().table(_ADS).select("*").eq("org", "system")
        .in_("status", ["approved", "removed"])
        .gte("show_to", (today - timedelta(days=30)).isoformat())
        .execute().data
        or []
    )
    ids = [r["id"] for r in rows]
    seen = _counts(_SEEN, ids)
    cheers = _counts(_CHEERS, ids)
    champions = _champions([r["champion_month"] for r in rows if r.get("champion_month")])
    out = []
    for r in rows:
        lo, hi = date.fromisoformat(r["show_from"]), date.fromisoformat(r["show_to"])
        champ = champions.get(r.get("champion_month") or "")
        over = today > hi or r["status"] != "approved"
        state = "upcoming" if today < lo else "ended" if over else "live"
        out.append(
            SystemAdRead(
                id=r["id"],
                kind=r["kind"],
                title=champ.display_name if champ else r["title"],
                line=r["line"],
                palette=r["palette"],
                show_from=lo,
                show_to=hi,
                state=state,
                seen=sum(1 for s in seen if s["ad_id"] == r["id"]),
                dismissed=sum(1 for s in seen if s["ad_id"] == r["id"] and s["dismissed_at"]),
                cheers=sum(1 for c in cheers if c["ad_id"] == r["id"]),
            )
        )
    rank = {"live": 0, "upcoming": 1, "ended": 2}
    out.sort(key=lambda a: a.show_from, reverse=True)
    out.sort(key=lambda a: rank[a.state])
    return out


def create(user_id: str, payload: AdCreate) -> AdManaged:
    role = _require_council(user_id)
    event = _events([payload.guide_event_id]).get(payload.guide_event_id)
    if not event:
        raise _err(status.HTTP_404_NOT_FOUND, NOT_FOUND)
    today = _today()
    lo, hi = _d(event.get("open_from")), _d(event.get("open_to"))
    if not lo or not hi or hi < today:
        raise _err(422, EVENT_DATES)
    earliest = max(today, lo - timedelta(days=LEAD_DAYS))
    show_from = payload.show_from or earliest
    if not earliest <= show_from <= hi:
        raise _err(422, BAD_DATES)
    if _posted_this_week(user_id) >= WEEKLY:
        raise _err(status.HTTP_429_TOO_MANY_REQUESTS, WEEKLY_LIMIT)
    ensure_allowed(payload.line)
    trusted = _trusted(user_id)
    now = datetime.now(UTC).isoformat()
    row = {
        "kind": "event",
        "org": "council",
        "guide_event_id": payload.guide_event_id,
        "line": payload.line,
        "palette": payload.palette,
        "show_from": show_from.isoformat(),
        "status": "approved" if trusted else "pending",
        "created_by": user_id,
        "reviewed_at": now if trusted else None,
    }
    try:
        saved = get_supabase().table(_ADS).insert(row).execute().data
    except APIError as exc:
        if exc.code == _UNIQUE_VIOLATION:
            raise _err(status.HTTP_409_CONFLICT, EVENT_TAKEN) from exc
        raise
    return _managed(saved, user_id, role in _LEADERS)[0]


def review(user_id: str, ad_id: str, payload: AdReview) -> AdManaged:
    """The president or vice: approve one waiting (or hidden by reports), reject one waiting, or
    take down one that is up (which sends its poster back to review)."""
    if council_role(user_id) not in _LEADERS:
        raise _err(status.HTTP_403_FORBIDDEN, COUNCIL_REQUIRED)
    ad = _fetch(ad_id)
    allowed = {
        "approve": ("pending", "hidden"),
        "reject": ("pending",),
        "remove": ("approved", "hidden"),
    }[payload.action]
    if ad["status"] not in allowed:
        raise _err(status.HTTP_409_CONFLICT, BAD_STATE)
    new = {"approve": "approved", "reject": "rejected", "remove": "removed"}[payload.action]
    db = get_supabase()
    saved = (
        db.table(_ADS).update({
            "status": new,
            "reviewed_by": user_id,
            "reviewed_at": datetime.now(UTC).isoformat(),
            "review_note": payload.note,
        }).eq("id", ad_id).eq("status", ad["status"]).execute().data
    )
    if not saved:
        raise _err(status.HTTP_409_CONFLICT, BAD_STATE)
    if ad["status"] == "hidden" and new == "approved":
        db.table(_REPORTS).delete().eq("ad_id", ad_id).execute()  # looked at: start again
    return _managed(saved, user_id, True)[0]


def withdraw(user_id: str, ad_id: str) -> AdManaged:
    """Whoever posted it takes it back (waiting or up)."""
    role = _require_council(user_id)
    ad = _fetch(ad_id)
    if ad.get("created_by") != user_id:
        raise _err(status.HTTP_403_FORBIDDEN, NOT_YOURS)
    if ad["status"] not in ("pending", "approved", "hidden"):
        raise _err(status.HTTP_409_CONFLICT, BAD_STATE)
    saved = (
        get_supabase().table(_ADS).update({"status": "withdrawn"})
        .eq("id", ad_id).eq("status", ad["status"]).execute().data
    )
    if not saved:
        raise _err(status.HTTP_409_CONFLICT, BAD_STATE)
    return _managed(saved, user_id, role in _LEADERS)[0]
