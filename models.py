"""Sets and functions of the enrollment problem [paper §3.1].

C = courses, S = sections, I = instructors, R = rooms.
Each section carries the functions course: S → C, instructor: S → I, room: S → R
and its set of weekly meetings.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

DAYS: tuple[str, ...] = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

_TIME = re.compile(r"^([0-9]{2}):([0-9]{2})$")


class CatalogError(ValueError):
    """Raised when the catalog file breaks one of the format rules in SPEC §1."""


@dataclass(frozen=True)
class Meeting:
    """m = (day, start, end) with day ∈ DAYS and start < end (minutes after midnight)."""
    day: str      # one of DAYS
    start: int    # minutes after midnight
    end: int      # minutes after midnight, end > start


@dataclass(frozen=True)
class Section:
    """s ∈ S, with course(s) ∈ C, instructor(s) ∈ I, room(s) ∈ R and its meetings."""
    id: str
    course: str                      # course: S → C   (the course code)
    instructor: str                  # instructor: S → I
    room: str                        # room: S → R
    meetings: tuple[Meeting, ...]    # the section's weekly meetings


@dataclass(frozen=True)
class Course:
    """c ∈ C, with sections(c) = {s ∈ S : course(s) = c} in catalog order."""
    code: str
    title: str
    sections: tuple[Section, ...]    # in catalog order


def parse_time(hhmm: str) -> int:
    """t("HH:MM") = 60·HH + MM, with 0 ≤ HH ≤ 23 and 0 ≤ MM ≤ 59."""
    match = _TIME.match(hhmm) if isinstance(hhmm, str) else None
    if not match:
        raise CatalogError(f"Bad time {hhmm!r}: expected 24-hour HH:MM, e.g. 08:30.")
    hours, minutes = int(match.group(1)), int(match.group(2))
    if hours > 23 or minutes > 59:
        raise CatalogError(f"Bad time {hhmm!r}: hours must be 00–23 and minutes 00–59.")
    return hours * 60 + minutes


def format_time(minutes: int) -> str:
    """t⁻¹(m) = "HH:MM" with HH = ⌊m / 60⌋ and MM = m mod 60."""
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def _parse_meeting(raw, section_id: str) -> Meeting:
    if not isinstance(raw, (list, tuple)) or len(raw) != 3:
        raise CatalogError(f"Section {section_id}: each meeting must be [day, start, end], got {raw!r}.")
    day, start_text, end_text = raw
    if day not in DAYS:
        raise CatalogError(f"Section {section_id}: unknown day {day!r}; use one of {', '.join(DAYS)}.")
    start, end = parse_time(start_text), parse_time(end_text)
    if end <= start:
        raise CatalogError(
            f"Section {section_id}: meeting on {day} ends at {end_text}, which is not after its start {start_text}."
        )
    return Meeting(day, start, end)


def load_catalog(path) -> dict[str, Course]:
    """catalog: C → Course, read from the JSON file in file order (SPEC §1)."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except json.JSONDecodeError as err:
        raise CatalogError(f"{path}: not valid JSON ({err}).") from err
    if not isinstance(data, dict) or not isinstance(data.get("courses"), list):
        raise CatalogError(f"{path}: expected an object with a \"courses\" list.")

    catalog: dict[str, Course] = {}
    seen_sections: set[str] = set()
    for raw_course in data["courses"]:
        code = raw_course.get("code")
        if not code:
            raise CatalogError("A course is missing its code.")
        if code in catalog:
            raise CatalogError(f"Duplicate course code {code!r}.")
        raw_sections = raw_course.get("sections") or []
        if not raw_sections:
            raise CatalogError(f"Course {code} has no sections.")

        sections = []
        for raw_section in raw_sections:
            sid = raw_section.get("id")
            if not sid:
                raise CatalogError(f"Course {code}: a section is missing its id.")
            if sid in seen_sections:
                raise CatalogError(f"Duplicate section id {sid!r}.")
            seen_sections.add(sid)
            raw_meetings = raw_section.get("meetings") or []
            if not raw_meetings:
                raise CatalogError(f"Section {sid} has no meetings.")
            meetings = tuple(_parse_meeting(m, sid) for m in raw_meetings)
            sections.append(Section(
                id=sid,
                course=code,
                instructor=str(raw_section.get("instructor", "")),
                room=str(raw_section.get("room", "")),
                meetings=meetings,
            ))
        catalog[code] = Course(code=code, title=str(raw_course.get("title", code)), sections=tuple(sections))
    return catalog


def all_sections(catalog: dict[str, Course]) -> list[Section]:
    """S = ⋃_{c ∈ C} sections(c), listed in catalog order."""
    return [s for course in catalog.values() for s in course.sections]
