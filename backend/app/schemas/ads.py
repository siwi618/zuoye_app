"""主页广告位 (migrations 0044, 0045): banners at the top of the home page.

System ads (the month's champion, new-feature notices) are run by the site; the student council
posts ads for its events (活动指南), reviewed by the president or vice the first times; students
promote their own polls and discussions, looked at by the AI first and the council after."""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.schemas.guide import CouncilPerson

AdKind = Literal["event", "champion", "notice", "poll", "discussion"]
# ended: a student's ad whose days are over or whose poll has closed (migration 0045).
AdStatus = Literal["pending", "approved", "rejected", "hidden", "removed", "withdrawn", "ended"]
# The fixed colour sets (frontend lib/adPalettes.ts). People pick from the first five; platinum
# is the champion's.
Palette = Literal["festive", "sport", "coral", "ocean", "dusk", "platinum"]
PostPalette = Literal["festive", "sport", "coral", "ocean", "dusk"]

_Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
_OptionalLine = Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)]
_Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
_Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class Champion(BaseModel):
    user_id: str
    display_name: str
    avatar_url: str | None = None
    month: date  # the month they won
    avg_rating: float | None = None
    feedback_count: int | None = None


class AdAuthor(BaseModel):
    """Who promoted a poll or discussion: shown on its tag."""

    display_name: str
    avatar_url: str | None = None


class AdPoll(BaseModel):
    voter_count: int
    closes_at: datetime  # when it closes (or closed early)
    multi: bool
    # Each option's share of the votes, in the poll's order: only the shape is drawn on the home
    # page, never the options' names or the numbers.
    shares: list[float]


class AdDiscussion(BaseModel):
    tag: str
    replies: int
    likes: int
    views: int


class HomeAd(BaseModel):
    """One banner as the home page shows it."""

    id: str
    kind: AdKind
    title: str
    line: str
    link: str | None = None  # a path on the site
    palette: Palette
    # Events: their days (Beijing), for 「10 天后」 / 「今天」.
    starts_on: date | None = None
    ends_on: date | None = None
    champion: Champion | None = None
    cheers: int = 0  # 「想去」 / 「祝贺」
    cheered: bool = False
    # Students' polls and discussions.
    author: AdAuthor | None = None
    poll: AdPoll | None = None
    discussion: AdDiscussion | None = None


class CheerState(BaseModel):
    cheers: int
    cheered: bool


class AdCreate(BaseModel):
    """A council member puts one of the council's events up."""

    guide_event_id: str
    line: _Line
    palette: PostPalette
    # First day on the home page; left out: as early as allowed (14 days before, or today).
    show_from: date | None = None


class StudentAdCreate(BaseModel):
    """A student promotes a poll or discussion they posted."""

    post_id: str
    line: _OptionalLine = ""  # left empty: the poll's options, or the start of the discussion
    palette: PostPalette
    days: int = Field(ge=1, le=7)


class AdReview(BaseModel):
    action: Literal["approve", "reject", "remove"]
    note: _Note = ""


class AdReport(BaseModel):
    reason: _Reason


class AdManaged(BaseModel):
    """One of the council's ads as the council sees it (学生会 › 主页广告)."""

    id: str
    guide_event_id: str
    event_title: str
    starts_on: date | None = None
    ends_on: date | None = None
    line: str
    palette: Palette
    show_from: date
    status: AdStatus
    created_by: CouncilPerson | None = None
    created_at: datetime
    reviewed_by: CouncilPerson | None = None  # None with status approved: went up without review
    review_note: str = ""
    seen: int = 0
    dismissed: int = 0
    cheers: int = 0
    reports: list[str] = []  # the reasons, for the president and vice only
    mine: bool = False
    live: bool = False  # approved and on the home page today


class SystemAdRead(BaseModel):
    """One of the site's own ads (the month's champion, a new-feature notice), as the council sees
    it: no review, shown for its dates."""

    id: str
    kind: Literal["champion", "notice"]
    title: str  # a notice's title, or the champion's name
    line: str
    palette: Palette
    show_from: date
    show_to: date
    state: Literal["upcoming", "live", "ended"]
    seen: int = 0
    dismissed: int = 0
    cheers: int = 0


class StudentAdRead(BaseModel):
    """A student's ad for one of their posts, as they see it on the post and the council sees it
    (学生会 › 主页广告 › 同学的申请)."""

    id: str
    post_id: str
    kind: Literal["poll", "discussion"]
    post_title: str
    line: str
    palette: Palette
    days: int
    status: AdStatus
    ai_verdict: Literal["pass", "reject", "unsure"] | None = None  # None: the AI couldn't look
    ai_note: str = ""  # the AI's reason
    review_note: str = ""  # the council's, when one of them decided
    reviewed_by: CouncilPerson | None = None  # None with a decision: the AI decided
    created_by: CouncilPerson | None = None
    created_at: datetime
    show_from: date | None = None  # once it has a place on the home page
    show_to: date | None = None
    live: bool = False  # on the home page today
    ended: bool = False  # its days are over, or its poll has closed
    queue_ahead: int | None = None  # approved and waiting its turn: how many are ahead of it
    seen: int = 0
    dismissed: int = 0
    reports: list[str] = []  # the reasons, for the council only
    month_count: int = 0  # how many its author has put in this month (council only)


class PromoteState(BaseModel):
    """The 「推广到主页」 button on the caller's own post."""

    current: StudentAdRead | None = None  # the latest for this post
    month_left: int  # ads the caller may still put in this month
    # Why a new one can't be put in now: the poll has closed, the month's 2 are used, or this
    # post already has one up or waiting.
    blocked: Literal["poll_closed", "month_limit", "taken"] | None = None
    max_days: int  # 7, or fewer when the poll closes sooner


class CouncilAds(BaseModel):
    ads: list[AdManaged]
    students: list[StudentAdRead] = []  # students' ads, the last 60 days, waiting ones first
    system: list[SystemAdRead] = []  # the site's own ads, up now or within the last 30 days
    can_review: bool  # president or vice
    trusted: bool  # the caller's next ad goes up without review
    week_left: int  # ads the caller may still post this week
