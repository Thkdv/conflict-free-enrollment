"""SPEC §6 — validator.py: the four predicate-logic rules. Demo scenario 4."""
from conftest import SCENARIO_1, pair_ids
from models import all_sections
from validator import RuleResult, instructor_integrity, no_student_clash, one_section_per_course, room_integrity, validate

NAMES = ["No student clash", "One section per course", "Instructor integrity", "Room integrity"]
FORMULAS = [
    "∀a ∀b (a ∈ E ∧ b ∈ E ∧ a ≠ b → ¬Overlap(a, b))",
    "∀x ∈ C′ ∃!s (s ∈ E ∧ course(s) = x)",
    "∀a ∀b (a ≠ b ∧ instructor(a) = instructor(b) → ¬Overlap(a, b))",
    "∀a ∀b (a ≠ b ∧ room(a) = room(b) → ¬Overlap(a, b))",
]


def _schedule_1(sec):
    return [sec("CS101-A"), sec("CS102-B"), sec("MATH101-A"), sec("ENG101-A")]


def test_scenario_4_all_pass(cat, sec):
    results = validate(_schedule_1(sec), list(SCENARIO_1), cat)
    assert [r.rule for r in results] == NAMES
    assert [r.formula for r in results] == FORMULAS
    for r in results:
        assert isinstance(r, RuleResult)
        assert r.passed and r.witness == []


def test_no_student_clash_fails_with_pairs(sec):
    r = no_student_clash([sec("CS101-A"), sec("CS102-A"), sec("MATH101-B")])
    assert not r.passed
    assert pair_ids(r.witness) == [("CS101-A", "CS102-A")]


def test_one_section_per_course(sec):
    two = one_section_per_course([sec("CS101-A"), sec("CS101-B")], ["CS101"])
    assert not two.passed and two.witness == ["CS101"]
    none = one_section_per_course([sec("CS101-A")], ["CS101", "CS102"])
    assert not none.passed and none.witness == ["CS102"]
    ok = one_section_per_course([sec("CS101-A"), sec("CS102-B")], ["CS101", "CS102"])
    assert ok.passed


def test_scenario_4_broken_catalog(broken):
    S = all_sections(broken)
    i, r = instructor_integrity(S), room_integrity(S)
    assert not i.passed and pair_ids(i.witness) == [("CS102-A", "CS102-B")]
    assert not r.passed and pair_ids(r.witness) == [("CS102-A", "CS102-B")]


def test_integrity_passes_on_good_catalog(cat):
    S = all_sections(cat)
    assert instructor_integrity(S).passed
    assert room_integrity(S).passed


def test_integrity_uses_overlap_not_period_equality(cat):
    # Same instructor, different periods that still overlap (08:00–09:30 vs 08:30–10:00) must FAIL.
    from dataclasses import replace
    a = cat["CS101"].sections[0]                       # Prof. Reyes, Mon/Wed 08:00–09:30
    b = replace(cat["CS102"].sections[0], instructor="Prof. Reyes")   # Mon/Wed 08:30–10:00
    assert not instructor_integrity([a, b]).passed
