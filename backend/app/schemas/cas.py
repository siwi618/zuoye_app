"""CAS: 校内社团 and the CAS 负责人 (migration 0036)."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, field_validator

from app.schemas.guide import CouncilPerson
from app.schemas.media import MediaRead

CasType = Literal["C", "A", "S"]  # Creativity, Activity, Service
ClubStatus = Literal["pending", "active", "rejected", "archived"]

_Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
_Tagline = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
_Intro = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
_Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
_Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class ClubApply(BaseModel):
    """An application to found a club; the applicant becomes its 社长 once the CAS lead approves."""

    name: _Name
    tagline: _Tagline
    intro: _Intro = ""
    cas_types: list[CasType] = Field(min_length=1, max_length=3)
    logo_id: UUID | None = None
    note: _Note = ""  # to the CAS lead only

    @field_validator("cas_types")
    @classmethod
    def _unique(cls, v: list[CasType]) -> list[CasType]:
        return sorted(set(v), key="CAS".index)


class ClubSchoolInfo(BaseModel):
    """What the school decides, filled in by the CAS lead."""

    advisor: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""
    schedule: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = ""
    place: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""


class ClubReject(BaseModel):
    reason: _Reason


class ClubPresident(BaseModel):
    user_id: UUID


class ClubRead(BaseModel):
    id: str
    name: str
    tagline: str
    intro: str
    cas_types: list[CasType]
    logo: MediaRead | None = None
    status: ClubStatus
    president: CouncilPerson | None = None
    advisor: str = ""
    schedule: str = ""
    place: str = ""
    created_at: datetime
    decided_at: datetime | None = None
    archived_at: datetime | None = None
    # Only for the applicant and the CAS lead.
    note: str | None = None
    reject_reason: str | None = None


class CasMe(BaseModel):
    """The caller's side of CAS: whether they are the CAS lead (and how many applications wait
    for them), and their own applications that are waiting or were rejected lately."""

    is_lead: bool = False
    waiting: int = 0
    applications: list[ClubRead] = []
