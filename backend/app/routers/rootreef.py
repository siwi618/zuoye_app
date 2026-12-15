from fastapi import APIRouter

from app.deps import CurrentUserDep
from app.schemas.rootreef import WantableBook, WantState
from app.services import rootreef as svc

router = APIRouter(prefix="/rootreef", tags=["rootreef"])


@router.get("/wants", response_model=WantState)
def wants(user: CurrentUserDep) -> WantState:
    """How many are waiting for each book still being written, and which the caller urged."""
    return svc.wants(user.id)


@router.put("/wants/{book}", response_model=WantState)
def urge(user: CurrentUserDep, book: WantableBook) -> WantState:
    """催更: once per person per book; again changes nothing. 422 for a book that can't be urged."""
    return svc.set_want(user.id, book, True)


@router.delete("/wants/{book}", response_model=WantState)
def take_back(user: CurrentUserDep, book: WantableBook) -> WantState:
    return svc.set_want(user.id, book, False)
