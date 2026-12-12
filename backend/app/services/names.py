"""Display names are unique (migration 0039): case and surrounding spaces ignored, soft-deleted
accounts excluded. Asked before signing up and before renaming, so people can pick another."""

from app.supabase_client import get_supabase

# Sent as the error detail so the frontend can show a translated message.
NAME_TAKEN = "name_taken"


def display_name_taken(name: str, except_id: str | None = None) -> bool:
    """Whether another account (not `except_id`) already has this name."""
    return bool(
        get_supabase()
        .rpc("display_name_taken", {"p_name": name, "p_except": except_id})
        .execute()
        .data
    )
