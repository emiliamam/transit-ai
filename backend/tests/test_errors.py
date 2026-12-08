from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

from app.errors import ApiError


def _assert_error(resp, status: int, code: str) -> dict:
    assert resp.status_code == status
    body = resp.json()
    assert set(body) == {"error"}
    assert set(body["error"]) == {"code", "message", "details"}
    assert body["error"]["code"] == code
    assert body["error"]["message"]
    return body["error"]


class _Body(BaseModel):
    username: str = Field(min_length=3)


def _app_with_test_routes(make_app):
    app = make_app()

    @app.post("/test/validate")
    def validate(body: _Body) -> dict:
        return {"ok": True}

    @app.get("/test/api-error")
    def api_error() -> dict:
        raise ApiError(409, "conflict", "Логин уже занят", {"field": "username"})

    @app.get("/test/crash")
    def crash() -> dict:
        raise RuntimeError("boom")

    return TestClient(app, raise_server_exceptions=False)


def test_unknown_route_is_404(client):
    err = _assert_error(client.get("/api/v1/does-not-exist"), 404, "not_found")
    assert err["message"] == "Ресурс не найден"


def test_wrong_method(client):
    _assert_error(client.post("/api/v1/health"), 405, "bad_request")


def test_validation_error_lists_fields(make_app):
    client = _app_with_test_routes(make_app)
    resp = client.post("/test/validate", json={"username": "a"})
    err = _assert_error(resp, 422, "validation_error")
    assert err["details"]["fields"][0]["loc"] == "body.username"


def test_invalid_json_is_422(make_app):
    client = _app_with_test_routes(make_app)
    resp = client.post(
        "/test/validate", content=b"{not json", headers={"Content-Type": "application/json"}
    )
    _assert_error(resp, 422, "validation_error")


def test_api_error(make_app):
    client = _app_with_test_routes(make_app)
    err = _assert_error(client.get("/test/api-error"), 409, "conflict")
    assert err["details"] == {"field": "username"}


def test_unhandled_error_is_500(make_app):
    client = _app_with_test_routes(make_app)
    err = _assert_error(client.get("/test/crash"), 500, "internal_error")
    assert "boom" not in err["message"]


def test_pagination_limits(make_app):
    from fastapi import Depends

    from app.schemas.common import Page, Pagination

    app = make_app()

    @app.get("/test/page", response_model=Page[int])
    def page(p: Pagination = Depends()) -> Page[int]:
        items = list(range(1000))[p.offset : p.offset + p.limit]
        return Page(items=items, total=1000)

    client = TestClient(app)
    assert len(client.get("/test/page").json()["items"]) == 50
    assert client.get("/test/page?limit=2&offset=5").json() == {"items": [5, 6], "total": 1000}
    _assert_error(client.get("/test/page?limit=500"), 422, "validation_error")
