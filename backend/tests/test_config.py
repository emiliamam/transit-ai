import pytest
from pydantic import ValidationError


def test_production_forbids_mock(make_settings):
    with pytest.raises(ValidationError, match="Mock-режим"):
        make_settings(app_env="production", jwt_secret="s3cret", mock_ml=True)


def test_production_requires_own_jwt_secret(make_settings):
    with pytest.raises(ValidationError, match="JWT_SECRET"):
        make_settings(app_env="production")


def test_production_ok(make_settings):
    s = make_settings(app_env="production", jwt_secret="s3cret")
    assert not s.mock_enabled


def test_development_allows_mock(make_settings):
    assert make_settings(mock_llm=True).mock_enabled


def test_cors_origins_parsed(make_settings):
    s = make_settings(cors_origins="http://a:1, http://b:2 ,")
    assert s.cors_origin_list == ["http://a:1", "http://b:2"]
