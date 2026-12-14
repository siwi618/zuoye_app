"""Public comments under a one-to-one request (求助评论区), built like forum comments.

Anyone signed in can read and write them while the request is visible; a cancelled request keeps
its comments but takes no new ones. Only a comment's author can delete it, the requester can't.
The private chat between requester and helper is services/messages.py.
"""

from fastapi import HTTPException, status

from app.schemas.forum import CommentSort, LikeResult
from app.schemas.media import MediaRead
from app.schemas.request import ProfileSummary, RequestStatus
from app.schemas.request_comment import RequestCommentCreate, RequestCommentRead
from app.services import media as media_svc
from app.services.forum import _deleted_user_ids, _fetch_profiles, _liked_ids, _toggle_like
from app.services.moderation import ensure_allowed
from app.services.requests import _is_hidden
from app.supabase_client import get_supabase

_TABLE = "request_comments"
_LIKES = "request_comment_likes"


def _visible_request(request_id: str) -> dict:
    rows = (
        get_supabase()
        .table("requests")
        .select("id, requester_id, helper_id, status, moderation_flagged, deleted_by_requester")
        .eq("id", request_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if rows:
        row = rows[0]
        ids = {row["requester_id"]} | ({row["helper_id"]} if row.get("helper_id") else set())
        if not _is_hidden(row, _fetch_profiles(ids)):
            return row
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Request not found")


def _get_comment_row(comment_id: str) -> dict:
    rows = (
        get_supabase().table(_TABLE).select("*").eq("id", comment_id).limit(1).execute().data or []
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found")
    return rows[0]


def _hydrate(
    row: dict, profiles: dict[str, dict], liked: set[str], media_by_id: dict[str, MediaRead]
) -> RequestCommentRead:
    return RequestCommentRead(
        id=row["id"],
        request_id=row["request_id"],
        author=ProfileSummary(**profiles[row["author_id"]]),
        body=row["body"],
        media=media_svc.attached(row, media_by_id),
        like_count=row["like_count"],
        liked_by_me=row["id"] in liked,
        created_at=row["created_at"],
        parent_id=row.get("parent_id"),
        reply_to=(
            ProfileSummary(**profiles[row["reply_to_user_id"]])
            if row.get("reply_to_user_id") in profiles
            else None
        ),
    )


def list_comments(
    user_id: str, request_id: str, *, sort: CommentSort = CommentSort.top
) -> list[RequestCommentRead]:
    _visible_request(request_id)
    query = (
        get_supabase()
        .table(_TABLE)
        .select("*")
        .eq("request_id", request_id)
        .eq("moderation_flagged", False)
    )
    deleted = _deleted_user_ids()
    if deleted:
        query = query.not_.in_("author_id", deleted)
    if sort == CommentSort.top:
        query = query.order("like_count", desc=True).order("created_at")
    else:
        query = query.order("created_at", desc=True)

    rows = query.execute().data or []
    # A reply is hidden along with its thread's top-level comment.
    visible_tops = {r["id"] for r in rows if not r.get("parent_id")}
    rows = [r for r in rows if not r.get("parent_id") or r["parent_id"] in visible_tops]
    if not rows:
        return []

    user_ids = {r["author_id"] for r in rows} | {
        r["reply_to_user_id"] for r in rows if r.get("reply_to_user_id")
    }
    profiles = _fetch_profiles(user_ids)
    liked = _liked_ids(_LIKES, "comment_id", user_id, [r["id"] for r in rows])
    media_by_id = media_svc.fetch(media_svc.all_ids(rows))
    return [_hydrate(r, profiles, liked, media_by_id) for r in rows]


def create_comment(
    user_id: str, request_id: str, payload: RequestCommentCreate
) -> RequestCommentRead:
    request = _visible_request(request_id)
    if request["status"] == RequestStatus.cancelled.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This request was cancelled; it takes no new comments",
        )
    parent_id = reply_to_user_id = None
    if payload.reply_to_id:
        target = _get_comment_row(payload.reply_to_id)
        if target["request_id"] != request_id or target["moderation_flagged"]:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found")
        # Replies to a reply join the same thread, under its top-level comment.
        parent_id = target.get("parent_id") or target["id"]
        reply_to_user_id = target["author_id"]
    moderated = ensure_allowed(payload.body)
    media_ids = media_svc.validate_attachments(user_id, payload.media_ids)
    inserted = (
        get_supabase()
        .table(_TABLE)
        .insert({
            "request_id": request_id,
            "author_id": user_id,
            "body": payload.body,
            "media_ids": media_ids,
            "moderated": moderated,
            "parent_id": parent_id,
            "reply_to_user_id": reply_to_user_id,
        })
        .execute()
        .data
    )
    row = (inserted or [None])[0]
    if not row:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create comment",
        )
    profiles = _fetch_profiles({user_id} | ({reply_to_user_id} if reply_to_user_id else set()))
    return _hydrate(row, profiles, set(), media_svc.fetch(set(media_ids)))


def delete_comment(user_id: str, comment_id: str) -> None:
    row = _get_comment_row(comment_id)
    if row["author_id"] != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the author can delete this comment",
        )
    db = get_supabase()
    # Replies are removed by ON DELETE CASCADE; their attachments need deleting too.
    replies = db.table(_TABLE).select("media_ids").eq("parent_id", comment_id).execute().data or []
    db.table(_TABLE).delete().eq("id", comment_id).execute()
    media_svc.delete([m for r in [row, *replies] for m in (r.get("media_ids") or [])])


def toggle_comment_like(user_id: str, comment_id: str) -> LikeResult:
    row = _get_comment_row(comment_id)
    _visible_request(row["request_id"])
    liked = _toggle_like(_LIKES, "comment_id", comment_id, user_id)
    return LikeResult(liked=liked, like_count=_get_comment_row(comment_id)["like_count"])
