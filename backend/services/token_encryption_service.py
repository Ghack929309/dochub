"""AES-256-GCM encryption service for OAuth tokens at rest."""

import base64
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from backend.config import get_settings


class TokenEncryptionService:
    """Encrypt / decrypt OAuth tokens using AES-256-GCM.

    The encryption key is a base64-encoded 32-byte value read from
    the OAUTH_ENCRYPTION_KEY environment variable.
    """

    def __init__(self) -> None:
        settings = get_settings()
        key_b64 = settings.oauth_encryption_key
        if not key_b64:
            raise ValueError("OAUTH_ENCRYPTION_KEY env var is required")
        self._key = base64.b64decode(key_b64)
        if len(self._key) != 32:
            raise ValueError("OAUTH_ENCRYPTION_KEY must decode to exactly 32 bytes")
        self._gcm = AESGCM(self._key)

    def encrypt(self, plaintext: str) -> str:
        """Encrypt a plaintext string, returning a base64 token (nonce‖ciphertext)."""
        nonce = os.urandom(12)
        ct = self._gcm.encrypt(nonce, plaintext.encode("utf-8"), None)
        return base64.b64encode(nonce + ct).decode("ascii")

    def decrypt(self, ciphertext_b64: str) -> str:
        """Decrypt a base64 token back to the original plaintext."""
        raw = base64.b64decode(ciphertext_b64)
        nonce, ct = raw[:12], raw[12:]
        return self._gcm.decrypt(nonce, ct, None).decode("utf-8")
