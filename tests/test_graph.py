"""SPEC §4 — graph.py: the conflict graph."""
import itertools

from conftest import SCENARIO_1, ids
from graph import build_conflict_graph, course_degree, degree, edge_count, is_independent_set, to_networkx


def test_scenario_1_graph_counts(courses):
    G = build_conflict_graph(courses(*SCENARIO_1))
    assert len(G) == 8
    assert edge_count(G) == 6
    assert edge_count(G, "same_course") == 4
    assert edge_count(G, "time") == 2


def test_vertex_insertion_order(courses):
    G = build_conflict_graph(courses(*SCENARIO_1))
    assert ids(G) == ["CS101-A", "CS101-B", "CS102-A", "CS102-B",
                      "MATH101-A", "MATH101-B", "ENG101-A", "ENG101-B"]


def test_edge_kinds_and_symmetry(courses, sec):
    G = build_conflict_graph(courses(*SCENARIO_1))
    assert G[sec("CS101-A")][sec("CS102-A")] == "time"
    assert G[sec("CS101-B")][sec("MATH101-B")] == "time"
    assert G[sec("CS101-A")][sec("CS101-B")] == "same_course"
    assert sec("ENG101-B") not in G[sec("CS101-B")]        # back to back: no edge
    for a in G:
        for b, kind in G[a].items():
            assert G[b][a] == kind
            assert a != b


def test_each_course_is_a_clique(courses):
    cs = courses(*SCENARIO_1)
    G = build_conflict_graph(cs)
    for c in cs:
        for a, b in itertools.combinations(c.sections, 2):
            assert G[a][b] == "same_course"


def test_degrees(courses, sec):
    cs = courses(*SCENARIO_1)
    G = build_conflict_graph(cs)
    assert {c.code: course_degree(G, c) for c in cs} == {"CS101": 2, "CS102": 1, "MATH101": 1, "ENG101": 0}
    assert degree(G, sec("CS101-A")) == 2      # CS101-B (same course) + CS102-A (time)
    assert degree(G, sec("ENG101-A")) == 1     # ENG101-B only


def test_independent_set(courses, sec):
    G = build_conflict_graph(courses(*SCENARIO_1))
    good = [sec("CS101-A"), sec("CS102-B"), sec("MATH101-A"), sec("ENG101-A")]
    assert is_independent_set(G, good)
    assert not is_independent_set(G, [sec("CS101-A"), sec("CS102-A")])      # time edge
    assert not is_independent_set(G, [sec("CS101-A"), sec("CS101-B")])      # same course
    assert is_independent_set(G, [])


def test_to_networkx(courses):
    nxG = to_networkx(build_conflict_graph(courses(*SCENARIO_1)))
    assert nxG.number_of_nodes() == 8 and nxG.number_of_edges() == 6
    kinds = sorted(d["kind"] for _, _, d in nxG.edges(data=True))
    assert kinds == ["same_course"] * 4 + ["time"] * 2
