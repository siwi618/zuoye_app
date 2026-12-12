from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, StringConstraints

from app.services import moderation as svc
from app.services.names import display_name_taken

router = APIRouter(prefix="/moderation", tags=["moderation"])

DisplayNameStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]


class DisplayNameCheck(BaseModel):
    display_name: DisplayNameStr


class CheckResult(BaseModel):
    allowed: bool
    taken: bool = False  # another account has it (migration 0039)


@router.post("/display-name", response_model=CheckResult)
def check_display_name(payload: DisplayNameCheck) -> CheckResult:
    # No auth: called from the sign-up form before the account exists. A taken name isn't sent
    # for moderation: it has to change anyway.
    if display_name_taken(payload.display_name):
        return CheckResult(allowed=True, taken=True)
    return CheckResult(allowed=svc.is_allowed(payload.display_name))


internal_router = APIRouter(prefix="/internal/moderation", tags=["internal"])


@internal_router.post("/sweep")
def sweep() -> dict[str, int]:
    # Called by the Worker cron (src/index.ts); the Worker blocks /internal/*
    # from public traffic.
    return svc.sweep()
