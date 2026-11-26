"""The conflict graph G [paper §3.2].

Representation: an adjacency map  Graph = dict[Section, dict[Section, str]]  where
G[a][b] is "time" (the pair is in K, different courses) or "same_course" (two sections
of one course). The map is always symmetric: G[a][b] == G[b][a].

Same-course edges make each course a clique, so an independent set can hold at most one
section per course; asking for size k = |C′| forces exactly one. A valid schedule is
therefore exactly an independent set of size k.
"""
from __future__ import annotations

from models import Course, Section
from overlap import overlap

Graph = dict[Section, dict[Section, str]]


def _add_edge(G: Graph, a: Section, b: Section, kind: str) -> None:
    G[a][b] = kind
    G[b][a] = kind


def build_conflict_graph(courses: list[Course]) -> Graph:
    """G = (V, E) with V = ⋃_{c ∈ C′} sections(c) and E = E_same ∪ E_time, where
    E_same = {{a, b} : a ≠ b ∧ course(a) = course(b)} and
    E_time = {{a, b} : course(a) ≠ course(b) ∧ (a, b) ∈ K}.

    Vertices are inserted courses-in-given-order, sections-in-catalog-order.
    """
    G: Graph = {}
    vertices: list[Section] = []
    for course in courses:
        for s in course.sections:
            G[s] = {}
            vertices.append(s)

    for i in range(len(vertices)):
        for j in range(i + 1, len(vertices)):
            a, b = vertices[i], vertices[j]
            if a.course == b.course:
                _add_edge(G, a, b, "same_course")
            elif overlap(a, b):
                _add_edge(G, a, b, "time")
    return G


def degree(G: Graph, v: Section) -> int:
    """deg(v) = |N(v)| = |G[v]|, counting edges of every kind."""
    return len(G[v])


def course_degree(G: Graph, course: Course) -> int:
    """deg_time(c) = |{{a, b} ∈ E_time : course(a) = c ∨ course(b) = c}|"""
    count = 0
    for s in course.sections:
        if s not in G:
            continue
        for kind in G[s].values():
            if kind == "time":
                count += 1          # a time edge never joins two sections of the same course
    return count


def edge_count(G: Graph, kind: str | None = None) -> int:
    """|E| = ½ · Σ_{v ∈ V} deg(v)   (handshake lemma; restricted to one edge kind when given)"""
    total = 0
    for v in G:
        for k in G[v].values():
            if kind is None or k == kind:
                total += 1
    return total // 2


def is_independent_set(G: Graph, chosen) -> bool:
    """∀a, b ∈ chosen: a ≠ b → b ∉ G[a]"""
    chosen = list(chosen)
    for a in chosen:
        neighbors = G.get(a, {})
        for b in chosen:
            if a != b and b in neighbors:
                return False
    return True


def to_networkx(G: Graph):
    """Copy G into a networkx.Graph for DRAWING ONLY (edge attribute "kind")."""
    import networkx as nx  # drawing dependency; none of the algorithms use it

    nxG = nx.Graph()
    for v in G:
        nxG.add_node(v)
    for a in G:
        for b, kind in G[a].items():
            if not nxG.has_edge(a, b):
                nxG.add_edge(a, b, kind=kind)
    return nxG
