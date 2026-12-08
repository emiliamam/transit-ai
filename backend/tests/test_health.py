from fastapi.testclient import TestClient


def test_health_ok(client):
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["mock"] == {"llm": False, "ml": False}
    assert set(body) == {"status", "version", "mock", "models", "llm", "kb"}
    assert "X-Mock" not in resp.headers


def test_health_reports_llm_configured(make_app):
    app = make_app(llm_primary_base_url="https://llm.example/v1", llm_primary_model="m")
    body = TestClient(app).get("/api/v1/health").json()
    assert body["llm"] == {"primary": True, "fallback": False}


def test_mock_mode_sets_header_and_flags(make_app):
    client = TestClient(make_app(mock_llm=True, mock_ml=True))
    resp = client.get("/api/v1/health")
    assert resp.headers["X-Mock"] == "true"
    assert resp.json()["mock"] == {"llm": True, "ml": True}
    # заголовок есть и на ошибках
    assert client.get("/api/v1/nope").headers["X-Mock"] == "true"


def test_docs_available(client):
    assert client.get("/docs").status_code == 200
    schema = client.get("/openapi.json").json()
    assert "/api/v1/health" in schema["paths"]
