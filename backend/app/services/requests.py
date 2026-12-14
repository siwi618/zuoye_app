from fastapi import HTTPException, status

from datetime import datetime, timezone

from app.schemas.request import (
    ProfileSummary,
    RequestCreate,
    RequestRead,
    RequestStatus,
    RequestUpdate,
    ScheduleRequest,
)
from app.schemas.media import MediaRead
from app.services import media as media_svc
from app.services import search
from app.services.moderation import ensure_allowed
from app.supabase_client import get_supabase


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _hydrate_request(
    row: dict,
    profiles_by_id: dict[str, dict],
    media_by_id: dict[str, MediaRead],
    awaiting_my_review: bool = False,
) -> RequestRead:
    requester_row = profiles_by_id.get(row["requester_id"])
    if not requester_row:
        # Should never happen — requester FK is NOT NULL.
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Requester profile {row['requester_id']} not found",
        )

    helper_row = profiles_by_id.get(row["helper_id"]) if row.get("helper_id") else None

    return RequestRead(
        id=row["id"],
        requester=ProfileSummary(**requester_row),
        helper=ProfileSummary(**helper_row) if helper_row else None,
        grade=row["grade"],
        subject=row["subject"],
        topic=row.get("topic"),
        description=row["description"],
        media=media_svc.attached(row, media_by_id),
        mode=row["mode"],
        status=row["status"],
        scheduled_at=row.get("scheduled_at"),
        meeting_info=row.get("meeting_info"),
        created_at=row["created_at"],
        accepted_at=row.get("accepted_at"),
        completed_at=row.get("completed_at"),
        awaiting_my_review=awaiting_my_review,
        comment_count=row.get("comment_count") or 0,
    )


def _fetch_profiles(user_ids: set[str]) -> dict[str, dict]:
    if not user_ids:
        return {}
    res = (
        get_supabase()
        .table("profiles")
        .select("id, display_name, avatar_url, worn_badge, is_deleted")
        .in_("id", list(user_ids))
        .execute()
    )
    return {row["id"]: row for row in (res.data or [])}


def _is_hidden(row: dict, profiles_by_id: dict[str, dict]) -> bool:
    """True if moderation flagged the request, the requester deleted it, or a participant is soft-deleted."""
    if row.get("moderation_flagged") or row.get("deleted_by_requester"):
        return True
    for user_id in (row["requester_id"], row.get("helper_id")):
        if user_id and profiles_by_id.get(user_id, {}).get("is_deleted"):
            return True
    return False


def _reviewed_ids(user_id: str, request_ids: list[str]) -> set[str]:
    """Requests (of these) the user has already left feedback on."""
    if not request_ids:
        return set()
    rows = (
        get_supabase()
        .table("feedbacks")
        .select("request_id")
        .eq("from_user_id", user_id)
        .in_("request_id", request_ids)
        .execute()
        .data
        or []
    )
    return {r["request_id"] for r in rows}


def _awaits_review(row: dict, user_id: str, reviewed: set[str]) -> bool:
    return (
        row["status"] == RequestStatus.completed.value
        and user_id in (row["requester_id"], row.get("helper_id"))
        and row["id"] not in reviewed
    )


def list_requests(
    user_id: str,
    *,
    status_filter: list[RequestStatus] | None = None,
    subject: str | None = None,
    grade: str | None = None,
    mine: bool = False,
    exclude_mine: bool = False,
    helping: bool = False,
    posted: bool = False,
    hide_cancelled: bool = False,
    awaiting_review: bool | None = None,
    q: str | None = None,
    q_subjects: list[str] | None = None,
    since: datetime | None = None,
    limit: int = 50,
) -> list[RequestRead]:
    # Completed requests are listed by when they were completed, the rest by when posted.
    order_by = "completed_at" if status_filter == [RequestStatus.completed] else "created_at"
    query = (
        get_supabase()
        .table("requests")
        .select("*")
        .eq("deleted_by_requester", False)
        .order(order_by, desc=True)
        .limit(limit)
    )

    if status_filter:
        query = query.in_("status", [s.value for s in status_filter])
    if subject:
        query = query.eq("subject", subject)
    if grade:
        query = query.eq("grade", grade)
    if mine:
        query = query.or_(f"requester_id.eq.{user_id},helper_id.eq.{user_id}")
    if exclude_mine:
        query = query.neq("requester_id", user_id)
    if helping:
        query = query.eq("helper_id", user_id)
    if posted:
        query = query.eq("requester_id", user_id)
    if hide_cancelled:
        query = query.neq("status", RequestStatus.cancelled.value)
    if since:
        query = query.gte("created_at", since.isoformat())
    # 请求广场 search: the topic or description contains the words, or the subject is one whose
    # name (in either language) the page matched against them.
    matched = search.any_field(["topic", "description"], q, column="subject", values=q_subjects)
    if matched:
        query = query.or_(matched)

    rows = query.execute().data or []
    if not rows:
        return []

    user_ids: set[str] = set()
    for r in rows:
        user_ids.add(r["requester_id"])
        if r.get("helper_id"):
            user_ids.add(r["helper_id"])

    profiles = _fetch_profiles(user_ids)
    rows = [r for r in rows if not _is_hidden(r, profiles)]
    reviewed = _reviewed_ids(
        user_id, [r["id"] for r in rows if r["status"] == RequestStatus.completed.value]
    )
    # awaiting_review narrows only the completed rows: True keeps the ones the
    # caller still has to rate ("待评价"), False the ones they've rated.
    if awaiting_review is not None:
        rows = [
            r
            for r in rows
            if r["status"] != RequestStatus.completed.value
            or _awaits_review(r, user_id, reviewed) == awaiting_review
        ]
    media_by_id = media_svc.fetch(media_svc.all_ids(rows))
    return [
        _hydrate_request(r, profiles, media_by_id, _awaits_review(r, user_id, reviewed))
        for r in rows
    ]


def get_request(request_id: str, user_id: str) -> RequestRead:
    rows = (
        get_supabase()
        .table("requests")
        .select("*")
        .eq("id", request_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found")
    row = rows[0]

    user_ids = {row["requester_id"]}
    if row.get("helper_id"):
        user_ids.add(row["helper_id"])
    profiles = _fetch_profiles(user_ids)
    if _is_hidden(row, profiles):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found")
    awaiting = _awaits_review(row, user_id, _reviewed_ids(user_id, [row["id"]]))
    return _hydrate_request(row, profiles, media_svc.fetch(media_svc.all_ids([row])), awaiting)


def create_request(user_id: str, payload: RequestCreate) -> RequestRead:
    moderated = ensure_allowed(payload.topic, payload.description)
    media_ids = media_svc.validate_attachments(user_id, payload.media_ids)
    insert = (
        get_supabase()
        .table("requests")
        .insert({
            "requester_id": user_id,
            "grade": payload.grade,
            "subject": payload.subject,
            "topic": payload.topic,
            "description": payload.description,
            "mode": payload.mode.value,
            "media_ids": media_ids,
            "moderated": moderated,
        })
        .execute()
    )
    row = (insert.data or [None])[0]
    if not row:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create request",
        )
    return get_request(row["id"], user_id)


def update_request(user_id: str, request_id: str, payload: RequestUpdate) -> RequestRead:
    existing_rows = (
        get_supabase()
        .table("requests")
        .select("*")
        .eq("id", request_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not existing_rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found")
    existing = existing_rows[0]
    if existing["requester_id"] != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the requester can edit this request",
        )
    if existing["status"] != RequestStatus.open.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Request can only be edited while it is open",
        )

    updates = payload.model_dump(exclude_none=True, mode="json")
    if not updates:
        return get_request(request_id, user_id)
    if "media_ids" in updates:
        updates["media_ids"] = media_svc.validate_attachments(user_id, updates["media_ids"])
    merged = {**existing, **updates}
    updates["moderated"] = ensure_allowed(
        merged.get("topic"), merged.get("description"), merged.get("meeting_info")
    )

    updated = (
        get_supabase()
        .table("requests")
        .update(updates)
        .eq("id", request_id)
        .execute()
        .data
    )
    row = (updated or [None])[0]
    if not row:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update request",
        )
    return get_request(row["id"], user_id)


def _get_row(request_id: str) -> dict:
    rows = (
        get_supabase()
        .table("requests")
        .select("*")
        .eq("id", request_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows or rows[0].get("deleted_by_requester"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found")
    return rows[0]


def accept_request(user_id: str, request_id: str) -> RequestRead:
    row = _get_row(request_id)
    if row["requester_id"] == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot accept your own request",
        )
    if row["status"] != RequestStatus.open.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Request is {row['status']}, not open",
        )

    # Conditional update: only succeed if it's still open. This avoids races where
    # two users hit Accept at the same time.
    updated = (
        get_supabase()
        .table("requests")
        .update({
            "helper_id": user_id,
            "status": RequestStatus.accepted.value,
            "accepted_at": _now_iso(),
        })
        .eq("id", request_id)
        .eq("status", RequestStatus.open.value)
        .execute()
        .data
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Request was just accepted by someone else",
        )
    return get_request(request_id, user_id)


def schedule_request(user_id: str, request_id: str, payload: ScheduleRequest) -> RequestRead:
    row = _get_row(request_id)
    if user_id not in (row["requester_id"], row.get("helper_id")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the requester or helper can schedule",
        )
    if row["status"] != RequestStatus.accepted.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Request must be accepted to schedule (currently {row['status']})",
        )

    moderated = ensure_allowed(row.get("topic"), row.get("description"), payload.meeting_info)
    get_supabase().table("requests").update({
        "scheduled_at": payload.scheduled_at.isoformat(),
        "meeting_info": payload.meeting_info,
        "moderated": moderated,
    }).eq("id", request_id).execute()
    return get_request(request_id, user_id)


def complete_request(user_id: str, request_id: str) -> RequestRead:
    row = _get_row(request_id)
    if user_id not in (row["requester_id"], row.get("helper_id")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the requester or helper can mark complete",
        )
    if row["status"] != RequestStatus.accepted.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Request must be accepted to complete (currently {row['status']})",
        )

    get_supabase().table("requests").update({
        "status": RequestStatus.completed.value,
        "completed_at": _now_iso(),
    }).eq("id", request_id).execute()
    return get_request(request_id, user_id)


def cancel_request(user_id: str, request_id: str) -> RequestRead:
    existing_rows = (
        get_supabase()
        .table("requests")
        .select("requester_id, status")
        .eq("id", request_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not existing_rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found")
    existing = existing_rows[0]
    if existing["requester_id"] != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the requester can cancel this request",
        )
    if existing["status"] not in (RequestStatus.open.value, RequestStatus.accepted.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only open or accepted requests can be cancelled",
        )

    get_supabase().table("requests").update(
        {"status": RequestStatus.cancelled.value}
    ).eq("id", request_id).execute()

    return get_request(request_id, user_id)


def delete_request(user_id: str, request_id: str) -> None:
    """Requester hides their completed request; its feedback still counts for the helper."""
    row = _get_row(request_id)
    if row["requester_id"] != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the requester can delete this request",
        )
    if row["status"] != RequestStatus.completed.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only completed requests can be deleted (currently {row['status']})",
        )
    (
        get_supabase()
        .table("requests")
        .update({"deleted_by_requester": True})
        .eq("id", request_id)
        .execute()
    )
