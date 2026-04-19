"""Tests for the /health endpoint."""


def test_health_returns_ok(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_health_method_not_allowed(client):
    # POST is not registered; FastAPI returns 405
    r = client.post("/health")
    assert r.status_code == 405


def test_unknown_route_returns_404(client):
    r = client.get("/api/does-not-exist")
    assert r.status_code == 404
