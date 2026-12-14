"""Polls (投票): forum posts with options and ballots (migration 0043).

The post itself (title, body, tag, comments, likes, moderation) lives in services/forum.py; this
module adds the poll on top. Rules, as Ken set them on 12-14:
  - one ballot per person, never changed; votes go through forum_poll_vote() in the database
  - voters and the author see results at once, everyone else once the poll has closed
  - results show who chose what; a voter who deleted their account still counts, unnamed
  - the author can end it early; deleting is only allowed while nobody has voted (forum.py)
"""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from postgrest.exceptions import APIError

from app.schemas.forum import PollCreate, PollOptionRead, PollRead, PollState, PollVoter
from app.supabase_client import get_supabase

_UNIQUE_VIOLATION = "23505"

# Sent as the error detail so the frontend can show a translated message.
POLL_CLOSED = "poll_closed"
POLL_ALREADY_VOTED = "poll_already_voted"
POLL_BAD_CHOICE = "poll_bad_choice"
POLL_HAS_VOTES = "poll_has_votes"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _is_closed(poll: dict) -> bool:
    return bool(poll.get("ended_early_at")) or datetime.fromisoformat(poll["closes_at"]) <= _now()


def create(post_id: str, payload: PollCreate) -> None:
    db = get_supabase()
    db.table("forum_polls").insert({
        "post_id": post_id,
        "multi": payload.multi,
        "max_choices": payload.max_choices,
        "closes_at": payload.closes_at.astimezone(timezone.utc).isoformat(),
    }).execute()
    db.table("forum_poll_options").insert([
        {"post_id": post_id, "position": i, "label": label}
        for i, label in enumerate(payload.options, start=1)
    ]).execute()


def voter_count(post_id: str) -> int:
    rows = (
        get_supabase().table("forum_polls").select("voter_count").eq("post_id", post_id)
        .limit(1).execute().data
        or []
    )
    return rows[0]["voter_count"] if rows else 0


def ids_for_state(user_id: str, state: PollState) -> list[str] | None:
    """Post ids matching the 投票 tab's filter; None when the filter isn't by id (mine)."""
    db = get_supabase()
    if state == PollState.voted:
        rows = db.table("forum_poll_ballots").select("post_id").eq("user_id", user_id).execute()
        return [r["post_id"] for r in rows.data or []]
    if state == PollState.mine:
        return None
    now = _now().isoformat()
    query = db.table("forum_polls").select("post_id")
    if state == PollState.open:
        query = query.is_("ended_early_at", "null").gt("closes_at", now)
    else:
        query = query.or_(f"ended_early_at.not.is.null,closes_at.lte.{now}")
    return [r["post_id"] for r in query.execute().data or []]


def attach(
    user_id: str, posts: list[dict], *, with_voters: bool = False
) -> dict[str, PollRead]:
    """PollRead for each poll among `posts` (forum_posts rows), keyed by post id."""
    post_ids = [p["id"] for p in posts if p.get("kind") == "poll"]
    if not post_ids:
        return {}
    authors = {p["id"]: p["author_id"] for p in posts}
    db = get_supabase()
    polls = db.table("forum_polls").select("*").in_("post_id", post_ids).execute().data or []
    options = (
        db.table("forum_poll_options").select("*").in_("post_id", post_ids)
        .order("position").execute().data
        or []
    )
    mine = (
        db.table("forum_poll_ballots").select("post_id, option_ids")
        .eq("user_id", user_id).in_("post_id", post_ids).execute().data
        or []
    )
    my_choices = {b["post_id"]: b["option_ids"] for b in mine}

    visible = {
        p["post_id"]
        for p in polls
        if _is_closed(p) or p["post_id"] in my_choices or authors[p["post_id"]] == user_id
    }
    voters = _voters_by_option([pid for pid in post_ids if pid in visible]) if with_voters else {}

    options_by_post: dict[str, list[dict]] = {}
    for o in options:
        options_by_post.setdefault(o["post_id"], []).append(o)

    result = {}
    for p in polls:
        pid = p["post_id"]
        shown = pid in visible
        result[pid] = PollRead(
            multi=p["multi"],
            max_choices=p["max_choices"],
            closes_at=p["closes_at"],
            ended_early_at=p.get("ended_early_at"),
            closed=_is_closed(p),
            voter_count=p["voter_count"],
            my_choices=my_choices.get(pid),
            results_visible=shown,
            options=[
                PollOptionRead(
                    id=o["id"],
                    label=o["label"],
                    vote_count=o["vote_count"] if shown else None,
                    voters=voters.get(o["id"], []) if shown and with_voters else None,
                )
                for o in options_by_post.get(pid, [])
            ],
        )
    return result


def _voters_by_option(post_ids: list[str]) -> dict[str, list[PollVoter]]:
    if not post_ids:
        return {}
    db = get_supabase()
    ballots = (
        db.table("forum_poll_ballots").select("user_id, option_ids")
        .in_("post_id", post_ids).order("created_at").execute().data
        or []
    )
    user_ids = list({b["user_id"] for b in ballots if b.get("user_id")})
    profiles = {}
    if user_ids:
        rows = (
            db.table("profiles").select("id, display_name, worn_badge, is_deleted")
            .in_("id", user_ids).execute().data
            or []
        )
        profiles = {r["id"]: r for r in rows if not r.get("is_deleted")}

    by_option: dict[str, list[PollVoter]] = {}
    for b in ballots:
        profile = profiles.get(b.get("user_id"))
        voter = (
            PollVoter(id=profile["id"], display_name=profile["display_name"],
                      worn_badge=profile.get("worn_badge"))
            if profile
            else PollVoter()
        )
        for option_id in b["option_ids"]:
            by_option.setdefault(option_id, []).append(voter)
    return by_option


def vote(user_id: str, post_id: str, option_ids: list[str]) -> None:
    try:
        get_supabase().rpc(
            "forum_poll_vote",
            {"p_post_id": post_id, "p_user_id": user_id, "p_option_ids": option_ids},
        ).execute()
    except APIError as exc:
        message = exc.message or ""
        if exc.code == _UNIQUE_VIOLATION:
            raise HTTPException(status.HTTP_409_CONFLICT, detail=POLL_ALREADY_VOTED) from exc
        if "poll_closed" in message:
            raise HTTPException(status.HTTP_409_CONFLICT, detail=POLL_CLOSED) from exc
        if "poll_bad_choice" in message or exc.code == "22P02":  # 22P02: not a uuid
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY, detail=POLL_BAD_CHOICE
            ) from exc
        if "poll_not_found" in message:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Poll not found") from exc
        raise


def end_early(user_id: str, post: dict) -> None:
    if post["author_id"] != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the author can end this poll",
        )
    rows = (
        get_supabase().table("forum_polls").select("*").eq("post_id", post["id"])
        .limit(1).execute().data
        or []
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poll not found")
    if _is_closed(rows[0]):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=POLL_CLOSED)
    (
        get_supabase().table("forum_polls")
        .update({"ended_early_at": _now().isoformat()})
        .eq("post_id", post["id"])
        .is_("ended_early_at", "null")
        .execute()
    )
