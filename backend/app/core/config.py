import hashlib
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

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def is_testing_mode(self) -> bool:
        return self.session_policy_mode.strip().lower() != "production"

    @model_validator(mode="after")
    def production_requires_secrets(self):
        if self.app_env.lower() in {"production", "prod"}:
            if self.database_url.startswith("sqlite"):
                raise ValueError("Production requires a PostgreSQL DATABASE_URL")
            if self.jwt_secret_key in {"local-development-only-change-me", "replace-with-a-long-random-secret"} or len(self.jwt_secret_key) < 32:
                raise ValueError("Production requires a JWT_SECRET_KEY of at least 32 characters")
        return self

    @property
    def biometric_key_bytes(self) -> bytes:
        if self.biometric_encryption_key:
            raw = self.biometric_encryption_key.strip()
            try:
                decoded = bytes.fromhex(raw)
                if len(decoded) == 32:
                    return decoded
            except ValueError:
                pass
            return hashlib.sha256(raw.encode("utf-8")).digest()
        return hashlib.sha256(f"vargdarpan-biometric:{self.jwt_secret_key}".encode("utf-8")).digest()

    @property
    def resolved_face_weights_dir(self) -> Path:
        if self.face_weights_dir:
            return Path(self.face_weights_dir)
        return Path(__file__).resolve().parents[3] / "ml_training" / "weights"

    @property
    def cors_origin_list(self) -> list[str]:
        configured = {origin.strip().rstrip("/") for origin in self.cors_origins.split(",") if origin.strip()}
        configured.update({"http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"})
        return sorted(configured)


settings = Settings()
