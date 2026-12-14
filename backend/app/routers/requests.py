from fastapi import APIRouter, Query

from app.deps import CurrentUserDep
from app.schemas.forum import CommentSort, LikeResult, TimeRange
from app.schemas.message import MessageCreate, MessageRead
from app.schemas.request import (
    RequestCreate,
    RequestRead,
    RequestStatus,
    RequestUpdate,
    ScheduleRequest,
)
from app.schemas.request_comment import RequestCommentCreate, RequestCommentRead
from app.services import messages as messages_svc
from app.services import request_comments as comments_svc
from app.services import requests as svc
from app.services.forum import since_for

router = APIRouter(prefix="/requests", tags=["requests"])


@router.get("", response_model=list[RequestRead])
def list_requests(
    user: CurrentUserDep,
    # Repeat to match any of several statuses: ?status=open&status=accepted
    status: list[RequestStatus] | None = Query(default=None),
    subject: str | None = Query(default=None),
    grade: str | None = Query(default=None),
    mine: bool = Query(default=False),
    exclude_mine: bool = Query(default=False),
    helping: bool = Query(default=False),
    posted: bool = Query(default=False),
    hide_cancelled: bool = Query(default=False),
    # Narrows completed requests to the ones the caller still has to rate (true) or has rated (false).
    awaiting_review: bool | None = Query(default=None),
    # 请求广场: search words, the subjects whose names match them, and how far back to look.
    q: str | None = Query(default=None, max_length=100),
    q_subject: list[str] | None = Query(default=None),
    time_range: TimeRange = Query(default=TimeRange.all, alias="range"),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[RequestRead]:
    return svc.list_requests(
        user.id,
        status_filter=status,
        subject=subject,
        grade=grade,
        mine=mine,
        exclude_mine=exclude_mine,
        helping=helping,
        posted=posted,
        hide_cancelled=hide_cancelled,
        awaiting_review=awaiting_review,
        q=q,
        q_subjects=q_subject,
        since=since_for(time_range),
        limit=limit,
    )


@router.post("", response_model=RequestRead, status_code=201)
def create_request(user: CurrentUserDep, payload: RequestCreate) -> RequestRead:
    return svc.create_request(user.id, payload)


@router.get("/{request_id}", response_model=RequestRead)
def get_request(user: CurrentUserDep, request_id: str) -> RequestRead:
    return svc.get_request(request_id, user.id)


@router.patch("/{request_id}", response_model=RequestRead)
def update_request(
    user: CurrentUserDep, request_id: str, payload: RequestUpdate
) -> RequestRead:
    return svc.update_request(user.id, request_id, payload)


@router.post("/{request_id}/accept", response_model=RequestRead)
def accept_request(user: CurrentUserDep, request_id: str) -> RequestRead:
    return svc.accept_request(user.id, request_id)


@router.post("/{request_id}/schedule", response_model=RequestRead)
def schedule_request(
    user: CurrentUserDep, request_id: str, payload: ScheduleRequest
) -> RequestRead:
    return svc.schedule_request(user.id, request_id, payload)


@router.post("/{request_id}/complete", response_model=RequestRead)
def complete_request(user: CurrentUserDep, request_id: str) -> RequestRead:
    return svc.complete_request(user.id, request_id)


@router.delete("/{request_id}", status_code=204)
def delete_request(user: CurrentUserDep, request_id: str) -> None:
    svc.delete_request(user.id, request_id)


@router.post("/{request_id}/cancel", response_model=RequestRead)
def cancel_request(user: CurrentUserDep, request_id: str) -> RequestRead:
    return svc.cancel_request(user.id, request_id)


@router.get("/{request_id}/messages", response_model=list[MessageRead])
def list_messages(user: CurrentUserDep, request_id: str) -> list[MessageRead]:
    return messages_svc.list_messages(user.id, request_id)


@router.post("/{request_id}/messages", response_model=MessageRead, status_code=201)
def send_message(user: CurrentUserDep, request_id: str, payload: MessageCreate) -> MessageRead:
    return messages_svc.send_message(user.id, request_id, payload)


# Public comment section (求助评论区); the private chat above is for requester and helper only.
@router.get("/{request_id}/comments", response_model=list[RequestCommentRead])
def list_comments(
    user: CurrentUserDep,
    request_id: str,
    sort: CommentSort = Query(default=CommentSort.top),
) -> list[RequestCommentRead]:
    return comments_svc.list_comments(user.id, request_id, sort=sort)


@router.post("/{request_id}/comments", response_model=RequestCommentRead, status_code=201)
def create_comment(
    user: CurrentUserDep, request_id: str, payload: RequestCommentCreate
) -> RequestCommentRead:
    return comments_svc.create_comment(user.id, request_id, payload)


@router.delete("/comments/{comment_id}", status_code=204)
def delete_comment(user: CurrentUserDep, comment_id: str) -> None:
    comments_svc.delete_comment(user.id, comment_id)


@router.post("/comments/{comment_id}/like", response_model=LikeResult)
def toggle_comment_like(user: CurrentUserDep, comment_id: str) -> LikeResult:
    return comments_svc.toggle_comment_like(user.id, comment_id)
