import hashlib
import re
import warnings
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "sqlite:///./vargdarpan.db"
    jwt_secret_key: str = "local-development-only-change-me"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 30
    app_env: str = "development"
    cors_origins: str = "http://localhost:5173"
    biometric_encryption_key: str | None = None
    face_weights_dir: str | None = None
    face_match_threshold: float = 0.55
    face_match_margin: float = 0.08
    session_policy_mode: str = "testing"
    engagement_model_path: str | None = None
    engagement_service_url: str = "http://127.0.0.1:8001"
    engagement_service_timeout_seconds: float = 5.0
    engagement_interval_ms: int = 2000
    engagement_max_people: int = 25
    engagement_model_version: str = "mobilenetv2-classroom-engagement-v1"
    engagement_device: str = "auto"
    engagement_weights_path: str | None = None
    engagement_auto_start: bool = True

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def is_testing_mode(self) -> bool:
        return self.session_policy_mode.strip().lower() != "production"

    @model_validator(mode="after")
    def production_requires_secrets(self):
        raw_key = self.biometric_encryption_key
        if raw_key and not re.fullmatch(r"[0-9a-fA-F]{64}", raw_key):
            raise ValueError("BIOMETRIC_ENCRYPTION_KEY must contain exactly 64 hexadecimal characters")
        if self.app_env.lower() in {"production", "prod"}:
            if not raw_key:
                raise ValueError("Production requires a dedicated BIOMETRIC_ENCRYPTION_KEY")
            legacy_key = hashlib.sha256(f"vargdarpan-biometric:{self.jwt_secret_key}".encode("utf-8")).digest()
            if bytes.fromhex(raw_key) == legacy_key or raw_key == self.jwt_secret_key:
                raise ValueError("BIOMETRIC_ENCRYPTION_KEY must be independent of the JWT secret")
            if self.database_url.startswith("sqlite"):
                raise ValueError("Production requires a PostgreSQL DATABASE_URL")
            if self.jwt_secret_key in {"local-development-only-change-me", "replace-with-a-long-random-secret"} or len(self.jwt_secret_key) < 32:
                raise ValueError("Production requires a JWT_SECRET_KEY of at least 32 characters")
        return self

    @property
    def biometric_key_bytes(self) -> bytes:
        if self.biometric_encryption_key:
            return bytes.fromhex(self.biometric_encryption_key)
        # Preserve access to existing development records until their keys are migrated.
        warnings.warn(
            "Using the legacy biometric key in development. Migrate existing embeddings to a dedicated key.",
            RuntimeWarning,
            stacklevel=2,
        )
        return hashlib.sha256(f"vargdarpan-biometric:{self.jwt_secret_key}".encode("utf-8")).digest()

    @property
    def resolved_face_weights_dir(self) -> Path:
        if self.face_weights_dir:
            return Path(self.face_weights_dir)
        return Path(__file__).resolve().parents[3] / "ml_training" / "weights"

    @property
    def resolved_engagement_weights_path(self) -> Path:
        if self.engagement_weights_path:
            return Path(self.engagement_weights_path)
        return (
            Path(__file__).resolve().parents[3]
            / "ml_training"
            / "pretrained_engagement_test"
            / "cache"
            / "best_baseline.pth"
        )

    @property
    def cors_origin_list(self) -> list[str]:
        configured = {origin.strip().rstrip("/") for origin in self.cors_origins.split(",") if origin.strip()}
        configured.update({"http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"})
        return sorted(configured)


settings = Settings()
