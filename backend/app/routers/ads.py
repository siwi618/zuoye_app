from fastapi import APIRouter, status

from app.deps import CurrentUserDep
from app.schemas.ads import (
    AdCreate,
    AdManaged,
    AdReport,
    AdReview,
    CheerState,
    CouncilAds,
    HomeAd,
    PromoteState,
    StudentAdCreate,
    StudentAdRead,
)
from app.services import ads as svc

router = APIRouter(prefix="/ads", tags=["ads"])


@router.get("/home", response_model=list[HomeAd])
def home(user: CurrentUserDep) -> list[HomeAd]:
    """The banners for the caller's home page, at most 5, in the order to show them."""
    return svc.home(user.id)


@router.post("/{ad_id}/seen", status_code=status.HTTP_204_NO_CONTENT)
def seen(user: CurrentUserDep, ad_id: str) -> None:
    svc.seen(user.id, ad_id)


@router.post("/{ad_id}/dismiss", status_code=status.HTTP_204_NO_CONTENT)
def dismiss(user: CurrentUserDep, ad_id: str) -> None:
    """✕: not shown to the caller again, on any device."""
    svc.dismiss(user.id, ad_id)


@router.post("/{ad_id}/cheer", response_model=CheerState)
def cheer(user: CurrentUserDep, ad_id: str) -> CheerState:
    """「想去」 / 「祝贺」: on, or off again."""
    return svc.cheer(user.id, ad_id)


@router.post("/{ad_id}/report", status_code=status.HTTP_204_NO_CONTENT)
def report(user: CurrentUserDep, ad_id: str, payload: AdReport) -> None:
    svc.report(user.id, ad_id, payload.reason)


@router.get("/council", response_model=CouncilAds)
def council_ads(user: CurrentUserDep) -> CouncilAds:
    """学生会 › 主页广告: the council's ads, for anyone on the council."""
    return svc.council_ads(user.id)


@router.post("", response_model=AdManaged, status_code=status.HTTP_201_CREATED)
def create(user: CurrentUserDep, payload: AdCreate) -> AdManaged:
    return svc.create(user.id, payload)


@router.post("/{ad_id}/review", response_model=AdManaged)
def review(user: CurrentUserDep, ad_id: str, payload: AdReview) -> AdManaged:
    return svc.review(user.id, ad_id, payload)


@router.post("/{ad_id}/withdraw", response_model=AdManaged)
def withdraw(user: CurrentUserDep, ad_id: str) -> AdManaged:
    return svc.withdraw(user.id, ad_id)


# ---- students promote their own polls and discussions (migration 0045) -------------------------
@router.get("/promote/{post_id}", response_model=PromoteState)
def promote_state(user: CurrentUserDep, post_id: str) -> PromoteState:
    """The 「推广到主页」 button on the caller's own poll or discussion."""
    return svc.promote_state(user.id, post_id)


@router.post("/promote", response_model=StudentAdRead, status_code=status.HTTP_201_CREATED)
def promote(user: CurrentUserDep, payload: StudentAdCreate) -> StudentAdRead:
    """Put in an ad for the caller's own post. The AI looks at once: the answer says whether it
    went up (or into the queue), was turned down (with the reason), or waits for the council."""
    return svc.promote(user.id, payload)


@router.post("/student/{ad_id}/review", response_model=StudentAdRead)
def review_student(user: CurrentUserDep, ad_id: str, payload: AdReview) -> StudentAdRead:
    """Anyone on the student council."""
    return svc.review_student(user.id, ad_id, payload)


@router.post("/student/{ad_id}/withdraw", response_model=StudentAdRead)
def withdraw_student(user: CurrentUserDep, ad_id: str) -> StudentAdRead:
    return svc.withdraw_student(user.id, ad_id)
