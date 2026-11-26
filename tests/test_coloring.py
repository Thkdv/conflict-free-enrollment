"""SPEC §5 (coloring) — greedy vs Welsh-Powell, chromatic number. Demo scenario 5."""
import pytest

from conftest import SCENARIO_1
from graph import build_conflict_graph
from solver import benchmark, chromatic_number, greedy_color, is_valid_coloring, num_colors, random_graph, welsh_powell


def test_scenario_5_worked_example(courses):
    G = build_conflict_graph(courses(*SCENARIO_1))
    g, w = greedy_color(G), welsh_powell(G)
    assert is_valid_coloring(G, g) and is_valid_coloring(G, w)
    assert num_colors(g) == 3
    assert num_colors(w) == 2
    assert chromatic_number(G) == 2


def test_greedy_follows_given_order():
    G = {0: {1}, 1: {0, 2}, 2: {1}}               # path 0-1-2
    assert greedy_color(G) == {0: 0, 1: 1, 2: 0}
    assert greedy_color(G, order=[1, 0, 2]) == {1: 0, 0: 1, 2: 1}


def test_chromatic_small_graphs():
    triangle = {0: {1, 2}, 1: {0, 2}, 2: {0, 1}}
    assert chromatic_number(triangle) == 3
    assert chromatic_number({0: set(), 1: set()}) == 1
    c5 = {i: {(i - 1) % 5, (i + 1) % 5} for i in range(5)}   # odd cycle
    assert chromatic_number(c5) == 3
    with pytest.raises(ValueError):
        chromatic_number(random_graph(13, 0.3, seed=1))


def test_is_valid_coloring_catches_errors():
    G = {0: {1}, 1: {0}}
    assert not is_valid_coloring(G, {0: 0, 1: 0})      # edge joins equal colors
    assert not is_valid_coloring(G, {0: 0})            # vertex uncolored
    assert is_valid_coloring(G, {0: 0, 1: 1})


def test_random_graph_is_seeded_and_symmetric():
    a, b = random_graph(30, 0.3, seed=7), random_graph(30, 0.3, seed=7)
    assert a == b
    assert set(a) == set(range(30))
    for u in a:
        assert u not in a[u]
        for v in a[u]:
            assert u in a[v]


@pytest.mark.parametrize("n", [10, 30, 60])
def test_colorings_valid_on_random_graphs(n):
    for seed in range(3):
        G = random_graph(n, 0.3, seed=seed)
        assert is_valid_coloring(G, greedy_color(G))
        assert is_valid_coloring(G, welsh_powell(G))
        if n <= 12:
            chi = chromatic_number(G)
            assert num_colors(greedy_color(G)) >= chi
            assert num_colors(welsh_powell(G)) >= chi


def test_benchmark_rows():
    rows = benchmark(sizes=(10, 20), p=0.3, seed=0, repeats=2)
    assert [r["vertices"] for r in rows] == [10, 20]
    keys = {"vertices", "edges", "greedy_colors", "welsh_powell_colors", "greedy_ms", "welsh_powell_ms", "chromatic"}
    for r in rows:
        assert set(r) == keys
        assert r["greedy_ms"] >= 0 and r["welsh_powell_ms"] >= 0
    assert isinstance(rows[0]["chromatic"], int)
    assert rows[1]["chromatic"] is None
