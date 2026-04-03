from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from backend.app import create_app
from backend.auth import get_current_user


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


@pytest.fixture
def authed_client():
    app = create_app()

    async def override_get_current_user():
        return _mock_user()

    app.dependency_overrides[get_current_user] = override_get_current_user
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def test_presign_requires_auth(client):
    response = client.post("/upload/presign", json={
        "filename": "test.pdf",
        "content_type": "application/pdf",
        "file_size": 1024,
        "sha256_hash": "a" * 64,
    })
    assert response.status_code == 401


@patch("backend.routers.upload.generate_presigned_put_url", return_value="https://example.com/presigned")
def test_presign_rejects_invalid_content_type(mock_presign, authed_client):
    response = authed_client.post("/upload/presign", json={
        "filename": "test.zip",
        "content_type": "application/zip",
        "file_size": 1024,
        "sha256_hash": "a" * 64,
    })
    assert response.status_code == 400
    assert "Unsupported file type" in response.json()["detail"]


def test_presign_rejects_oversized_file(authed_client):
    response = authed_client.post("/upload/presign", json={
        "filename": "big.pdf",
        "content_type": "application/pdf",
        "file_size": 200_000_000,
        "sha256_hash": "a" * 64,
    })
    assert response.status_code == 422


def test_presign_rejects_invalid_hash(authed_client):
    response = authed_client.post("/upload/presign", json={
        "filename": "test.pdf",
        "content_type": "application/pdf",
        "file_size": 1024,
        "sha256_hash": "not-a-hash",
    })
    assert response.status_code == 422


def test_check_duplicate_requires_auth(client):
    response = client.post("/upload/check-duplicate", json={
        "sha256_hashes": ["a" * 64],
    })
    assert response.status_code == 401


def test_confirm_requires_auth(client):
    response = client.post("/upload/confirm", json={
        "object_key": "user/uuid/file.pdf",
        "filename": "file.pdf",
        "content_type": "application/pdf",
        "file_size": 1024,
        "sha256_hash": "a" * 64,
    })
    assert response.status_code == 401
