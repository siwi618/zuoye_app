"""主页广告位 (migrations 0044, 0045): which banners the home page shows, the council's ads, and
students' ads for their own polls and discussions.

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

Students' ads (Ken, 2026-12-15; migration 0045):
- anyone may promote a poll or discussion they posted, at most 2 a (Beijing) month (ones turned
  down don't count) and 5 tries a day; up for at most 7 days, a poll's ending when it closes;
- the AI looks first (services/ad_review.py): pass → up, reject → turned down with its reason
  (the student sees it), unsure or unreachable → waits for anyone on the council;
- at most 2 on the home page at once; the rest wait their turn, and an ad's days start counting
  only when it gets a place (started_at); they come after everything else, but once there is one
  the others leave it at least 1 of the 5 places;
- reports, ✕ and going to the back work as for the council's; anyone on the council can take one
  down, or put back one the AI turned down.
"""

from datetime import UTC, date, datetime, timedelta, timezone

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.schemas.ads import (
    AdAuthor,
    AdCreate,
    AdDiscussion,
    AdManaged,
    AdPoll,
    AdReview,
    Champion,
    CheerState,
    CouncilAds,
    HomeAd,
    PromoteState,
    StudentAdCreate,
    StudentAdRead,
    SystemAdRead,
)
from app.services import ad_review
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
STUDENT_SLOTS = 2  # Ken 12-15: students' ads on the home page at once; the rest wait their turn
# At most this many at once from each.
ORG_CAP = {"council": 2, "system": 2, "student": STUDENT_SLOTS}
LEAD_DAYS = 14  # an event's ad goes up at most this many days before it
WEEKLY = 2  # ads one person may post in 7 days
TRUST_AFTER = 2  # approved ads (since the last takedown) after which no review is needed
REPORTS_TO_HIDE = 3
DEMOTE_MIN_SEEN = 30
DEMOTE_SHARE = 0.5
MONTHLY = 2  # students' ads one person may put in a Beijing month (turned-down ones don't count)
DAILY_TRIES = 5  # students' ads one person may send in a day, turned down or not
STUDENT_DAYS = 7
_STUDENT_KINDS = ("poll", "discussion")

# Errors the frontend turns into words (api/client.ts KNOWN_ERRORS).
NOT_FOUND = "ad_not_found"
EVENT_DATES = "ad_event_dates"  # the event has no days set, or they are over
BAD_DATES = "ad_bad_dates"  # show_from outside [14 days before, the last day]
WEEKLY_LIMIT = "ad_weekly_limit"
EVENT_TAKEN = "ad_event_taken"  # the event already has an ad up or waiting
BAD_STATE = "ad_bad_state"  # e.g. approving one already taken down
NOT_YOURS = "ad_not_yours"
POST_NOT_FOUND = "ad_post_not_found"
POST_NOT_YOURS = "ad_post_not_yours"
POLL_CLOSED = "ad_poll_closed"
POST_TAKEN = "ad_post_taken"  # the post already has an ad up, waiting or in the queue
MONTH_LIMIT = "ad_month_limit"
TRY_LIMIT = "ad_try_limit"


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
        if r["org"] == "student":
            continue  # below: whose turn it is doesn't depend on who is looking
        window = _window(r, events.get(r.get("guide_event_id") or ""))
        if window and window[0] <= today <= window[1]:
            live.append(r)
    students, posts = _student_live(today)
    live += students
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
        elif r["kind"] == "notice":
            group = 3
        else:
            group = 4  # students' (clubs' will come before them)
        return (demoted(r["id"]), group, lo or date.max, r.get("started_at") or r["created_at"])

    # Once there is a student's ad, the others leave it at least one place.
    others_max = SHOWN - (1 if any(r["org"] == "student" for r in live) else 0)
    picked: list[dict] = []
    per_org: dict[str, int] = {}
    for r in sorted(live, key=order):
        if per_org.get(r["org"], 0) >= ORG_CAP.get(r["org"], 1):
            continue
        if r["org"] != "student" and len(picked) - per_org.get("student", 0) >= others_max:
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
        if r["org"] == "student":
            out.append(_student_home(r, posts[r["forum_post_id"]]))
            continue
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
    if ad["org"] != "system" and len(_counts(_REPORTS, [ad_id])) >= REPORTS_TO_HIDE:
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


def waiting(leader: bool) -> int:
    """Ads someone on the council should look at (waiting for review, or hidden by reports):
    students' for everyone on the council, the council's own for the president and vice too."""
    return len(
        get_supabase().table(_ADS).select("id")
        .in_("org", ["council", "student"] if leader else ["student"])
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
    students = (
        get_supabase().table(_ADS).select("*").eq("org", "student")
        .gte("created_at", since).order("created_at", desc=True).limit(50).execute().data
        or []
    )
    students.sort(key=lambda r: waiting.get(r["status"], 2))
    return CouncilAds(
        ads=_managed(rows, user_id, leader),
        students=_student_read(students, council=True),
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


# ---- students' ads (migration 0045) ------------------------------------------------------------
def _posts(ids: list[str]) -> dict[str, dict]:
    """Posts with their poll (and its options in order) and author, for students' ads. Posts
    hidden by moderation or by a deleted author are left out, as on the forum."""
    ids = list({i for i in ids if i})
    if not ids:
        return {}
    db = get_supabase()
    rows = (
        db.table("forum_posts")
        .select("id,author_id,title,body,kind,tag,comment_count,like_count,view_count,moderation_flagged")
        .in_("id", ids).execute().data
        or []
    )
    rows = [r for r in rows if not r.get("moderation_flagged")]
    authors = {
        p["id"]: p
        for p in (
            db.table("profiles").select("id,display_name,avatar_url,is_deleted")
            .in_("id", list({r["author_id"] for r in rows})).execute().data
            or []
        )
        if not p.get("is_deleted")
    } if rows else {}
    polls = {
        p["post_id"]: p
        for p in (
            db.table("forum_polls").select("post_id,multi,closes_at,ended_early_at,voter_count")
            .in_("post_id", ids).execute().data
            or []
        )
    }
    options = (
        db.table("forum_poll_options").select("post_id,position,label,vote_count")
        .in_("post_id", list(polls)).execute().data
        or []
    ) if polls else []
    out = {}
    for r in rows:
        if r["author_id"] not in authors:
            continue
        poll = polls.get(r["id"])
        if r.get("kind") == "poll":
            if not poll:
                continue
            poll = poll | {
                "options": sorted(
                    (o for o in options if o["post_id"] == r["id"]), key=lambda o: o["position"]
                )
            }
        out[r["id"]] = r | {"author": authors[r["author_id"]], "poll": poll}
    return out


def _poll_end(post: dict) -> datetime | None:
    poll = post.get("poll")
    if not poll:
        return None
    end = datetime.fromisoformat(poll["closes_at"])
    if poll.get("ended_early_at"):
        end = min(end, datetime.fromisoformat(poll["ended_early_at"]))
    return end


def _poll_closed(post: dict) -> bool:
    end = _poll_end(post)
    return end is not None and end <= datetime.now(UTC)


def _max_days(post: dict, today: date) -> int:
    """7, or as many Beijing days as the poll has left (today and its last day included)."""
    end = _poll_end(post)
    if end is None:
        return STUDENT_DAYS
    return max(1, min(STUDENT_DAYS, (end.astimezone(_BEIJING).date() - today).days + 1))


def _over(r: dict, post: dict | None, today: date) -> bool:
    """A student's ad whose days are over, whose poll has closed, or whose post is gone."""
    if post is None or _poll_closed(post):
        return True
    return bool(r.get("started_at")) and date.fromisoformat(r["show_to"]) < today


def _end(rows: list[dict]) -> None:
    """Mark approved students' ads that are over as ended, so their post can be promoted again."""
    ids = [r["id"] for r in rows]
    if ids:
        get_supabase().table(_ADS).update({"status": "ended"}).in_("id", ids).eq(
            "status", "approved"
        ).execute()


def _queue_key(r: dict) -> tuple:
    return (r.get("reviewed_at") or r["created_at"], r["created_at"])


def _student_live(today: date) -> tuple[list[dict], dict[str, dict]]:
    """The students' ads with a place on the home page today (at most STUDENT_SLOTS), giving the
    first in the queue a place when one is free; and their posts. The same for everyone: one
    person's ✕ never moves the queue."""
    db = get_supabase()
    rows = (
        db.table(_ADS).select("*").eq("org", "student").eq("status", "approved").execute().data
        or []
    )
    posts = _posts([r["forum_post_id"] for r in rows])
    over = [r for r in rows if _over(r, posts.get(r["forum_post_id"]), today)]
    _end(over)
    rows = [r for r in rows if r not in over]
    started = [r for r in rows if r.get("started_at")]
    queue = sorted((r for r in rows if not r.get("started_at")), key=_queue_key)
    now = datetime.now(UTC).isoformat()
    for r in queue[: max(0, STUDENT_SLOTS - len(started))]:
        days = min(r["days"], _max_days(posts[r["forum_post_id"]], today))
        saved = (
            db.table(_ADS).update({
                "started_at": now,
                "show_from": today.isoformat(),
                "show_to": (today + timedelta(days=days - 1)).isoformat(),
            }).eq("id", r["id"]).is_("started_at", "null").execute().data
        )
        if not saved:  # someone else's request gave it its place a moment ago
            saved = db.table(_ADS).select("*").eq("id", r["id"]).execute().data or []
        started += [x for x in saved if x.get("started_at") and x["status"] == "approved"]
    return started, posts


def _fallback_line(post: dict) -> str:
    """The line when the student left it empty: the poll's options, or the discussion's start."""
    if post.get("poll"):
        text = " / ".join(o["label"] for o in post["poll"]["options"])
    else:
        text = next((ln.strip() for ln in (post.get("body") or "").splitlines() if ln.strip()), "")
    return text if len(text) <= 60 else text[:59] + "…"


def _student_home(r: dict, post: dict) -> HomeAd:
    poll = post.get("poll")
    ad_poll = None
    if poll:
        total = sum(o["vote_count"] for o in poll["options"]) or 1
        ad_poll = AdPoll(
            voter_count=poll["voter_count"],
            closes_at=_poll_end(post),
            multi=poll["multi"],
            shares=[round(o["vote_count"] / total, 2) for o in poll["options"]],
        )
    return HomeAd(
        id=r["id"],
        kind=r["kind"],
        title=post["title"],
        line=r["line"] or _fallback_line(post),
        link=f"/forum/{post['id']}",
        palette=r["palette"],
        author=AdAuthor(
            display_name=post["author"]["display_name"],
            avatar_url=post["author"].get("avatar_url"),
        ),
        poll=ad_poll,
        discussion=None if poll else AdDiscussion(
            tag=post.get("tag") or "",
            replies=post.get("comment_count") or 0,
            likes=post.get("like_count") or 0,
            views=post.get("view_count") or 0,
        ),
    )


def _month_start() -> str:
    today = _today()
    return datetime(today.year, today.month, 1, tzinfo=_BEIJING).astimezone(UTC).isoformat()


def _month_count(user_id: str) -> int:
    rows = (
        get_supabase().table(_ADS).select("status").eq("org", "student").eq("created_by", user_id)
        .gte("created_at", _month_start()).execute().data
        or []
    )
    return sum(1 for r in rows if r["status"] != "rejected")


def _tries_today(user_id: str) -> int:
    since = (datetime.now(UTC) - timedelta(days=1)).isoformat()
    return len(
        get_supabase().table(_ADS).select("id").eq("org", "student").eq("created_by", user_id)
        .gte("created_at", since).execute().data
        or []
    )


def _student_read(rows: list[dict], council: bool = False) -> list[StudentAdRead]:
    if not rows:
        return []
    db = get_supabase()
    today = _today()
    ids = [r["id"] for r in rows]
    posts = _posts([r["forum_post_id"] for r in rows])
    titles = {
        p["id"]: p["title"]
        for p in (
            db.table("forum_posts").select("id,title")
            .in_("id", list({r["forum_post_id"] for r in rows})).execute().data
            or []
        )
    }
    who = people(list({x for r in rows for x in (r.get("created_by"), r.get("reviewed_by")) if x}))
    seen = _counts(_SEEN, ids)
    reports = (
        db.table(_REPORTS).select("ad_id,reason").in_("ad_id", ids).execute().data or []
    ) if council else []
    # The queue: approved, without a place yet, still worth showing; oldest approval first.
    waiting_rows = (
        db.table(_ADS).select("id,created_at,reviewed_at,forum_post_id,started_at,show_to")
        .eq("org", "student").eq("status", "approved").execute().data
        or []
    )
    queued_posts = _posts([r["forum_post_id"] for r in waiting_rows if not r.get("started_at")])
    queue = [
        r["id"]
        for r in sorted(waiting_rows, key=_queue_key)
        if not r.get("started_at") and r["forum_post_id"] in queued_posts
        and not _poll_closed(queued_posts[r["forum_post_id"]])
    ]
    months: dict[str, int] = {}
    if council:
        for uid in {r["created_by"] for r in rows if r.get("created_by")}:
            months[uid] = _month_count(uid)
    out = []
    for r in rows:
        post = posts.get(r["forum_post_id"])
        started = bool(r.get("started_at"))
        ended = r["status"] == "ended" or (
            r["status"] == "approved" and _over(r, post, today)
        )
        live = r["status"] == "approved" and started and not ended and (
            date.fromisoformat(r["show_from"]) <= today
        )
        out.append(
            StudentAdRead(
                id=r["id"],
                post_id=r["forum_post_id"],
                kind=r["kind"],
                post_title=titles.get(r["forum_post_id"], ""),
                line=r["line"],
                palette=r["palette"],
                days=r["days"],
                status=r["status"],
                ai_verdict=r.get("ai_verdict"),
                # When the AI couldn't be asked, the note says why: for the council only.
                ai_note=(r.get("ai_note") or "") if council or r.get("ai_verdict") else "",
                review_note=r.get("review_note") or "",
                reviewed_by=who.get(r.get("reviewed_by") or ""),
                created_by=who.get(r.get("created_by") or ""),
                created_at=r["created_at"],
                show_from=r["show_from"] if started else None,
                show_to=r["show_to"] if started else None,
                live=live,
                ended=ended,
                queue_ahead=queue.index(r["id"]) if r["id"] in queue else None,
                seen=sum(1 for s in seen if s["ad_id"] == r["id"]),
                dismissed=sum(1 for s in seen if s["ad_id"] == r["id"] and s["dismissed_at"]),
                reports=[x["reason"] for x in reports if x["ad_id"] == r["id"]],
                month_count=months.get(r.get("created_by") or "", 0),
            )
        )
    return out


def _own_post(user_id: str, post_id: str) -> dict:
    post = _posts([post_id]).get(post_id)
    if not post:
        raise _err(status.HTTP_404_NOT_FOUND, POST_NOT_FOUND)
    if post["author_id"] != user_id:
        raise _err(status.HTTP_403_FORBIDDEN, POST_NOT_YOURS)
    return post


def _latest_for_post(post: dict) -> dict | None:
    """The post's latest ad, marked ended first if its time is over."""
    rows = (
        get_supabase().table(_ADS).select("*").eq("forum_post_id", post["id"])
        .order("created_at", desc=True).limit(1).execute().data
        or []
    )
    if not rows:
        return None
    r = rows[0]
    if r["status"] == "approved" and _over(r, post, _today()):
        _end([r])
        r = r | {"status": "ended"}
    return r


def promote_state(user_id: str, post_id: str) -> PromoteState:
    """The 「推广到主页」 button on the caller's own poll or discussion."""
    post = _own_post(user_id, post_id)
    current = _latest_for_post(post)
    month_left = max(0, MONTHLY - _month_count(user_id))
    blocked = None
    if current and current["status"] in ("pending", "approved", "hidden"):
        blocked = "taken"
    elif _poll_closed(post):
        blocked = "poll_closed"
    elif month_left == 0:
        blocked = "month_limit"
    return PromoteState(
        current=_student_read([current])[0] if current else None,
        month_left=month_left,
        blocked=blocked,
        max_days=_max_days(post, _today()),
    )


def promote(user_id: str, payload: StudentAdCreate) -> StudentAdRead:
    """A student puts in an ad for their own poll or discussion; the AI looks at it at once."""
    post = _own_post(user_id, payload.post_id)
    if _poll_closed(post):
        raise _err(status.HTTP_409_CONFLICT, POLL_CLOSED)
    current = _latest_for_post(post)
    if current and current["status"] in ("pending", "approved", "hidden"):
        raise _err(status.HTTP_409_CONFLICT, POST_TAKEN)
    if _month_count(user_id) >= MONTHLY:
        raise _err(status.HTTP_429_TOO_MANY_REQUESTS, MONTH_LIMIT)
    if _tries_today(user_id) >= DAILY_TRIES:
        raise _err(status.HTTP_429_TOO_MANY_REQUESTS, TRY_LIMIT)
    ensure_allowed(payload.line)
    today = _today()
    days = min(payload.days, _max_days(post, today))
    verdict, note = ad_review.review(
        post["kind"] or "discussion",
        post["title"],
        post.get("body") or "",
        [o["label"] for o in (post.get("poll") or {}).get("options", [])],
        payload.line,
    )
    decided = verdict in ("pass", "reject")
    row = {
        "kind": "poll" if post.get("kind") == "poll" else "discussion",
        "org": "student",
        "forum_post_id": post["id"],
        "days": days,
        "line": payload.line,
        "palette": payload.palette,
        # Moved to the day it gets a place on the home page (_student_live).
        "show_from": today.isoformat(),
        "show_to": (today + timedelta(days=days - 1)).isoformat(),
        "status": {"pass": "approved", "reject": "rejected"}.get(verdict or "", "pending"),
        "created_by": user_id,
        "reviewed_at": datetime.now(UTC).isoformat() if decided else None,
        "ai_verdict": verdict,
        "ai_note": note,
    }
    try:
        saved = get_supabase().table(_ADS).insert(row).execute().data
    except APIError as exc:
        if exc.code == _UNIQUE_VIOLATION:
            raise _err(status.HTTP_409_CONFLICT, POST_TAKEN) from exc
        raise
    return _student_read(saved)[0]


def _fetch_student(ad_id: str) -> dict:
    rows = get_supabase().table(_ADS).select("*").eq("id", ad_id).limit(1).execute().data
    if not rows or rows[0]["org"] != "student":
        raise _err(status.HTTP_404_NOT_FOUND, NOT_FOUND)
    return rows[0]


def review_student(user_id: str, ad_id: str, payload: AdReview) -> StudentAdRead:
    """Anyone on the council: approve one waiting, hidden by reports or turned down by the AI;
    turn down one waiting; take down one up or in the queue."""
    _require_council(user_id)
    ad = _fetch_student(ad_id)
    by_ai = ad["status"] == "rejected" and not ad.get("reviewed_by")
    allowed = {
        "approve": ("pending", "hidden") + (("rejected",) if by_ai else ()),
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
    return _student_read(saved, council=True)[0]


def withdraw_student(user_id: str, ad_id: str) -> StudentAdRead:
    """The student takes theirs back (waiting, in the queue or up); it still counts for the
    month."""
    ad = _fetch_student(ad_id)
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
    return _student_read(saved)[0]
