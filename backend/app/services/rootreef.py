"""词根礁 (migration 0046): 催更 on the books still being written, once per person per book."""

from postgrest.exceptions import APIError

from app.schemas.rootreef import WantState
from app.supabase_client import get_supabase

_UNIQUE_VIOLATION = "23505"


def wants(user_id: str) -> WantState:
    db = get_supabase()
    counts = db.table("rootreef_want_counts").select("book,n").execute().data or []
    mine = db.table("rootreef_wants").select("book").eq("user_id", user_id).execute().data or []
    return WantState(
        counts={r["book"]: r["n"] for r in counts}, mine=sorted(r["book"] for r in mine)
    )


def set_want(user_id: str, book: str, on: bool) -> WantState:
    """Urge a book, or take it back. Setting what is already so changes nothing, so a press sent
    twice (or old 想看 brought over from the browser) never counts twice."""
    db = get_supabase()
    if on:
        try:
            db.table("rootreef_wants").insert({"book": book, "user_id": user_id}).execute()
        except APIError as exc:
            if exc.code != _UNIQUE_VIOLATION:
                raise
    else:
        db.table("rootreef_wants").delete().eq("book", book).eq("user_id", user_id).execute()
    return wants(user_id)
