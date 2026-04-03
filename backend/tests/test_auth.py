from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from backend.app import create_app


@pytest.fixture
def client():
    app = create_app()
    with TestClient(app) as c:
        yield c


def _mock_user(user_id="test-uuid", email="test@example.com"):
    user = MagicMock()
    user.id = user_id
    user.email = email
    user.email_confirmed_at = None
    user.user_metadata = {}
    return user


def test_auth_me_returns_401_without_token(client):
    response = client.get("/auth/me")
    assert response.status_code == 401
    assert "Missing or invalid" in response.json()["detail"]


def test_auth_me_returns_401_with_malformed_header(client):
    response = client.get("/auth/me", headers={"Authorization": "Basic abc123"})
    assert response.status_code == 401
    assert "Missing or invalid" in response.json()["detail"]


@patch("backend.auth.get_supabase_client")
def test_auth_me_returns_401_with_invalid_token(mock_get_client, client):
    mock_client = MagicMock()
    mock_response = MagicMock()
    mock_response.user = None
    mock_client.auth.get_user.return_value = mock_response
    mock_get_client.return_value = mock_client

    response = client.get(
        "/auth/me", headers={"Authorization": "Bearer invalid-token"}
    )
    assert response.status_code == 401
    assert "Invalid or expired" in response.json()["detail"]


@patch("backend.auth.get_supabase_client")
def test_auth_me_returns_user_with_valid_token(mock_get_client, client):
    mock_client = MagicMock()
    mock_user = _mock_user()
    mock_response = MagicMock()
    mock_response.user = mock_user
    mock_client.auth.get_user.return_value = mock_response
    mock_get_client.return_value = mock_client

    response = client.get(
        "/auth/me", headers={"Authorization": "Bearer valid-token"}
    )
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == "test-uuid"
    assert data["email"] == "test@example.com"
    assert data["email_confirmed_at"] is None
