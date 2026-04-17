"""Connectors package — import all connector modules to trigger registration."""

from backend.services.connectors import gmail  # noqa: F401
from backend.services.connectors import google_drive  # noqa: F401
from backend.services.connectors import outlook  # noqa: F401
from backend.services.connectors import onedrive  # noqa: F401
from backend.services.connectors import dropbox_connector  # noqa: F401
from backend.services.connectors import whatsapp  # noqa: F401
