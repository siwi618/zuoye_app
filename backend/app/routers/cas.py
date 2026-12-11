from uuid import UUID

from fastapi import APIRouter, Query, Response, status

from app.deps import CurrentUserDep
from app.schemas.cas import CasMe, ClubApply, ClubPresident, ClubRead, ClubReject, ClubSchoolInfo
from app.schemas.guide import CouncilPerson
from app.services import cas as svc

router = APIRouter(prefix="/cas", tags=["cas"])


@router.get("/me", response_model=CasMe)
def me(user: CurrentUserDep) -> CasMe:
    """Whether the caller is the CAS lead (with how many applications wait), and their own
    applications waiting or rejected in the last 30 days."""
    return svc.me(user.id)


@router.get("/clubs", response_model=list[ClubRead])
def list_clubs(user: CurrentUserDep, archived: bool = False) -> list[ClubRead]:
    """Running clubs by name, or (archived) the closed ones, 往届社团."""
    _ = user
    return svc.list_clubs(archived)


@router.post("/clubs", response_model=ClubRead, status_code=201)
def apply(user: CurrentUserDep, payload: ClubApply) -> ClubRead:
    """Applies to found a club (409 club_name_taken / club_already_president; 422
    content_rejected)."""
    return svc.apply(user.id, payload)


@router.delete("/clubs/{club_id}", status_code=204)
def withdraw(user: CurrentUserDep, club_id: UUID) -> Response:
    """The applicant takes back an application still waiting."""
    svc.withdraw(user.id, str(club_id))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---- the CAS lead ------------------------------------------------------------------------------
@router.get("/applications", response_model=list[ClubRead])
def list_applications(user: CurrentUserDep) -> list[ClubRead]:
    """The applications waiting, oldest first (403 cas_lead_required)."""
    return svc.list_applications(user.id)


@router.post("/clubs/{club_id}/approve", response_model=ClubRead)
def approve(user: CurrentUserDep, club_id: UUID) -> ClubRead:
    """Approves an application: the club runs, its applicant is 社长 (409 club_not_pending)."""
    return svc.approve(user.id, str(club_id))


@router.post("/clubs/{club_id}/reject", response_model=ClubRead)
def reject(user: CurrentUserDep, club_id: UUID, payload: ClubReject) -> ClubRead:
    """Rejects an application with a reason the applicant sees (409 club_not_pending)."""
    return svc.reject(user.id, str(club_id), payload.reason)


@router.put("/clubs/{club_id}/school", response_model=ClubRead)
def set_school_info(user: CurrentUserDep, club_id: UUID, payload: ClubSchoolInfo) -> ClubRead:
    """Sets the advisor, when and where (what the school decides)."""
    return svc.set_school_info(user.id, str(club_id), payload)


@router.put("/clubs/{club_id}/president", response_model=ClubRead)
def set_president(user: CurrentUserDep, club_id: UUID, payload: ClubPresident) -> ClubRead:
    """Changes a club's 社长 (409 club_already_president if they run another club)."""
    return svc.set_president(user.id, str(club_id), str(payload.user_id))


@router.post("/clubs/{club_id}/archive", response_model=ClubRead)
def archive(user: CurrentUserDep, club_id: UUID) -> ClubRead:
    """Closes a club (停办); it stays under 往届社团."""
    return svc.archive(user.id, str(club_id))


@router.get("/users", response_model=list[CouncilPerson])
def search_people(
    user: CurrentUserDep, q: str = Query(default="", max_length=50)
) -> list[CouncilPerson]:
    """People by name, for picking a club's 社长."""
    return svc.search_people(user.id, q)
