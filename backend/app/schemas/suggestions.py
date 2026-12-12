"""意见箱 (migration 0041): what people tell the site, and the site maintainers who answer.

Named suggestions: "feedback" is already the reviews of help requests."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, StringConstraints

from app.schemas.guide import CouncilPerson

Kind = Literal["bug", "idea", "other"]  # 出问题了 / 想要新功能 / 其他想法
Status = Literal["new", "doing", "done", "declined"]  # 已收到 / 在做 / 已解决 / 暂不做

_Reply = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]


class SuggestionSent(BaseModel):
    id: int
    anonymous: bool


class SuggestionMine(BaseModel):
    """One the caller sent with their name (anonymous ones can't be found again)."""

    id: int
    kind: Kind
    body: str
    status: Status
    reply: str | None = None
    replied_at: datetime | None = None
    created_at: datetime
    unseen: bool = False  # changed since the caller last looked


class SuggestionRead(BaseModel):
    """One as a maintainer sees it. sender is None when it was sent anonymously (or the account is
    gone)."""

    id: int
    kind: Kind
    body: str
    page: str | None = None
    device: str | None = None
    screenshot_url: str | None = None  # a link that works for an hour
    sender: CouncilPerson | None = None
    status: Status
    reply: str | None = None
    replied_by: CouncilPerson | None = None
    replied_at: datetime | None = None
    created_at: datetime


class SuggestionList(BaseModel):
    items: list[SuggestionRead]
    counts: dict[str, int]  # how many of each status


class SuggestionUpdate(BaseModel):
    """A maintainer sets where it stands and/or replies (the sender gets a red dot, and an email
    for a reply)."""

    status: Status | None = None
    reply: _Reply | None = None


class SuggestionSaved(BaseModel):
    """email: what happened to the reply email — sent; none due (no reply, or anonymous); or not
    sent (no Resend key, no address, Resend said no: detail says why)."""

    item: SuggestionRead
    email: Literal["sent", "none", "no_key", "no_address", "failed"]
    detail: str | None = None


class SuggestionStatus(BaseModel):
    """For the red dots: whether the caller is a maintainer and how many are still new; and how
    many of the caller's own have changed since they last looked."""

    maintainer: bool
    waiting: int = 0
    unseen: int = 0


class SuggestionInfo(BaseModel):
    """Who reads them, shown in the box (also to people not signed in)."""

    maintainers: list[str]


class Maintainer(BaseModel):
    person: CouncilPerson
    since: datetime


class MaintainerAdd(BaseModel):
    user_id: UUID
