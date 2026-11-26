"""Build trusted time context from the server clock and a validated browser timezone."""

import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
ZONE_NAME = re.compile(r"[A-Za-z0-9_+\-]+(?:/[A-Za-z0-9_+\-]+)*\Z")


def resolve_timezone(name: str | None) -> ZoneInfo | None:
    if not name or len(name) > 64 or not ZONE_NAME.fullmatch(name):
        return None
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return None


def clock_context(name: str | None, now: datetime | None = None) -> str:
    zone = resolve_timezone(name)
    instant = datetime.now(timezone.utc) if now is None else now
    local = instant.astimezone(zone or timezone.utc)
    today = local.date()
    locality = f"Browser timezone: {zone.key}" if zone is not None else "UTC (user timezone unknown)"
    return (
        f"Runtime clock ({locality}): {WEEKDAYS[today.weekday()]} "
        f"{local.isoformat(timespec='minutes')}. "
        f"Yesterday: {today - timedelta(days=1)}. Tomorrow: {today + timedelta(days=1)}."
    )
