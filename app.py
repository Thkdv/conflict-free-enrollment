"""Conflict-Free Course Enrollment — Streamlit app.

Run:  streamlit run app.py

This file only calls the engine modules and draws their results. All of the
discrete-structures work lives in models, overlap, graph, solver and validator.
"""
from __future__ import annotations

import math
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import networkx as nx  # drawing only
import pandas as pd
import streamlit as st
from matplotlib.figure import Figure
from matplotlib.lines import Line2D

from graph import build_conflict_graph, edge_count, to_networkx
from models import CatalogError, format_time, load_catalog
from overlap import overlap_windows
from solver import (MAX_NODES, SearchLimit, auto_schedule, benchmark, chromatic_number, check_manual,
                    find_blocking_set, greedy_color, num_colors, welsh_powell)
from timetable import build_grid, course_colors, render_timetable
from validator import validate

DATA = Path(__file__).resolve().parent / "data"
ANY = "Any"
TAB_GRAPH = "Feature 1 · Conflict graph"
TAB_TIMETABLE = "Feature 2 · Timetable"
TAB_VALIDATION = "Feature 3 · Validation"
TAB_BENCH = "Benchmark"
TABS = [TAB_GRAPH, TAB_TIMETABLE, TAB_VALIDATION, TAB_BENCH]
TIME_EDGE = "#D62728"
SAME_EDGE = "#9A9A9A"

# The five demo scenarios of SPEC §9: catalog, courses, preferred sections, action, tab to open.
SCENARIOS = {
    "1 · Auto-schedule four courses": dict(
        catalog="offerings.json", courses=["CS101", "CS102", "MATH101", "ENG101"],
        preferred={}, action="auto", tab=TAB_TIMETABLE),
    "2 · Check my picks (clash), then Auto-schedule": dict(
        catalog="offerings.json", courses=["CS101", "CS102", "MATH101", "ENG101"],
        preferred={"CS101": "CS101-A", "CS102": "CS102-A", "MATH101": "MATH101-B", "ENG101": "ENG101-B"},
        action="check", tab=TAB_TIMETABLE),
    "3 · Impossible: CS101 + PHYS101": dict(
        catalog="offerings.json", courses=["CS101", "PHYS101", "ENG101"],
        preferred={}, action="auto", tab=TAB_TIMETABLE),
    "4 · Validate on the broken catalog": dict(
        catalog="broken_offerings.json", courses=["CS101", "CS102", "MATH101", "ENG101"],
        preferred={}, action="auto", tab=TAB_VALIDATION),
    "5 · Color the conflict graph": dict(
        catalog="offerings.json", courses=["CS101", "CS102", "MATH101", "ENG101"],
        preferred={}, action="auto", tab=TAB_BENCH),
}
SCENARIO_HINTS = {
    "2 · Check my picks (clash), then Auto-schedule":
        "Step 2: press **Auto-schedule**. It keeps your picks where it can and changes only what clashes.",
    "4 · Validate on the broken catalog":
        "In this catalog CS102-B was moved to Mon 09:00–10:30, the same instructor and room as CS102-A.",
}

st.set_page_config(page_title="Conflict-Free Course Enrollment", page_icon="📅", layout="wide")


# ---------------------------------------------------------------------------
# Small text helpers (presentation only)
# ---------------------------------------------------------------------------

def plural(n: int, word: str) -> str:
    return f"{n:,} {word}" if n == 1 else f"{n:,} {word}s"


def join_and(items: list[str]) -> str:
    items = list(items)
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def describe_windows(windows: list[tuple[str, int, int]]) -> str:
    """[("Mon", 510, 570), ("Wed", 510, 570)] -> "Mon and Wed 08:30–09:30"."""
    groups: dict[tuple[int, int], list[str]] = {}
    for day, start, end in windows:
        groups.setdefault((start, end), []).append(day)
    return join_and([f"{join_and(days)} {format_time(s)}–{format_time(e)}" for (s, e), days in groups.items()])


def describe_meetings(section) -> str:
    return "; ".join(f"{m.day} {format_time(m.start)}–{format_time(m.end)}" for m in section.meetings)


def math_box(markdown: str) -> None:
    with st.expander("Math behind this"):
        st.markdown(markdown)


# ---------------------------------------------------------------------------
# State and callbacks
# ---------------------------------------------------------------------------

catalog_files = sorted(p.name for p in DATA.glob("*.json"))
ss = st.session_state
ss.setdefault("scenario", "None")
ss.setdefault("catalog_file", "offerings.json" if "offerings.json" in catalog_files else catalog_files[0])
ss.setdefault("courses", [])
ss.setdefault("result", None)
ss.setdefault("bench", None)


def get_catalog(name: str):
    return load_catalog(DATA / name)


def chosen_courses(catalog) -> list:
    return [catalog[c] for c in ss.courses if c in catalog]


def preferred_map(catalog) -> dict[str, str]:
    prefs = {}
    for code in ss.courses:
        value = ss.get(f"pref_{code}", ANY)
        if code in catalog and value != ANY:
            prefs[code] = value
    return prefs


def run_check() -> None:
    catalog = get_catalog(ss.catalog_file)
    courses = chosen_courses(catalog)
    if not courses:
        ss.result = {"kind": "empty"}
        return
    prefs = preferred_map(catalog)
    missing = [c.code for c in courses if c.code not in prefs]
    if missing:
        ss.result = {"kind": "need_picks", "missing": missing}
        return
    picks = [next(s for s in c.sections if s.id == prefs[c.code]) for c in courses]
    ss.result = {"kind": "manual", "picks": picks, "conflicts": check_manual(picks)}


def run_auto() -> None:
    catalog = get_catalog(ss.catalog_file)
    courses = chosen_courses(catalog)
    if not courses:
        ss.result = {"kind": "empty"}
        return
    try:
        r = auto_schedule(courses, preferred_map(catalog))
    except SearchLimit:
        ss.result = {"kind": "limit"}
        return
    if r.schedule is not None:
        ss.result = {"kind": "found", "res": r}
    else:
        ss.result = {"kind": "impossible", "res": r, "blocking": find_blocking_set(courses)}


def on_inputs_changed() -> None:
    """The student changed an input by hand: the last result no longer matches it."""
    ss.result = None
    ss.scenario = "None"


def on_catalog_changed() -> None:
    try:
        catalog = get_catalog(ss.catalog_file)
        ss.courses = [c for c in ss.courses if c in catalog]
    except CatalogError:
        ss.courses = []
    on_inputs_changed()


def on_scenario_changed() -> None:
    sc = SCENARIOS.get(ss.scenario)
    if sc is None:
        return
    ss.catalog_file = sc["catalog"]
    ss.courses = list(sc["courses"])
    catalog = get_catalog(sc["catalog"])
    for code in catalog:
        ss[f"pref_{code}"] = sc["preferred"].get(code, ANY)
    if sc["action"] == "check":
        run_check()
    else:
        run_auto()
    ss.main_tab = sc["tab"]


# ---------------------------------------------------------------------------
# Sidebar
# ---------------------------------------------------------------------------

with st.sidebar:
    st.header("Enrollment")
    st.selectbox("Demo scenario", ["None", *SCENARIOS], key="scenario", on_change=on_scenario_changed,
                 help="One click sets the catalog, the courses and the preferred sections, then runs the action.")
    if ss.scenario in SCENARIO_HINTS:
        st.info(SCENARIO_HINTS[ss.scenario])
    st.divider()
    st.selectbox("Catalog file", catalog_files, key="catalog_file", on_change=on_catalog_changed)

try:
    catalog = get_catalog(ss.catalog_file)
except CatalogError as err:
    st.error(f"The catalog {ss.catalog_file} could not be loaded: {err}")
    st.stop()

colors = course_colors(list(catalog))          # one color per course, the same in every tab

with st.sidebar:
    st.multiselect("Courses", list(catalog), key="courses", on_change=on_inputs_changed,
                   format_func=lambda code: f"{code} · {catalog[code].title}")
    for code in ss.courses:
        options = [ANY] + [s.id for s in catalog[code].sections]
        if ss.get(f"pref_{code}") not in options:
            ss[f"pref_{code}"] = ANY
        st.selectbox(f"Preferred section · {code}", options, key=f"pref_{code}", on_change=on_inputs_changed)
    left, right = st.columns(2)
    left.button("Check my picks", on_click=run_check, width="stretch")
    right.button("Auto-schedule", on_click=run_auto, type="primary", width="stretch")

courses = chosen_courses(catalog)
G = build_conflict_graph(courses)
result = ss.result
kind = result["kind"] if result else None

# The sections the result "chooses": the found schedule or the student's picks.
if kind == "found":
    chosen = list(result["res"].schedule)
elif kind == "manual":
    chosen = list(result["picks"])
else:
    chosen = []
blocking = result.get("blocking", []) if result else []

# ---------------------------------------------------------------------------
# Header and banner
# ---------------------------------------------------------------------------

st.title("Conflict-Free Course Enrollment")
st.caption("Final Project in Discrete Structures 1 (S-CSPC212) · Group Boring · BCS23 · Kyle Donaire, Carl Prudencio")

if result is None:
    st.info("Pick courses in the sidebar, then press **Check my picks** or **Auto-schedule**, "
            "or choose a **Demo scenario**.")
elif kind == "empty":
    st.info("Choose at least one course first.")
elif kind == "need_picks":
    st.info(f"To check your picks, choose a preferred section for every course. Still on Any: {join_and(result['missing'])}.")
elif kind == "found":
    r = result["res"]
    n = len(r.schedule)
    st.success(f"Conflict-free schedule found: {plural(n, 'course')}, {plural(n, 'section')} "
               f"({plural(r.nodes, 'section')} tried, {plural(r.backtracks, 'backtrack')}).")
elif kind == "manual":
    conflicts = result["conflicts"]
    if conflicts:
        parts = [f"{a.id} and {b.id} overlap {describe_windows(overlap_windows(a, b))}" for a, b in conflicts]
        st.warning(f"{plural(len(conflicts), 'conflict')}: {'; '.join(parts)}.")
    else:
        st.success(f"No conflicts: your {len(result['picks'])} picks fit together.")
elif kind == "impossible":
    if len(blocking) == 2:
        st.error(f"No conflict-free schedule exists. {blocking[0]} and {blocking[1]} can't be taken together: "
                 "every section of one clashes with every section of the other.")
    else:
        st.error(f"No conflict-free schedule exists. These courses can't all be taken together: {', '.join(blocking)}.")
elif kind == "limit":
    st.warning(f"Stopped after {MAX_NODES:,} sections tried. Try fewer courses.")

tab_graph, tab_time, tab_valid, tab_bench = st.tabs(TABS, key="main_tab", on_change="rerun")


# ---------------------------------------------------------------------------
# Feature 1 · Conflict graph
# ---------------------------------------------------------------------------

def graph_layout(course_list) -> dict:
    """Course clusters on a big circle, each course's sections on a small circle around it."""
    pos = {}
    n = max(len(course_list), 1)
    for i, course in enumerate(course_list):
        angle = math.pi / 2 - 2 * math.pi * i / n
        cx, cy = (math.cos(angle), math.sin(angle)) if n > 1 else (0.0, 0.0)
        m = len(course.sections)
        radius = 0.0 if m == 1 else 0.26
        for j, s in enumerate(course.sections):
            a = angle + math.pi / 2 + 2 * math.pi * j / m
            pos[s] = (cx + radius * math.cos(a), cy + radius * math.sin(a))
    return pos


def text_on(hex_color: str) -> str:
    r, g, b = (int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return "#1a1a1a" if 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 else "white"


def draw_conflict_graph() -> Figure:
    nxG = to_networkx(G)
    pos = graph_layout(courses)
    chosen_set, blocking_set = set(chosen), set(blocking)
    fig = Figure(figsize=(8.5, 6.5), dpi=110)
    ax = fig.add_subplot(1, 1, 1)
    ax.set_axis_off()

    same = [(a, b) for a, b, d in nxG.edges(data=True) if d["kind"] == "same_course"]
    time_edges = [(a, b) for a, b, d in nxG.edges(data=True) if d["kind"] == "time"]
    nx.draw_networkx_edges(nxG, pos, edgelist=same, ax=ax, edge_color=SAME_EDGE, style="dashed", width=1.6)
    nx.draw_networkx_edges(nxG, pos, edgelist=time_edges, ax=ax, edge_color=TIME_EDGE, width=2.4)

    nodes = list(nxG.nodes)
    fill = [colors[s.course] if s in chosen_set else "white" for s in nodes]
    edge = ["#111111" if s.course in blocking_set else colors[s.course] for s in nodes]
    widths = [4.0 if s.course in blocking_set else 2.2 for s in nodes]
    nx.draw_networkx_nodes(nxG, pos, ax=ax, node_size=3000, node_color=fill, edgecolors=edge, linewidths=widths)
    for s in nodes:
        x, y = pos[s]
        ax.text(x, y, s.id, ha="center", va="center", fontsize=7, fontweight="bold",
                color=text_on(colors[s.course]) if s in chosen_set else "#1a1a1a")

    handles = [
        Line2D([0], [0], color=TIME_EDGE, lw=2.4, label="time edge: (a, b) ∈ K"),
        Line2D([0], [0], color=SAME_EDGE, lw=1.6, ls="--", label="same-course edge"),
        Line2D([0], [0], marker="o", color="w", markerfacecolor="#777777", markeredgecolor="#777777",
               markersize=11, label="chosen section"),
        Line2D([0], [0], marker="o", color="w", markerfacecolor="white", markeredgecolor="#777777",
               markersize=11, label="not chosen"),
    ]
    if blocking:
        handles.append(Line2D([0], [0], marker="o", color="w", markerfacecolor="white", markeredgecolor="#111111",
                              markeredgewidth=3, markersize=11, label="blocking-set section"))
    ax.legend(handles=handles, loc="lower center", bbox_to_anchor=(0.5, -0.08), ncol=3, frameon=False, fontsize=8)
    xs = [p[0] for p in pos.values()] or [0]
    ys = [p[1] for p in pos.values()] or [0]
    ax.set_xlim(min(xs) - 0.35, max(xs) + 0.35)
    ax.set_ylim(min(ys) - 0.35, max(ys) + 0.35)
    ax.set_aspect("equal")
    fig.tight_layout()
    return fig


with tab_graph:
    st.caption("Sets, relations and functions · Graph theory")
    if not courses:
        st.info("Choose courses in the sidebar to build their conflict graph.")
    else:
        left, right = st.columns([3, 2])
        with left:
            st.pyplot(draw_conflict_graph())
        with right:
            st.markdown(f"**{len(G)} vertices · {edge_count(G, 'time')} time edges · "
                        f"{edge_count(G, 'same_course')} same-course edges**")
            st.caption("Vertices are the sections of the chosen courses. Filled = chosen, hollow = not chosen. "
                       "A valid schedule is an independent set with one vertex per course.")
            rank = {v: i for i, v in enumerate(G)}          # vertex insertion order
            rows = [{"Section a": a.id, "Section b": b.id, "Overlap": describe_windows(overlap_windows(a, b))}
                    for a in G for b, k in G[a].items() if k == "time" and rank[a] < rank[b]]
            if rows:
                st.dataframe(pd.DataFrame(rows), hide_index=True)
            else:
                st.caption("No time edges: no two chosen courses clash.")
    math_box(r"""
**Sets.** $C$ courses, $S$ sections, $I$ instructors, $R$ rooms.
**Functions on $S$.** $\mathrm{course}: S \to C$, $\mathrm{instructor}: S \to I$, $\mathrm{room}: S \to R$,
and each section's set of weekly meetings.

**The conflict relation** $K \subseteq S \times S$:
$(a, b) \in K \iff a \neq b \;\wedge\; \exists m \in a,\, n \in b:\ m.\mathrm{day} = n.\mathrm{day} \wedge m.\mathrm{start} < n.\mathrm{end} \wedge n.\mathrm{start} < m.\mathrm{end}$.
$K$ is **symmetric** and **irreflexive**. The strict $<$ means back-to-back classes (one ends 11:30,
the next starts 11:30) do not conflict.

**The conflict graph** $G$ for the chosen courses $C'$: vertices are their sections.
*Time edges* join pairs in $K$ from different courses. *Same-course edges* join every two sections of
one course, so each course is a **clique**.

A valid schedule is exactly an **independent set of size $k = |C'|$**: the cliques allow at most one
section per course, and size $k$ forces exactly one.
""")


# ---------------------------------------------------------------------------
# Feature 2 · Timetable
# ---------------------------------------------------------------------------

def schedule_table(sections) -> pd.DataFrame:
    return pd.DataFrame([{
        "Course": s.course, "Title": catalog[s.course].title if s.course in catalog else "",
        "Section": s.id, "Instructor": s.instructor, "Room": s.room, "Meetings": describe_meetings(s),
    } for s in sections])


def show_timetable(sections) -> None:
    st.pyplot(render_timetable(sections, colors))
    with st.expander("Weekly grid (30-minute slots)"):
        st.dataframe(build_grid(sections), height=880)


with tab_time:
    st.caption("Graph theory · Recursion and algorithms (backtracking)")
    if kind == "manual":
        conflicts = result["conflicts"]
        if conflicts:
            st.subheader("Conflicting pairs")
            st.dataframe(pd.DataFrame([{
                "Section a": a.id, "Section b": b.id, "Overlap": describe_windows(overlap_windows(a, b)),
            } for a, b in conflicts]), hide_index=True)
        st.subheader("Your picks")
        st.dataframe(schedule_table(result["picks"]), hide_index=True)
        show_timetable(result["picks"])
    elif kind == "found":
        r = result["res"]
        st.subheader("Conflict-free schedule")
        st.caption(f"Search order (Welsh-Powell, most conflicts first): {' → '.join(r.order)} · "
                   f"{plural(r.nodes, 'section')} tried · {plural(r.backtracks, 'backtrack')}")
        st.dataframe(schedule_table(r.schedule), hide_index=True)
        show_timetable(r.schedule)
    elif kind == "impossible":
        r = result["res"]
        st.subheader("No schedule exists")
        st.caption(f"Search order: {' → '.join(r.order)} · {plural(r.nodes, 'section')} tried · "
                   f"{plural(r.backtracks, 'backtrack')}: every branch of the search tree was pruned.")
        st.markdown(f"**Minimal blocking set:** {', '.join(blocking)}. These courses cannot be combined, "
                    "and removing any one of them makes the rest schedulable.")
        if len(blocking) == 2:
            a_course, b_course = catalog[blocking[0]], catalog[blocking[1]]
            st.markdown(f"Between {a_course.code} and {b_course.code} the time edges form the complete bipartite "
                        f"graph **K({len(a_course.sections)}, {len(b_course.sections)})**: "
                        "every section of one clashes with every section of the other.")
            grid = pd.DataFrame(
                [[describe_windows(overlap_windows(a, b)) or "—" for b in b_course.sections] for a in a_course.sections],
                index=[a.id for a in a_course.sections], columns=[b.id for b in b_course.sections])
            st.dataframe(grid)
    elif kind == "limit":
        st.warning("The search was stopped before it finished. Try fewer courses.")
    else:
        st.info("Press **Check my picks** or **Auto-schedule** to see a timetable.")
    math_box(r"""
**Search (recursive backtracking with Welsh-Powell ordering and pruning).**
Courses are ordered Welsh-Powell style at the course level: most time conflicts first, then fewer
sections, then course code. Then:

```
bt(i, picked):
    if i == k: return picked                  # base case: one section per course
    for s in sections of course i (preferred first):
        if no p in picked overlaps s:         # pruning
            r = bt(i + 1, picked + [s])       # recursive case
            if r is not None: return r
    return None                               # backtrack
```

**Impossibility proof (minimal blocking set).** When the search fails, the system removes courses
one at a time while the rest stays unsatisfiable. What remains is a minimal set $B$ of courses that
cannot be combined: $\mathrm{schedule}(B) = \varnothing$ and $\forall c \in B:\ \mathrm{schedule}(B - \{c\}) \neq \varnothing$.
For two courses this appears in $G$ as a complete bipartite subgraph $K_{m,n}$.
""")


# ---------------------------------------------------------------------------
# Feature 3 · Validation
# ---------------------------------------------------------------------------

def witness_text(witness) -> str:
    parts = []
    for w in witness:
        if isinstance(w, tuple):
            a, b = w
            parts.append(f"{a.id} & {b.id} ({describe_windows(overlap_windows(a, b))})")
        else:
            parts.append(str(w))
    return "; ".join(parts)


with tab_valid:
    st.caption("Predicate logic")
    if kind in ("found", "manual", "impossible"):
        results = validate(chosen, [c.code for c in courses], catalog)
        if kind == "impossible":
            results = results[2:]
            st.info("No schedule exists, so only the two catalog rules are checked.")
        st.markdown(f"**E** = {{{', '.join(s.id for s in chosen)}}} · **C′** = {{{', '.join(c.code for c in courses)}}} · "
                    f"catalog: `{ss.catalog_file}`")
        table = pd.DataFrame([{
            "Rule": r.rule, "Formula": r.formula, "Result": "PASS" if r.passed else "FAIL",
            "Counterexample": witness_text(r.witness),
        } for r in results])
        st.dataframe(
            table.style.map(lambda v: "color: #1b7f3b; font-weight: 700" if v == "PASS"
                            else "color: #c62828; font-weight: 700", subset=["Result"]),
            hide_index=True)
    else:
        st.info("Press **Check my picks** or **Auto-schedule**, then the schedule is checked here.")
    math_box(r"""
$E$ is the student's set of sections and $C'$ the chosen courses.

| Rule | Formula |
|---|---|
| No student clash | $\forall a\, \forall b\, (a \in E \wedge b \in E \wedge a \neq b \rightarrow \neg\mathrm{Overlap}(a, b))$ |
| One section per course | $\forall x \in C'\ \exists! s\, (s \in E \wedge \mathrm{course}(s) = x)$ |
| Instructor integrity | $\forall a\, \forall b\, (a \neq b \wedge \mathrm{instructor}(a) = \mathrm{instructor}(b) \rightarrow \neg\mathrm{Overlap}(a, b))$ |
| Room integrity | $\forall a\, \forall b\, (a \neq b \wedge \mathrm{room}(a) = \mathrm{room}(b) \rightarrow \neg\mathrm{Overlap}(a, b))$ |

A $\forall$ rule is false as soon as one counterexample exists; the table lists all of them.
The integrity rules run on every section of the catalog. They use $\neg\mathrm{Overlap}$, not
"different periods": two different periods can still clash (08:00–09:30 vs 08:30–10:00).
""")


# ---------------------------------------------------------------------------
# Benchmark
# ---------------------------------------------------------------------------

with tab_bench:
    st.caption("Graph theory · Recursion and algorithms (coloring)")
    st.subheader("Greedy vs Welsh-Powell on random graphs")
    c1, c2, c3 = st.columns(3)
    sizes_text = c1.text_input("Sizes (vertices)", "10, 50, 100, 200")
    p = c2.slider("Edge probability p", 0.05, 0.95, 0.30, 0.05)
    seed = int(c3.number_input("Seed", min_value=0, value=0, step=1))
    if st.button("Run", type="primary"):
        try:
            sizes = tuple(int(x) for x in sizes_text.replace(" ", "").split(",") if x)
            if not sizes or min(sizes) < 1:
                raise ValueError
            with st.spinner("Coloring…"):
                ss.bench = {"rows": benchmark(sizes=sizes, p=p, seed=seed, repeats=5), "p": p, "seed": seed}
        except ValueError:
            st.error("Sizes must be whole numbers above 0, separated by commas, e.g. 10, 50, 100, 200.")
    if ss.bench:
        rows = ss.bench["rows"]
        st.caption(f"p = {ss.bench['p']:.2f} · seed = {ss.bench['seed']} · times are the median of 5 runs · "
                   "χ(G) only for 12 vertices or fewer")
        st.dataframe(pd.DataFrame([{
            "Vertices": r["vertices"], "Edges": r["edges"],
            "Greedy colors": r["greedy_colors"], "Welsh-Powell colors": r["welsh_powell_colors"],
            "Greedy ms": f"{r['greedy_ms']:.3f}", "Welsh-Powell ms": f"{r['welsh_powell_ms']:.3f}",
            "χ(G)": "—" if r["chromatic"] is None else str(r["chromatic"]),
        } for r in rows]), hide_index=True)

        chart = Figure(figsize=(8, 3.4), dpi=110)
        ax = chart.add_subplot(1, 1, 1)
        xs = [r["vertices"] for r in rows]
        ax.plot(xs, [r["greedy_ms"] for r in rows], marker="o", color="#4C78A8", label="Greedy")
        ax.plot(xs, [r["welsh_powell_ms"] for r in rows], marker="s", color="#F58518", label="Welsh-Powell")
        ax.set_xlabel("Vertices")
        ax.set_ylabel("Time (ms, median)")
        ax.set_xticks(xs)
        ax.set_xlim(left=0)
        ax.set_ylim(bottom=0)
        ax.grid(color="#e6e6e6")
        ax.spines[["top", "right"]].set_visible(False)
        ax.legend(frameon=False)
        chart.tight_layout()
        st.pyplot(chart)

    st.subheader("Worked example: the current conflict graph")
    if not courses:
        st.info("Choose courses in the sidebar to color their conflict graph.")
    else:
        g_colors, w_colors = greedy_color(G), welsh_powell(G)
        m1, m2, m3 = st.columns(3)
        m1.metric("Greedy colors", num_colors(g_colors))
        m2.metric("Welsh-Powell colors", num_colors(w_colors))
        m3.metric("χ(G)", chromatic_number(G) if len(G) <= 12 else "—",
                  help="Exact minimum, found by backtracking. Only computed for 12 vertices or fewer.")
        st.caption("Colors are periods: sections with the same color can share a period. "
                   "Greedy visits sections in catalog order; Welsh-Powell visits them by degree, highest first.")
        st.dataframe(pd.DataFrame([{
            "Section": s.id, "Degree": len(G[s]), "Greedy color": g_colors[s], "Welsh-Powell color": w_colors[s],
        } for s in G]), hide_index=True)
    math_box(r"""
A **coloring** is $f: V \to \{0, 1, 2, \dots\}$ with $f(u) \neq f(v)$ for every edge $\{u, v\}$.
Colors are periods: same color, same period, no clash.

**Greedy.** Visit vertices in a fixed order; give each the smallest color not used by an already-colored
neighbor. $O(V + E)$. It never needs more than $\Delta(G) + 1$ colors.

**Welsh-Powell.** Sort vertices by degree, highest first. For $k = 0, 1, 2, \dots$ walk the sorted list
and give $k$ to every uncolored vertex with no neighbor already colored $k$.

**Chromatic number** $\chi(G)$: the fewest colors any valid coloring can use, found exactly by
backtracking on $k = 1, 2, \dots$ (exponential, so only for small graphs).
On the four-course demo graph greedy uses 3 colors, Welsh-Powell 2, and $\chi(G) = 2$.
""")
