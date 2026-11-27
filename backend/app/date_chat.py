"""Deterministic replies to explicit calendar questions in English and Dutch."""

import re
from datetime import date, datetime, timedelta, timezone

from app.clock import WEEKDAYS, resolve_timezone

ENGLISH_MONTHS = "january february march april may june july august september october november december".split()
DUTCH_MONTHS = "januari februari maart april mei juni juli augustus september oktober november december".split()
MONTHS = {name: number for names in (ENGLISH_MONTHS, DUTCH_MONTHS) for number, name in enumerate(names, 1)}
DUTCH_WEEKDAYS = ("maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag")
DATE = r"(\d{4}-\d{2}-\d{2}|\d{1,2} [a-z]+ \d{4})"
WEEKDAY = re.compile(rf"(which weekday is|what day of the week is|welke dag is|welke weekdag is) {DATE}")
BETWEEN = re.compile(rf"(how many days are between|hoeveel dagen zitten er tussen) {DATE} (?:and|en) {DATE}")
RELATIVE = {
    "what date is it in ([0-9]{1,5}) days": (False, 1),
    "what date was it ([0-9]{1,5}) days ago": (False, -1),
    "welke datum is het over ([0-9]{1,5}) dagen": (True, 1),
    "welke datum was het ([0-9]{1,5}) dagen geleden": (True, -1),
}
NEIGHBORS = {
    "what date is it tomorrow": (False, 1), "what date was it yesterday": (False, -1),
    "welke datum is het morgen": (True, 1), "welke datum was het gisteren": (True, -1),
}


def parse_date(value: str) -> date:
    if "-" in value:
        return date.fromisoformat(value)
    day, month, year = value.split()
    return date(int(year), MONTHS[month], int(day))


def date_reply(message: str, zone_name: str | None, now: datetime | None = None) -> str | None:
    question = " ".join(message.lower().removesuffix("?").split())
    dutch = question.startswith(("welke ", "hoeveel "))
    try:
        if match := WEEKDAY.fullmatch(question):
            weekdays = DUTCH_WEEKDAYS if dutch else WEEKDAYS
            return weekdays[parse_date(match[2]).weekday()]
        if match := BETWEEN.fullmatch(question):
            days = abs((parse_date(match[3]) - parse_date(match[2])).days)
            unit = ("dag" if days == 1 else "dagen") if dutch else ("day" if days == 1 else "days")
            return f"{days} {unit}"
        if question in NEIGHBORS:
            dutch, offset = NEIGHBORS[question]
        else:
            for pattern, (dutch, direction) in RELATIVE.items():
                if match := re.fullmatch(pattern, question):
                    offset = direction * int(match[1])
                    break
            else:
                return None
        zone = resolve_timezone(zone_name)
        instant = datetime.now(timezone.utc) if now is None else now
        target = instant.astimezone(zone or timezone.utc).date() + timedelta(days=offset)
        return target.isoformat() if zone else f"{target.isoformat()} (UTC)"
    except (ValueError, KeyError, OverflowError):
        return "Deze datum is ongeldig of valt buiten het bereik." if dutch else "That date is invalid or out of range."
