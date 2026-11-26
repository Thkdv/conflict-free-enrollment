"""SPEC §3 — overlap.py: the conflict relation K."""
from conftest import pair_ids
from models import Meeting, all_sections
from overlap import conflict_pairs, meetings_overlap, overlap, overlap_windows


def test_meetings_overlap_strict():
    assert meetings_overlap(Meeting("Mon", 480, 570), Meeting("Mon", 510, 600))
    assert not meetings_overlap(Meeting("Mon", 480, 570), Meeting("Mon", 570, 600))   # back to back
    assert not meetings_overlap(Meeting("Mon", 480, 570), Meeting("Tue", 480, 570))   # other day
    assert meetings_overlap(Meeting("Fri", 480, 660), Meeting("Fri", 540, 600))       # contained


def test_known_pairs(sec):
    assert overlap(sec("CS101-A"), sec("CS102-A"))          # Mon/Wed 08:30–09:30
    assert not overlap(sec("CS101-B"), sec("ENG101-B"))     # back to back at 11:30
    assert not overlap(sec("CS101-A"), sec("MATH101-B"))    # no shared day


def test_K_is_irreflexive_and_symmetric(cat):
    S = all_sections(cat)
    for a in S:
        assert not overlap(a, a)
        for b in S:
            assert overlap(a, b) == overlap(b, a)


def test_overlap_windows(sec):
    assert overlap_windows(sec("CS101-A"), sec("CS102-A")) == [("Mon", 510, 570), ("Wed", 510, 570)]
    assert overlap_windows(sec("CS101-B"), sec("ENG101-B")) == []


def test_conflict_pairs(sec):
    picks = [sec("CS101-A"), sec("CS102-A"), sec("MATH101-B"), sec("ENG101-B")]
    assert pair_ids(conflict_pairs(picks)) == [("CS101-A", "CS102-A")]
    assert conflict_pairs([]) == []


def test_cs101_vs_phys101_is_complete_bipartite(sec):
    for a in ("CS101-A", "CS101-B"):
        for b in ("PHYS101-A", "PHYS101-B"):
            assert overlap(sec(a), sec(b))
