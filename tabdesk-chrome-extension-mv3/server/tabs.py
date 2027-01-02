"""Prepares browser tabs for the model."""

import re
from urllib.parse import parse_qsl, urlencode, urlsplit

from pydantic import BaseModel, Field

STALE_HOURS = 24
_TRACKING = re.compile(r"^(utm_|fbclid|gclid|ref|source|mc_)", re.I)


class Tab(BaseModel):
    id: str
    title: str
    url: str
    lastActiveHoursAgo: float = Field(ge=0)
    estMemoryMb: float = 0
    suspended: bool = False


def norm_url(raw: str) -> str:
    """Same rule as normUrl in popup.js: ignore fragments, tracking parameters and trailing slashes."""
    u = urlsplit(raw)
    query = urlencode([(k, v) for k, v in parse_qsl(u.query, keep_blank_values=True) if not _TRACKING.match(k)])
    return f"{u.scheme}://{u.netloc}{u.path.rstrip('/') or '/'}?{query}".lower()


def prepare_tabs(tabs: list[Tab]) -> list[dict]:
    """Build the model input.

    Duplicates are found here, on the full URL, because query strings and
    fragments are removed before anything is sent to Google.
    """
    keeper: dict[str, str] = {}
    for t in sorted(tabs, key=lambda t: t.lastActiveHoursAgo):
        keeper.setdefault(norm_url(t.url), t.id)
    out = []
    for t in tabs:
        u = urlsplit(t.url)
        kept = keeper[norm_url(t.url)]
        out.append({
            "id": t.id,
            "title": t.title,
            "url": f"{u.scheme}://{u.hostname or ''}{u.path}",
            "idleHours": t.lastActiveHoursAgo,
            "memoryMb": t.estMemoryMb,
            "suspended": t.suspended,
            "duplicateOf": None if kept == t.id else kept,
        })
    return out
