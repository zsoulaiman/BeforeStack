"""Static reference-data catalogs (no business logic).

Extracted from ``main.py`` during the architecture overhaul
(plan ``architecture-overhaul-21e4fe``) so the monolith holds behaviour, not
large data tables.
"""

from .cloud_services import (  # noqa: F401
    ALL_SERVICES,
    AWS_SERVICES,
    AZURE_SERVICES,
    EXTERNAL_SERVICES,
    GCP_SERVICES,
)

__all__ = [
    "GCP_SERVICES",
    "AWS_SERVICES",
    "AZURE_SERVICES",
    "EXTERNAL_SERVICES",
    "ALL_SERVICES",
]
