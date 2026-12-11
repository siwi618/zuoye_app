from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Query, Response, status

from app.deps import CurrentUserDep
from app.schemas.booking import (
    BookingCheck,
    BookingCreate,
    BookingDefaults,
    BookingRead,
    BookingRemove,
    BookingRemoved,
    BookingUpdate,
    Scope,
    SlotCheck,
)
from app.schemas.guide import CouncilPerson
from app.services import booking as svc

router = APIRouter(prefix="/booking", tags=["booking"])


@router.get("", response_model=list[BookingRead])
def list_between(user: CurrentUserDep, start: datetime, end: datetime) -> list[BookingRead]:
    """Every room's bookings overlapping [start, end), at most 62 days."""
    return svc.list_between(user.id, start, end)


@router.get("/mine", response_model=list[BookingRead])
def mine(user: CurrentUserDep, past: bool = False) -> list[BookingRead]:
    """The caller's bookings and those they are a member of: not over yet, earliest first; or
    (past) the latest 30 that are over."""
    return svc.mine(user.id, past)


@router.get("/defaults", response_model=BookingDefaults)
def defaults(user: CurrentUserDep) -> BookingDefaults:
    """The name and contact the booking form starts with."""
    return svc.defaults(user.id, user.email)


@router.get("/users", response_model=list[CouncilPerson])
def search_people(
    user: CurrentUserDep, q: str = Query(default="", max_length=50)
) -> list[CouncilPerson]:
    """People by name, for adding members."""
    _ = user
    return svc.search_people(q)


@router.post("/check", response_model=list[SlotCheck])
def check(user: CurrentUserDep, payload: BookingCheck) -> list[SlotCheck]:
    """Who has these times, and the nearest free ones (422 booking_bad_time)."""
    return svc.check(user.id, payload.room, payload.slots, [str(i) for i in payload.ignore_ids])


@router.post("", response_model=list[BookingRead], status_code=201)
def create(user: CurrentUserDep, payload: BookingCreate) -> list[BookingRead]:
    """Books one time or the weeks of a 「本月每周 X」, all or none (409 booking_taken; 422
    booking_bad_time / content_rejected)."""
    return svc.create(user.id, payload)


@router.put("/{booking_id}", response_model=list[BookingRead])
def update(user: CurrentUserDep, booking_id: UUID, payload: BookingUpdate) -> list[BookingRead]:
    """The booker changes a booking (scope following: and the later weeks) (409 booking_taken)."""
    return svc.update(user.id, str(booking_id), payload)


@router.delete("/{booking_id}", status_code=204)
def delete(user: CurrentUserDep, booking_id: UUID, scope: Scope = "one") -> Response:
    """The booker cancels a booking (scope following: and the later weeks)."""
    svc.delete(user.id, str(booking_id), scope)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{booking_id}/remove", response_model=BookingRemoved)
def remove(user: CurrentUserDep, booking_id: UUID, payload: BookingRemove) -> BookingRemoved:
    """The student council president cancels someone's booking; the booker is emailed why, and
    the answer says whether that email went."""
    return svc.remove(user.id, str(booking_id), payload.scope, payload.reason)
