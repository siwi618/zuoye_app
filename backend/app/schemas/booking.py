"""场地预约 (migrations 0037, 0040)."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints

from app.schemas.guide import CouncilPerson

Room = Literal["large", "small", "dance"]
ROOMS: tuple[Room, ...] = ("large", "small", "dance")
# Changing or cancelling one week of a 「本月每周 X」: just that one, or it and the weeks after.
Scope = Literal["one", "following"]
# Whose meeting it is: IB, A-Level or SIFLS (migration 0040). Bookings made before have none.
Department = Literal["ib", "alevel", "sifls"]

_Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
_Booker = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
_Contact = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
_MemberName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
_Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class Slot(BaseModel):
    starts_at: datetime
    ends_at: datetime


class BookingFields(BaseModel):
    title: _Title
    booker_name: _Booker
    contact: _Contact
    member_ids: list[UUID] = Field(default=[], max_length=30)
    member_names: list[_MemberName] = Field(default=[], max_length=30)
    # The site always sends one; None only keeps an older page (or an older booking) working.
    department: Department | None = None


class BookingCreate(BookingFields):
    """One booking, or the weeks of a 「本月每周 X」 (all in one month): booked together or not
    at all."""

    room: Room
    slots: list[Slot] = Field(min_length=1, max_length=6)


class BookingUpdate(BookingFields):
    """Changes a booking; with scope 'following' also the weeks after it in its 「本月每周 X」,
    which take the same room and clock times on their own days (the day itself can't change)."""

    scope: Scope = "one"
    room: Room
    starts_at: datetime
    ends_at: datetime


class BookingCheck(BaseModel):
    """Is the room free at these times? ignore_ids: the bookings being changed."""

    room: Room
    slots: list[Slot] = Field(min_length=1, max_length=6)
    ignore_ids: list[UUID] = Field(default=[], max_length=6)


class BookingRemove(BaseModel):
    """The president cancels someone's booking; the reason goes in the email to them."""

    scope: Scope = "one"
    reason: _Reason


class BookingRemoved(BaseModel):
    """What happened to the email when the president cancelled a booking: sent; not sent because
    the server has no Resend key, the booker has no address or Resend said no (detail says why);
    or none was due (own: the president's own booking)."""

    email: Literal["sent", "no_key", "no_address", "failed", "own"]
    detail: str | None = None


class BookingRead(BaseModel):
    id: str
    room: Room
    starts_at: datetime
    ends_at: datetime
    title: str
    booker_name: str
    contact: str
    members: list[CouncilPerson] = []
    member_names: list[str] = []
    department: Department | None = None
    series_id: str | None = None
    series_index: int | None = None  # 1-based week within its 「本月每周 X」
    series_total: int | None = None
    mine: bool = False  # the caller booked it (and so may change it)
    # Someone else's, seen by someone not in it (nor the council's president or vice): the title,
    # contact and members come empty (services/booking.py).
    hidden: bool = False


class SlotCheck(BaseModel):
    """For one slot: who has it, the nearest free times of the same length that day (before and
    after), and the other rooms free at that time."""

    conflicts: list[BookingRead] = []
    before: Slot | None = None
    after: Slot | None = None
    free_rooms: list[Room] = []


class BookingDefaults(BaseModel):
    """What the booking form fills in: the name, contact and department of the caller's last
    booking, or their nickname and email (and no department)."""

    booker_name: str
    contact: str
    department: Department | None = None
