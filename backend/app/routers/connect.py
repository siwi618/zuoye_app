"""Sign in to a partner page (e.g. the ARPG mini-games on play.studycoral.com) with the
caller's Coral Study account.

The signed-in user asks for a one-time sign-in link to one app from a fixed list. Supabase
makes the link without sending an email; opening it signs the same account in on the app's
page with a session of its own, so Coral Study's own session is untouched. Only the listed
return addresses are ever used: the caller names an app, never a URL.
"""

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

from app.deps import CurrentUserDep
from app.supabase_client import get_supabase

router = APIRouter(prefix="/connect", tags=["connect"])

# Apps that may borrow a Coral Study sign-in, and where their sign-in link lands.
# Each address must also be in Supabase Auth → URL Configuration → Redirect URLs.
APPS: dict[str, str] = {
    "jianding": "https://play.studycoral.com/jianding/",
}

UNKNOWN_APP = "unknown_app"


class ConnectRequest(BaseModel):
    app: str


class ConnectLink(BaseModel):
    url: str


@router.post("", response_model=ConnectLink)
def connect(body: ConnectRequest, user: CurrentUserDep) -> ConnectLink:
    return_to = APPS.get(body.app)
    if return_to is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=UNKNOWN_APP)

    sb = get_supabase()
    email = user.email or sb.auth.admin.get_user_by_id(user.id).user.email
    if not email:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="no_email")

    res = sb.auth.admin.generate_link(
        {"type": "magiclink", "email": email, "options": {"redirect_to": return_to}}
    )
    # The link belongs to the account named by the caller's own token: never anyone else's.
    if res.user is None or res.user.id != user.id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="account_mismatch")
    return ConnectLink(url=res.properties.action_link)
