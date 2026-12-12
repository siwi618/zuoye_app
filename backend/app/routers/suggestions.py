from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, File, Form, Query, Request, Response, UploadFile, status

from app.deps import CurrentUserDep, OptionalUserDep
from app.schemas.guide import CouncilPerson
from app.schemas.suggestions import (
    Kind,
    Maintainer,
    MaintainerAdd,
    Status,
    SuggestionInfo,
    SuggestionList,
    SuggestionMine,
    SuggestionSaved,
    SuggestionSent,
    SuggestionStatus,
    SuggestionUpdate,
)
from app.services import suggestions as svc

router = APIRouter(prefix="/suggestions", tags=["suggestions"])


def _ip(request: Request) -> str | None:
    # Cloudflare passes the visitor's address through the Worker to the container.
    forwarded = request.headers.get("cf-connecting-ip")
    return forwarded or (request.client.host if request.client else None)


@router.get("/info", response_model=SuggestionInfo)
def info() -> SuggestionInfo:
    """Who reads them. Open to everyone, signed in or not."""
    return svc.info()


@router.post("", response_model=SuggestionSent, status_code=201)
def send(
    request: Request,
    user: OptionalUserDep,
    kind: Annotated[Kind, Form()],
    body: Annotated[str, Form(max_length=2000)],
    device_key: Annotated[str, Form(min_length=8, max_length=64)],
    anonymous: Annotated[bool, Form()] = False,
    page: Annotated[str | None, Form(max_length=200)] = None,
    device: Annotated[str | None, Form(max_length=120)] = None,
    screenshot: Annotated[UploadFile | None, File()] = None,
) -> SuggestionSent:
    """Sends one, signed in or not (not signed in = anonymous). 429 suggestion_too_many past the
    day's limit; 422 content_rejected."""
    return svc.send(
        user.id if user else None,
        kind=kind,
        body=body,
        page=page,
        device=device,
        anonymous=anonymous,
        device_key=device_key,
        ip=_ip(request),
        screenshot=screenshot,
    )


@router.get("/status", response_model=SuggestionStatus)
def status_of(user: CurrentUserDep) -> SuggestionStatus:
    """For the red dots."""
    return svc.status_of(user.id)


@router.get("/mine", response_model=list[SuggestionMine])
def mine(user: CurrentUserDep) -> list[SuggestionMine]:
    """The caller's own, sent with their name, newest first."""
    return svc.mine(user.id)


@router.post("/mine/seen", status_code=status.HTTP_204_NO_CONTENT)
def mark_seen(user: CurrentUserDep) -> Response:
    svc.mark_seen(user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("", response_model=SuggestionList)
def list_all(
    user: CurrentUserDep, status_: Annotated[Status | None, Query(alias="status")] = None
) -> SuggestionList:
    """Maintainers: the latest ones (of one status or all) and how many of each."""
    return svc.list_all(user.id, status_)


@router.patch("/{suggestion_id}", response_model=SuggestionSaved)
def update(user: CurrentUserDep, suggestion_id: int, payload: SuggestionUpdate) -> SuggestionSaved:
    """Maintainers: set where it stands and/or reply."""
    return svc.update(user.id, suggestion_id, payload)


@router.get("/maintainers", response_model=list[Maintainer])
def maintainers(user: CurrentUserDep) -> list[Maintainer]:
    return svc.maintainers(user.id)


@router.post("/maintainers", response_model=list[Maintainer])
def add_maintainer(user: CurrentUserDep, payload: MaintainerAdd) -> list[Maintainer]:
    """At most 3 (409 maintainers_full / maintainer_already)."""
    return svc.add_maintainer(user.id, str(payload.user_id))


@router.delete("/maintainers/{user_id}", response_model=list[Maintainer])
def remove_maintainer(user: CurrentUserDep, user_id: UUID) -> list[Maintainer]:
    """Oneself too, but not the last one (409 maintainer_last)."""
    return svc.remove_maintainer(user.id, str(user_id))


@router.get("/users", response_model=list[CouncilPerson])
def search_users(
    user: CurrentUserDep, q: Annotated[str, Query(max_length=50)] = ""
) -> list[CouncilPerson]:
    """Maintainers: people by name, to add one."""
    return svc.search_people(user.id, q)
