"""SPEC §2 — models.py: the sets and functions."""
import json

import pytest

from models import DAYS, CatalogError, Course, Meeting, Section, all_sections, format_time, load_catalog, parse_time


def test_parse_and_format_time():
    assert parse_time("08:30") == 510
    assert parse_time("00:00") == 0
    assert format_time(510) == "08:30"
    assert format_time(parse_time("13:05")) == "13:05"


def test_parse_time_rejects_bad_format():
    for bad in ["8.30", "25:00", "08:60", "abc", ""]:
        with pytest.raises(CatalogError):
            parse_time(bad)


def test_days():
    assert DAYS == ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat")


def test_load_catalog_shape(cat):
    assert list(cat) == ["CS101", "CS102", "MATH101", "ENG101", "PHYS101"]
    cs101 = cat["CS101"]
    assert isinstance(cs101, Course)
    assert cs101.title == "Discrete Structures"
    assert [s.id for s in cs101.sections] == ["CS101-A", "CS101-B"]
    a = cs101.sections[0]
    assert isinstance(a, Section)
    assert a.course == "CS101" and a.instructor == "Prof. Reyes" and a.room == "301"
    assert a.meetings == (Meeting("Mon", 480, 570), Meeting("Wed", 480, 570))


def test_sections_are_hashable(cat):
    s = cat["CS101"].sections[0]
    assert {s: 1}[s] == 1
    assert len(set(all_sections(cat))) == 10


def test_all_sections_in_catalog_order(cat):
    assert [s.id for s in all_sections(cat)][:4] == ["CS101-A", "CS101-B", "CS102-A", "CS102-B"]


def _write(tmp_path, courses):
    path = tmp_path / "c.json"
    path.write_text(json.dumps({"courses": courses}))
    return path


def _course(code, sections):
    return {"code": code, "title": code, "sections": sections}


def _section(sid, meetings):
    return {"id": sid, "instructor": "X", "room": "1", "meetings": meetings}


@pytest.mark.parametrize("courses", [
    [_course("A", [_section("A-1", [["Sun", "08:00", "09:00"]])])],              # unknown day
    [_course("A", [_section("A-1", [["Mon", "09:00", "08:00"]])])],              # end before start
    [_course("A", [_section("A-1", [["Mon", "09:00", "09:00"]])])],              # end equals start
    [_course("A", [_section("A-1", [["Mon", "9am", "10am"]])])],                 # bad time format
    [_course("A", [_section("A-1", [["Mon", "08:00", "09:00"]])]),
     _course("B", [_section("A-1", [["Tue", "08:00", "09:00"]])])],              # duplicate section id
    [_course("A", [_section("A-1", [["Mon", "08:00", "09:00"]])]),
     _course("A", [_section("A-2", [["Tue", "08:00", "09:00"]])])],              # duplicate course code
    [_course("A", [])],                                                          # course with no sections
])
def test_load_catalog_rejects_bad_data(tmp_path, courses):
    with pytest.raises(CatalogError):
        load_catalog(_write(tmp_path, courses))
