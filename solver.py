"""Search, impossibility proof and coloring [paper §3.4].

Student side: find an independent set of size k = |C′| in the conflict graph by recursive
backtracking with Welsh-Powell ordering and pruning, or prove none exists with a minimal
blocking set of courses.

Registrar side: vertex coloring of G (colors = periods), greedy vs Welsh-Powell, with the
exact chromatic number χ(G) for small graphs.
"""
from __future__ import annotations

import random
import statistics
import time
from dataclasses import dataclass, field

from graph import build_conflict_graph, course_degree
from models import Course, Section
from overlap import conflict_pairs, overlap

MAX_NODES = 100_000


class SearchLimit(RuntimeError):
    """Raised when the backtracking search tries more than max_nodes sections."""


@dataclass
class ScheduleResult:
    schedule: list[Section] | None   # one section per course, in search order; None = impossible
    nodes: int                       # sections tried (each candidate considered counts 1)
    backtracks: int                  # times a course ran out of candidates and returned None
    order: list[str] = field(default_factory=list)   # course codes in the order searched


# ---------------------------------------------------------------------------
# Student side: manual check, backtracking, minimal blocking set
# ---------------------------------------------------------------------------

def check_manual(picks: list[Section]) -> list[tuple[Section, Section]]:
    """K ∩ (P × P) for the student's picks P: every clashing pair, each once (i < j)."""
    return conflict_pairs(picks)


def order_courses(courses: list[Course]) -> list[Course]:
    """Welsh-Powell ordering on courses: sort by deg_time(c) ↓, then |sections(c)| ↑, then code ↑.

    The most-constrained course goes first, so dead ends are found near the root of the
    search tree, where pruning saves the most work.
    """
    G = build_conflict_graph(courses)
    deg = {c.code: course_degree(G, c) for c in courses}
    # sorted() is a stable sort, and the key has no ties left after the code, so the order
    # never depends on the order the courses were given in.
    return sorted(courses, key=lambda c: (-deg[c.code], len(c.sections), c.code))


def auto_schedule(courses: list[Course], preferred: dict[str, str] | None = None,
                  max_nodes: int = MAX_NODES) -> ScheduleResult:
    """Find E ⊆ V with |E| = k = |C′| and E independent in G, by recursive backtracking.

    bt(i, picked) returns an extension of `picked` covering courses order[i:], or None.
    Each candidate s is checked against the sections already picked (pruning): if some
    p ∈ picked has (p, s) ∈ K, the whole subtree under s is skipped.
    """
    preferred = preferred or {}
    order = order_courses(courses)
    nodes = 0
    backtracks = 0

    def candidates(course: Course) -> list[Section]:
        sections = list(course.sections)
        want = preferred.get(course.code)
        for idx, s in enumerate(sections):
            if s.id == want:
                sections.insert(0, sections.pop(idx))     # move the preferred section to the front
                break
        return sections

    def bt(i: int, picked: list[Section]) -> list[Section] | None:
        nonlocal nodes, backtracks
        if i == len(order):                     # base case: one section per course, no clashes
            return picked
        for s in candidates(order[i]):
            nodes += 1
            if nodes > max_nodes:
                raise SearchLimit(f"Stopped after {max_nodes:,} sections tried.")
            if not any(overlap(p, s) for p in picked):
                result = bt(i + 1, picked + [s])    # recursive case
                if result is not None:
                    return result
        backtracks += 1                         # this course ran out of candidates
        return None

    schedule = bt(0, [])
    return ScheduleResult(schedule=schedule, nodes=nodes, backtracks=backtracks,
                          order=[c.code for c in order])


def find_blocking_set(courses: list[Course]) -> list[str]:
    """B ⊆ C′ with auto_schedule(B) = None and ∀c ∈ B: auto_schedule(B − {c}) ≠ None.

    Deletion filter: drop a course whenever the rest is still unsatisfiable. What remains is
    a minimal set of courses that cannot be combined. Only call it when
    auto_schedule(courses).schedule is None.
    """
    by_code = {c.code: c for c in courses}
    core = [c.code for c in courses]
    for code in list(core):
        rest = [by_code[x] for x in core if x != code]
        if auto_schedule(rest).schedule is None:
            core.remove(code)
    return core


# ---------------------------------------------------------------------------
# Registrar side: vertex coloring (colors = periods)
# Works on any adjacency map dict[V, Iterable[V]]: a conflict graph or a random int graph.
# ---------------------------------------------------------------------------

def _neighbors(G) -> dict:
    return {v: set(G[v]) for v in G}


def greedy_color(G, order=None) -> dict:
    """f(v) = min{c ∈ ℕ : ∀u ∈ N(v) already colored, f(u) ≠ c}, visiting v in `order`.  O(V + E)"""
    adj = _neighbors(G)
    colors: dict = {}
    for v in (list(G) if order is None else order):
        used = {colors[u] for u in adj[v] if u in colors}
        c = 0
        while c in used:
            c += 1
        colors[v] = c
    return colors


def welsh_powell(G) -> dict:
    """Sort V by deg(v) ↓ (stable); for k = 0, 1, 2, …: f(v) = k for each uncolored v with no u ∈ N(v) where f(u) = k."""
    adj = _neighbors(G)
    ordered = sorted(G, key=lambda v: -len(adj[v]))     # stable: ties keep insertion order
    colors: dict = {}
    k = 0
    while len(colors) < len(ordered):
        for v in ordered:
            if v not in colors and all(colors.get(u) != k for u in adj[v]):
                colors[v] = k
        k += 1
    return colors


def chromatic_number(G, limit: int = 12) -> int:
    """χ(G) = min{k : ∃f: V → {0, …, k−1} with ∀{u, v} ∈ E: f(u) ≠ f(v)}, by backtracking on k = 1, 2, …"""
    if len(G) > limit:
        raise ValueError(f"chromatic_number is exact and exponential; {len(G)} vertices is over the limit of {limit}.")
    if len(G) == 0:
        return 0
    adj = _neighbors(G)
    vertices = sorted(G, key=lambda v: -len(adj[v]))     # high degree first prunes sooner

    def colorable(k: int) -> bool:
        colors: dict = {}

        def bt(i: int) -> bool:
            if i == len(vertices):
                return True
            v = vertices[i]
            for c in range(k):
                if all(colors.get(u) != c for u in adj[v]):
                    colors[v] = c
                    if bt(i + 1):
                        return True
                    del colors[v]
            return False

        return bt(0)

    k = 1
    while not colorable(k):
        k += 1
    return k


def is_valid_coloring(G, colors) -> bool:
    """∀v ∈ V: v ∈ dom(f)  ∧  ∀{u, v} ∈ E: f(u) ≠ f(v)"""
    for v in G:
        if v not in colors:
            return False
    for u in G:
        for v in G[u]:
            if colors[u] == colors[v]:
                return False
    return True


def num_colors(colors) -> int:
    """|f(V)| = |{f(v) : v ∈ V}|, the number of distinct colors used."""
    return len(set(colors.values()))


def random_graph(n: int, p: float, seed: int) -> dict[int, set[int]]:
    """G(n, p): V = {0, …, n−1}; each pair {u, v} is an edge independently with probability p (seeded)."""
    rng = random.Random(seed)
    G: dict[int, set[int]] = {v: set() for v in range(n)}
    for u in range(n):
        for v in range(u + 1, n):
            if rng.random() < p:
                G[u].add(v)
                G[v].add(u)
    return G


def _median_ms(fn, G, repeats: int) -> float:
    times = []
    for _ in range(repeats):
        t0 = time.perf_counter()
        fn(G)
        times.append((time.perf_counter() - t0) * 1000)
    return statistics.median(times)


def benchmark(sizes=(10, 50, 100, 200), p=0.3, seed=0, repeats=5) -> list[dict]:
    """Greedy vs Welsh-Powell on G(n, p) for each n: colors used and median run time in ms."""
    rows = []
    for n in sizes:
        G = random_graph(n, p, seed)
        rows.append({
            "vertices": n,
            "edges": sum(len(G[v]) for v in G) // 2,
            "greedy_colors": num_colors(greedy_color(G)),
            "welsh_powell_colors": num_colors(welsh_powell(G)),
            "greedy_ms": _median_ms(greedy_color, G, repeats),
            "welsh_powell_ms": _median_ms(welsh_powell, G, repeats),
            "chromatic": chromatic_number(G) if n <= 12 else None,
        })
    return rows
