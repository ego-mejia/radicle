import logging
import os
from functools import lru_cache

from pydantic import Field
from pydantic_settings import (
    BaseSettings,
    DotEnvSettingsSource,
    EnvSettingsSource,
    PydanticBaseSettingsSource,
    SettingsConfigDict,
)

ENV_PREFIX = "RADICLE_"
# Between ADR 0046 and ADR 0050 the variables were GUMBALL_FACTORY_*. They are still read
# when the RADICLE_* one is missing, so an install keeps working; get_settings() logs a warning.
LEGACY_ENV_PREFIX = "GUMBALL_FACTORY_"

log = logging.getLogger(__name__)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix=ENV_PREFIX, env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://radicle:radicle@localhost:5432/radicle"
    base_url: str = "http://localhost:8000"
    timezone: str = "UTC"
    # Working days for burndowns, e.g. "mon,tue,wed,thu,fri".
    workdays: str = "mon,tue,wed,thu,fri"
    audit_retention_days: int = 730
    # None means auto: Secure cookies when base_url is https.
    cookie_secure: bool | None = None
    session_days: int = 14
    # The Mac app (ADR 0051): a key made on each launch that signs the local owner in, and
    # the macOS account the owner is created from on the first launch.
    desktop_key: str | None = Field(default=None, repr=False)
    desktop_user: str = "owner"
    desktop_user_name: str = "Owner"
    login_rate_limit_per_minute: int = 10
    log_level: str = "info"
    static_dir: str | None = Field(default=None, description="Built SPA to serve, if any")
    # Signs attachment URLs. Without it a key is derived from the database URL.
    secret_key: str | None = None
    storage: str = "local"  # local or s3
    storage_dir: str = "/data/attachments"
    # Local embedding models for Docs search (RAD-203). Empty: "models" next to storage_dir.
    models_dir: str | None = None
    s3_bucket: str = "radicle"
    s3_endpoint: str | None = None  # MinIO, R2...; empty for AWS
    s3_region: str = "us-east-1"
    s3_access_key: str | None = None
    s3_secret_key: str | None = None
    max_upload_mb: int = 25
    # Radi, the in-app assistant. When the provider is set here it overrides Admin → Settings.
    assistant_provider: str | None = None  # anthropic, openai or none
    assistant_api_key: str | None = None
    assistant_model: str | None = None
    assistant_base_url: str | None = None  # OpenAI-compatible servers: Ollama, LM Studio...
    image_default_resize: str = "large"
    # Email notifications (ADR 0038). No host, no email: in-app notifications only.
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from: str = "Radicle <radicle@localhost>"
    smtp_tls: bool = True  # STARTTLS; port 465 uses implicit TLS
    # PDF exports: the worker opens the app's print view in headless Chromium. The app's
    # address as the worker reaches it (base_url when unset) and the browser to use
    # (Playwright's own when unset).
    internal_url: str | None = None
    chromium_path: str | None = None

    @property
    def secure_cookies(self) -> bool:
        if self.cookie_secure is not None:
            return self.cookie_secure
        return self.base_url.startswith("https://")

    @property
    def signing_key(self) -> bytes:
        import hashlib

        # The "radicle:" salt predates the rename and stays: changing it would invalidate
        # every signed link already shared (ADR 0046).
        base = self.secret_key or f"radicle:{self.database_url}"
        return hashlib.sha256(base.encode()).digest()

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> tuple[PydanticBaseSettingsSource, ...]:
        return (
            init_settings,
            env_settings,
            dotenv_settings,
            EnvSettingsSource(settings_cls, env_prefix=LEGACY_ENV_PREFIX),
            DotEnvSettingsSource(settings_cls, env_prefix=LEGACY_ENV_PREFIX),
            file_secret_settings,
        )


def legacy_env_vars() -> list[str]:
    """GUMBALL_FACTORY_* variables in the environment that have no RADICLE_* twin."""
    return sorted(
        name
        for name in os.environ
        if name.startswith(LEGACY_ENV_PREFIX)
        and ENV_PREFIX + name.removeprefix(LEGACY_ENV_PREFIX) not in os.environ
    )


@lru_cache
def get_settings() -> Settings:
    legacy = legacy_env_vars()
    if legacy:
        log.warning(
            "Deprecated environment variables %s: rename them to %s*. "
            "The old names stop working in a future release.",
            ", ".join(legacy),
            ENV_PREFIX,
        )
    return Settings()
