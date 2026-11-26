"""Predicate-logic validation [paper §3.3]  (owner: Carl).

Each rule is a universally quantified statement. A ∀ rule is false as soon as one
counterexample exists; we still collect every counterexample as the witness so the app can
show all of them. Pairs are listed once each, in input order (i < j).
"""
from __future__ import annotations

from dataclasses import dataclass, field

from models import Course, Section, all_sections
from overlap import overlap

NO_STUDENT_CLASH = "∀a ∀b (a ∈ E ∧ b ∈ E ∧ a ≠ b → ¬Overlap(a, b))"
ONE_SECTION_PER_COURSE = "∀x ∈ C′ ∃!s (s ∈ E ∧ course(s) = x)"
INSTRUCTOR_INTEGRITY = "∀a ∀b (a ≠ b ∧ instructor(a) = instructor(b) → ¬Overlap(a, b))"
ROOM_INTEGRITY = "∀a ∀b (a ≠ b ∧ room(a) = room(b) → ¬Overlap(a, b))"


@dataclass
class RuleResult:
    rule: str                                   # rule name
    formula: str                                # the formula it checks
    passed: bool
    witness: list = field(default_factory=list)  # counterexamples; [] when passed


def no_student_clash(E: list[Section]) -> RuleResult:
    """∀a ∀b (a ∈ E ∧ b ∈ E ∧ a ≠ b → ¬Overlap(a, b))"""
    witness = []
    for i in range(len(E)):
        for j in range(i + 1, len(E)):
            a, b = E[i], E[j]
            if a != b and overlap(a, b):          # the implication is false here
                witness.append((a, b))
    return RuleResult("No student clash", NO_STUDENT_CLASH, not witness, witness)


def one_section_per_course(E: list[Section], chosen: list[str]) -> RuleResult:
    """∀x ∈ C′ ∃!s (s ∈ E ∧ course(s) = x)"""
    witness = []
    for x in chosen:
        count = sum(1 for s in E if s.course == x)
        if count != 1:                            # ∃! fails with 0 sections or with 2 or more
            witness.append(x)
    return RuleResult("One section per course", ONE_SECTION_PER_COURSE, not witness, witness)


def _integrity(sections: list[Section], same) -> list[tuple[Section, Section]]:
    witness = []
    for i in range(len(sections)):
        for j in range(i + 1, len(sections)):
            a, b = sections[i], sections[j]
            if a != b and same(a, b) and overlap(a, b):
                witness.append((a, b))
    return witness


def instructor_integrity(sections: list[Section]) -> RuleResult:
    """∀a ∀b (a ≠ b ∧ instructor(a) = instructor(b) → ¬Overlap(a, b))"""
    witness = _integrity(sections, lambda a, b: a.instructor == b.instructor)
    return RuleResult("Instructor integrity", INSTRUCTOR_INTEGRITY, not witness, witness)


def room_integrity(sections: list[Section]) -> RuleResult:
    """∀a ∀b (a ≠ b ∧ room(a) = room(b) → ¬Overlap(a, b))"""
    witness = _integrity(sections, lambda a, b: a.room == b.room)
    return RuleResult("Room integrity", ROOM_INTEGRITY, not witness, witness)


def validate(E, chosen: list[str], catalog: dict[str, Course]) -> list[RuleResult]:
    """The four rules in order; the two integrity rules run on every section S of the catalog."""
    E = list(E)
    S = all_sections(catalog)
    return [
        no_student_clash(E),
        one_section_per_course(E, chosen),
        instructor_integrity(S),
        room_integrity(S),
    ]
