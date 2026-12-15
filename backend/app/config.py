import json
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

# Default origins per environment — used when CORS_ORIGINS is not explicitly set.
# Keep this short and predictable; deployment-specific origins go in CORS_ORIGINS
# (wrangler.jsonc `vars` for prod, optional override in local `.env`).
DEFAULT_CORS_ORIGINS = {
    "development": ["http://localhost:3000", "http://localhost:5173"],
    "production": ["https://studycoral.com", "https://www.studycoral.com", "https://zuoyebang-app.pages.dev"],
}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    supabase_url: str = Field(default="", alias="SUPABASE_URL")
    supabase_anon_key: str = Field(default="", alias="SUPABASE_ANON_KEY")
    supabase_service_role_key: str = Field(default="", alias="SUPABASE_SERVICE_ROLE_KEY")
    supabase_jwt_secret: str = Field(default="", alias="SUPABASE_JWT_SECRET")

    # Optional: enables content moderation of user-posted text (see services/moderation.py).
    openai_api_key: str = Field(default="", alias="OPENAI_API_KEY")
    # DeepSeek: the chat model that first looks at students' home-page ads (services/ad_review.py).
    # Unset = no AI look, every ad waits for the student council.
    deepseek_api_key: str = Field(default="", alias="DEEPSEEK_API_KEY")
    ad_review_model: str = Field(default="deepseek-flash", alias="AD_REVIEW_MODEL")

    # Resend (Sending access for studycoral.com): emails a booker when the president cancels their
    # 场地预约. Unset = no email.
    resend_api_key: str = Field(default="", alias="RESEND_API_KEY")

    # Kill switch for video uploads (images keep working). Existing videos stay visible.
    media_video_enabled: bool = Field(default=True, alias="MEDIA_VIDEO_ENABLED")

    # Stored as a raw string so pydantic-settings doesn't try to JSON-decode it
    # (the list[str] heuristic silently falls back to default on parse failure,
    # which masked CORS misconfig in prod). Parsed via the cors_origins property.
    # Empty → fall back to DEFAULT_CORS_ORIGINS[environment].
    cors_origins_raw: str = Field(default="", alias="CORS_ORIGINS")

    environment: str = Field(default="development", alias="ENVIRONMENT")

    @property
    def cors_origins(self) -> list[str]:
        raw = self.cors_origins_raw.strip()
        if not raw:
            return DEFAULT_CORS_ORIGINS.get(self.environment, DEFAULT_CORS_ORIGINS["development"])

        # Accept JSON-array form (["a","b"]) or comma-separated (a,b)
        if raw.startswith("["):
            try:
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    return [str(o).strip() for o in parsed if str(o).strip()]
            except json.JSONDecodeError:
                pass  # fall through to comma-split

        return [o.strip() for o in raw.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
