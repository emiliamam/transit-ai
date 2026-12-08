from collections.abc import Callable

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def make_settings() -> Callable[..., Settings]:
    """Settings без чтения .env, только из переданных значений."""

    def _make(**overrides) -> Settings:
        return Settings(_env_file=None, **overrides)

    return _make


@pytest.fixture
def make_app(make_settings) -> Callable[..., FastAPI]:
    def _make(**overrides) -> FastAPI:
        return create_app(make_settings(**overrides))

    return _make


@pytest.fixture
def client(make_app) -> TestClient:
    return TestClient(make_app(), raise_server_exceptions=False)
