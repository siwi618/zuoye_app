"""主页广告位 (migration 0044): banners at the top of the home page.

System ads (the month's champion, new-feature notices) are run by the site; the student council
posts ads for its events (活动指南), reviewed by the president or vice the first times."""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints

from app.schemas.guide import CouncilPerson

AdKind = Literal["event", "champion", "notice"]
AdStatus = Literal["pending", "approved", "rejected", "hidden", "removed", "withdrawn"]
# The fixed colour sets (frontend lib/adPalettes.ts). People pick from the first five; platinum
# is the champion's.
Palette = Literal["festive", "sport", "coral", "ocean", "dusk", "platinum"]
PostPalette = Literal["festive", "sport", "coral", "ocean", "dusk"]

_Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
_Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
_Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class Champion(BaseModel):
    user_id: str
    display_name: str
    avatar_url: str | None = None
    month: date  # the month they won
    avg_rating: float | None = None
    feedback_count: int | None = None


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


class CouncilAds(BaseModel):
    ads: list[AdManaged]
    system: list[SystemAdRead] = []  # the site's own ads, up now or within the last 30 days
    can_review: bool  # president or vice
    trusted: bool  # the caller's next ad goes up without review
    week_left: int  # ads the caller may still post this week
