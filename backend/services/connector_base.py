"""Abstract base class for provider connectors with a simple registry."""

from abc import ABC, abstractmethod
from typing import Any


class AbstractConnector(ABC):
    """Base interface that every provider connector must implement."""

    @abstractmethod
    async def authenticate(self, connected_source: dict) -> dict:
        """Validate / refresh credentials.

        Returns a dict of updated token fields (e.g. access_token,
        token_expires_at) when a refresh occurred, or an empty dict
        if the existing tokens are still valid.
        """

    @abstractmethod
    async def fetch_documents(
        self,
        connected_source: dict,
        storage_service: Any,
        supabase: Any,
    ) -> list[dict]:
        """Discover new documents since the last cursor, download them to
        Tigris, and create Document rows in Supabase.

        Returns a list of the newly created document dicts.
        """

    @abstractmethod
    async def revoke(self, connected_source: dict) -> bool:
        """Revoke OAuth tokens at the provider.

        Returns True on success (or if revocation is not supported).
        """

    @abstractmethod
    def get_provider_name(self) -> str:
        """Return the SourceProvider enum string value (e.g. 'GMAIL')."""


# ── Connector registry ────────────────────────────────────────────────────────

_REGISTRY: dict[str, type[AbstractConnector]] = {}


def register_connector(provider: str):
    """Class decorator — register a connector for *provider*."""

    def decorator(cls: type[AbstractConnector]):
        _REGISTRY[provider] = cls
        return cls

    return decorator


def get_connector(provider: str) -> AbstractConnector:
    """Instantiate the connector registered for *provider*."""
    cls = _REGISTRY.get(provider)
    if not cls:
        raise ValueError(f"No connector registered for provider: {provider}")
    return cls()
