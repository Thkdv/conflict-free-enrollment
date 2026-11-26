"""Shared fixtures. These tests are the contract in SPEC.md — don't edit them to make them pass."""
from pathlib import Path

import pytest

DATA = Path(__file__).resolve().parent.parent / "data"


@pytest.fixture(scope="session")
def cat():
    from models import load_catalog
    return load_catalog(DATA / "offerings.json")


@pytest.fixture(scope="session")
def broken():
    from models import load_catalog
    return load_catalog(DATA / "broken_offerings.json")


@pytest.fixture
def sec(cat):
    """sec("CS101-A") -> that Section from the sample catalog."""
    def get(section_id):
        code = section_id.rsplit("-", 1)[0]
        return next(s for s in cat[code].sections if s.id == section_id)
    return get


@pytest.fixture
def courses(cat):
    """courses("CS101", "CS102") -> [Course, Course] in that order."""
    return lambda *codes: [cat[c] for c in codes]


def ids(sections):
    return [s.id for s in sections]


def pair_ids(pairs):
    return [(a.id, b.id) for a, b in pairs]


SCENARIO_1 = ("CS101", "CS102", "MATH101", "ENG101")
SCENARIO_3 = ("CS101", "PHYS101", "ENG101")
