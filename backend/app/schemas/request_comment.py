from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.forum import CommentBodyStr
from app.schemas.media import MAX_ATTACHMENTS, MediaRead
from app.schemas.request import ProfileSummary


class RequestCommentCreate(BaseModel):
    body: CommentBodyStr
    media_ids: list[str] = Field(default_factory=list, max_length=MAX_ATTACHMENTS)
    # Set to reply to a comment (top-level or a reply) on the same request.
    reply_to_id: str | None = None


class RequestCommentRead(BaseModel):
    id: str
    request_id: str
    author: ProfileSummary
    body: str
    media: list[MediaRead] = []
    like_count: int
    liked_by_me: bool
    created_at: datetime
    # Replies only: the thread's top-level comment, and whose comment was answered.
    parent_id: str | None = None
    reply_to: ProfileSummary | None = None
