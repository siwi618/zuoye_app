from fastapi import APIRouter, status

from app.deps import CurrentUserDep
from app.schemas.ads import AdCreate, AdManaged, AdReport, AdReview, CheerState, CouncilAds, HomeAd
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
