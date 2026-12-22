import pytest
from pydantic import ValidationError

from app.core.config import Settings


def production_settings(key):
    return Settings(
        _env_file=None,
        app_env="production",
        database_url="postgresql+psycopg://test:test@localhost/test",
        jwt_secret_key="test-jwt-secret-for-configuration-validation",
        biometric_encryption_key=key,
    )


@pytest.mark.parametrize("key", [None, "", "short", "z" * 64, "a" * 63])
def test_production_requires_valid_biometric_key(key):
    with pytest.raises(ValidationError, match="BIOMETRIC_ENCRYPTION_KEY"):
        production_settings(key)


def test_production_accepts_valid_dedicated_key():
    settings = production_settings("ab" * 32)
    assert settings.biometric_key_bytes == bytes.fromhex("ab" * 32)


def test_production_rejects_legacy_derived_key():
    import hashlib
    legacy = hashlib.sha256(
        b"vargdarpan-biometric:test-jwt-secret-for-configuration-validation"
    ).hexdigest()
    with pytest.raises(ValidationError, match="independent"):
        production_settings(legacy)
