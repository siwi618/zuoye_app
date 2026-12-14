from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, field_validator, model_validator

from app.schemas.media import MAX_ATTACHMENTS, MediaRead

from app.schemas.request import ProfileSummary


class ForumTag(str, Enum):
    study_tips = "Study Tips"
    homework = "Homework"
    exams = "Exams"
    resources = "Resources"
    campus_life = "Campus Life"
    chat = "Chat"
    other = "Other"


class PostSort(str, Enum):
    hot = "hot"  # most viewed first
    new = "new"
    mine = "mine"  # the caller's own posts pinned on top (newest first), then the rest by views


class TimeRange(str, Enum):
    all = "all"
    day = "day"
    week = "week"
    month = "month"


class CommentSort(str, Enum):
    top = "top"  # most liked first
    new = "new"


TitleStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
CommentBodyStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class PostKind(str, Enum):
    discussion = "discussion"
    poll = "poll"  # 投票: a post with options to vote on (migration 0043)


class PollState(str, Enum):
    """The 投票 tab's filter."""
    open = "open"
    closed = "closed"  # past its deadline or ended early
    voted = "voted"  # the caller has voted
    mine = "mine"  # the caller started it


# A poll runs from an hour to three months (a little slack for clocks and month lengths).
POLL_MIN_DURATION = timedelta(minutes=55)
POLL_MAX_DURATION = timedelta(days=93)

OptionStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class PollCreate(BaseModel):
    multi: bool
    # 1 for single choice; for multiple choice, how many options a voter may pick (at least 2).
    max_choices: int = Field(ge=1, le=10)
    options: list[OptionStr] = Field(min_length=2, max_length=10)
    closes_at: datetime

    @field_validator("options")
    @classmethod
    def _distinct(cls, options: list[str]) -> list[str]:
        if len({o.casefold() for o in options}) != len(options):
            raise ValueError("options must be different from each other")
        return options

    @field_validator("closes_at")
    @classmethod
    def _within_range(cls, closes_at: datetime) -> datetime:
        if closes_at.tzinfo is None:
            raise ValueError("closes_at needs a time zone")
        left = closes_at - datetime.now(timezone.utc)
        if left < POLL_MIN_DURATION or left > POLL_MAX_DURATION:
            raise ValueError("a poll runs from one hour to three months")
        return closes_at

    @model_validator(mode="after")
    def _choices(self) -> "PollCreate":
        if not self.multi and self.max_choices != 1:
            raise ValueError("a single-choice poll takes one choice")
        if self.multi and not 2 <= self.max_choices <= len(self.options):
            raise ValueError("max_choices must be between 2 and the number of options")
        return self


class PostCreate(BaseModel):
    title: TitleStr
    # Required for a discussion; optional for a poll (its 补充说明).
    body: Annotated[str, StringConstraints(strip_whitespace=True, max_length=5000)] = ""
    tag: ForumTag
    media_ids: list[str] = Field(default_factory=list, max_length=MAX_ATTACHMENTS)
    # Set to start a poll instead of a discussion.
    poll: PollCreate | None = None

    @model_validator(mode="after")
    def _body(self) -> "PostCreate":
        if self.poll is None and not self.body:
            raise ValueError("a discussion needs a body")
        return self


class PollVoter(BaseModel):
    # All null: the voter deleted their account (shown as 已注销的同学); their vote still counts.
    id: str | None = None
    display_name: str | None = None
    worn_badge: str | None = None


class PollOptionRead(BaseModel):
    id: str
    label: str
    # Null while the caller may not see results yet (投完才能看).
    vote_count: int | None = None
    # Who chose it, oldest ballot first: on the poll's own page only, once results are visible.
    voters: list[PollVoter] | None = None


class PollRead(BaseModel):
    multi: bool
    max_choices: int
    closes_at: datetime
    ended_early_at: datetime | None = None
    closed: bool
    voter_count: int
    # The options the caller chose; null if they haven't voted.
    my_choices: list[str] | None = None
    # Voters and the author see results at once, everyone else once the poll has closed.
    results_visible: bool
    options: list[PollOptionRead]


class VoteCreate(BaseModel):
    option_ids: list[str] = Field(min_length=1, max_length=10)


class TopComment(BaseModel):
    """Most-liked comment on a post, previewed in the post list."""
    author_name: str
    author_badge: str | None = None  # the badge the author wears
    body: str
    like_count: int


class PostRead(BaseModel):
    id: str
    author: ProfileSummary
    title: str
    body: str
    media: list[MediaRead] = []
    tag: str
    view_count: int
    like_count: int
    comment_count: int
    liked_by_me: bool
    created_at: datetime
    top_comment: TopComment | None = None
    kind: PostKind = PostKind.discussion
    poll: PollRead | None = None


class CommentCreate(BaseModel):
    body: CommentBodyStr
    media_ids: list[str] = Field(default_factory=list, max_length=MAX_ATTACHMENTS)
    # Set to reply to a comment (top-level or a reply) on the same post.
    reply_to_id: str | None = None


class CommentRead(BaseModel):
    id: str
    post_id: str
    author: ProfileSummary
    body: str
    media: list[MediaRead] = []
    like_count: int
    liked_by_me: bool
    created_at: datetime
    # Replies only: the thread's top-level comment, and whose comment was answered.
    parent_id: str | None = None
    reply_to: ProfileSummary | None = None


class ViewResult(BaseModel):
    view_count: int


class LikeResult(BaseModel):
    liked: bool
    like_count: int
