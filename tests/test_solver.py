"""SPEC §5 — solver.py: manual check, backtracking, minimal blocking set. Demo scenarios 1–3."""
import pytest

from conftest import SCENARIO_1, SCENARIO_3, ids, pair_ids
from graph import build_conflict_graph, is_independent_set
from solver import MAX_NODES, SearchLimit, auto_schedule, check_manual, find_blocking_set, order_courses


def test_max_nodes():
    assert MAX_NODES == 100_000


def test_order_courses_welsh_powell(courses):
    assert [c.code for c in order_courses(courses(*SCENARIO_1))] == ["CS101", "CS102", "MATH101", "ENG101"]
    assert [c.code for c in order_courses(courses("ENG101", "MATH101", "CS102", "CS101"))] == \
        ["CS101", "CS102", "MATH101", "ENG101"]          # input order doesn't matter
    assert [c.code for c in order_courses(courses(*SCENARIO_3))] == ["CS101", "PHYS101", "ENG101"]


def test_scenario_1_auto_schedule(courses):
    r = auto_schedule(courses(*SCENARIO_1))
    assert ids(r.schedule) == ["CS101-A", "CS102-B", "MATH101-A", "ENG101-A"]
    assert (r.nodes, r.backtracks) == (5, 0)
    assert r.order == ["CS101", "CS102", "MATH101", "ENG101"]


def test_scenario_2_manual_check_then_preferred(courses, sec):
    picks = [sec("CS101-A"), sec("CS102-A"), sec("MATH101-B"), sec("ENG101-B")]
    assert pair_ids(check_manual(picks)) == [("CS101-A", "CS102-A")]
    preferred = {"CS101": "CS101-A", "CS102": "CS102-A", "MATH101": "MATH101-B", "ENG101": "ENG101-B"}
    r = auto_schedule(courses(*SCENARIO_1), preferred)
    assert ids(r.schedule) == ["CS101-A", "CS102-B", "MATH101-B", "ENG101-B"]   # only CS102 changes


def test_scenario_3_impossible(courses):
    r = auto_schedule(courses(*SCENARIO_3))
    assert r.schedule is None
    assert (r.nodes, r.backtracks) == (6, 3)
    assert sorted(find_blocking_set(courses(*SCENARIO_3))) == ["CS101", "PHYS101"]


def test_blocking_set_is_minimal(courses):
    block = find_blocking_set(courses(*SCENARIO_3))
    assert auto_schedule(courses(*block)).schedule is None
    for c in block:
        rest = [x for x in block if x != c]
        assert auto_schedule(courses(*rest)).schedule is not None


def test_every_schedule_is_an_independent_set_of_size_k(cat, courses):
    import itertools
    codes = [c for c in cat if c != "PHYS101"]
    for k in range(1, len(codes) + 1):
        for combo in itertools.combinations(codes, k):
            cs = courses(*combo)
            r = auto_schedule(cs)
            assert r.schedule is not None
            assert len(r.schedule) == k
            assert sorted(s.course for s in r.schedule) == sorted(combo)
            assert is_independent_set(build_conflict_graph(cs), r.schedule)


def test_search_limit_raises(courses):
    with pytest.raises(SearchLimit):
        auto_schedule(courses(*SCENARIO_3), max_nodes=3)
