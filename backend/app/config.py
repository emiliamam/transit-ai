from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_JWT_SECRET = "change-me"


class Settings(BaseSettings):
    """Все настройки backend. Значения берутся из переменных окружения (.env)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "production"] = "development"
    log_level: str = "INFO"

    mock_llm: bool = False
    mock_ml: bool = False

    llm_primary_base_url: str = ""
    llm_primary_api_key: str = ""
    llm_primary_model: str = ""
    llm_fallback_base_url: str = ""
    llm_fallback_api_key: str = ""
    llm_fallback_model: str = ""
    llm_timeout_s: float = 30

    embedding_model: str = "intfloat/multilingual-e5-small"

    jwt_secret: str = DEV_JWT_SECRET
    jwt_ttl_hours: int = 24
    admin_username: str = "admin"
    admin_password: str = ""

    cors_origins: str = "http://localhost:3000,http://localhost:5173"

    data_dir: Path = Path("/data")
    models_dir: Path = Path("/models")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def mock_enabled(self) -> bool:
        return self.mock_llm or self.mock_ml

    @model_validator(mode="after")
    def _check_production(self) -> "Settings":
        if self.app_env == "production":
            if self.mock_enabled:
                raise ValueError("Mock-режим (MOCK_LLM/MOCK_ML) запрещён при APP_ENV=production")
            if self.jwt_secret == DEV_JWT_SECRET:
                raise ValueError("При APP_ENV=production нужно задать собственный JWT_SECRET")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
