# SPEC — Conflict-Free Course Enrollment

This is the contract. Names, signatures and return shapes here are what `tests/` imports.
Section numbers in brackets refer to the project paper.

---

## 0. The math in one paragraph

Sets: C courses, S sections, I instructors, R rooms. Functions on S: `course: S → C`,
`instructor: S → I`, `room: S → R`, and each section's set of weekly meetings.
The conflict relation K ⊆ S × S holds when two sections have a meeting on the same day whose
time intervals intersect; K is symmetric and irreflexive. For the student's chosen courses C′,
the **conflict graph** G has the chosen courses' sections as vertices and two kinds of edges:
**time edges** (pairs in K, different courses) and **same-course edges** (every pair of
sections of one course, so each course is a clique). A valid schedule is exactly an
**independent set of size k = |C′|**: the cliques allow at most one section per course, and
size k forces exactly one. Finding one is a search (backtracking with Welsh-Powell ordering).
If none exists, a **minimal blocking set** of courses proves it. Separately, vertex coloring of
G (colors = periods) gives the registrar-side benchmark, with χ(G) the minimum.

---

## 1. Catalog format — `data/offerings.json`

```json
{"courses": [
  {"code": "CS101", "title": "Discrete Structures", "sections": [
    {"id": "CS101-A", "instructor": "Prof. Reyes", "room": "301",
     "meetings": [["Mon", "08:00", "09:30"], ["Wed", "08:00", "09:30"]]}
  ]}
]}
```
- Days: `Mon Tue Wed Thu Fri Sat`. Times: 24-hour `"HH:MM"`.
- A section id is unique across the whole catalog.
- `data/broken_offerings.json` is the same catalog except CS102-B meets `Mon 09:00–10:30`
  (same instructor and room as CS102-A, so both integrity rules must fail).

---

## 2. `models.py` — sets and functions [3.1]

```python
DAYS: tuple[str, ...] = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat")

class CatalogError(ValueError): ...

@dataclass(frozen=True)
class Meeting:
    day: str      # one of DAYS
    start: int    # minutes after midnight
    end: int      # minutes after midnight, end > start

@dataclass(frozen=True)
class Section:
    id: str
    course: str                      # course: S → C   (the course code)
    instructor: str                  # instructor: S → I
    room: str                        # room: S → R
    meetings: tuple[Meeting, ...]    # the section's weekly meetings

@dataclass(frozen=True)
class Course:
    code: str
    title: str
    sections: tuple[Section, ...]    # in catalog order

def parse_time(hhmm: str) -> int            # "08:30" -> 510; CatalogError unless exactly HH:MM with HH 00–23, MM 00–59
def format_time(minutes: int) -> str        # 510 -> "08:30"
def load_catalog(path) -> dict[str, Course] # course code -> Course, in file order
def all_sections(catalog: dict[str, Course]) -> list[Section]  # catalog order
```
`load_catalog` raises `CatalogError` with a clear message for: unknown day, bad time format,
`end <= start`, duplicate section id, duplicate course code, a course with no sections.
Sections are frozen (hashable) so they can be set members and graph vertices directly.

---

## 3. `overlap.py` — the relation K [3.1]

```python
def meetings_overlap(m: Meeting, n: Meeting) -> bool
    """m.day = n.day ∧ m.start < n.end ∧ n.start < m.end"""

def overlap(a: Section, b: Section) -> bool
    """(a, b) ∈ K ⇔ a ≠ b ∧ ∃m ∈ a, n ∈ b: meetings_overlap(m, n)"""

def overlap_windows(a: Section, b: Section) -> list[tuple[str, int, int]]
    # every (day, start, end) where a and b intersect, in DAYS order then by start.
    # CS101-A vs CS102-A -> [("Mon", 510, 570), ("Wed", 510, 570)]

def conflict_pairs(sections: list[Section]) -> list[tuple[Section, Section]]
    # every pair (a, b) in K among the given sections, each pair once, as (sections[i], sections[j]) with i < j.  O(n²).
```
- Strict `<` means back-to-back classes (one ends 11:30, next starts 11:30) do NOT conflict.
- `overlap(a, a)` is False (irreflexive). `overlap(a, b) == overlap(b, a)` (symmetric).

---

## 4. `graph.py` — the conflict graph [3.2]

Graph representation: `Graph = dict[Section, dict[Section, str]]`, an adjacency map where
`G[a][b]` is `"time"` or `"same_course"`. Always symmetric: `G[a][b] == G[b][a]`.

```python
def build_conflict_graph(courses: list[Course]) -> Graph
    # vertices: every section of every given course, inserted in order
    #   (courses in the given order, sections in catalog order) — tests depend on this order
    # same-course edges: every pair of sections of the same course
    # time edges: every pair of sections of different courses with overlap(a, b)

def degree(G: Graph, v: Section) -> int                 # |G[v]|, all edge kinds
def course_degree(G: Graph, course: Course) -> int      # number of TIME edges touching any section of the course
def edge_count(G: Graph, kind: str | None = None) -> int  # undirected edges; kind None = all
def is_independent_set(G: Graph, chosen) -> bool
    """∀a, b ∈ chosen: a ≠ b → b ∉ G[a]"""
def to_networkx(G: Graph) -> "nx.Graph"                 # for drawing only; edge attribute "kind"
```
Expected for courses CS101, CS102, MATH101, ENG101: 8 vertices, 6 edges (4 same-course,
2 time: CS101-A–CS102-A, CS101-B–MATH101-B), course degrees CS101 2, CS102 1, MATH101 1, ENG101 0.

---

## 5. `solver.py` — search, impossibility proof, coloring [3.4]

```python
MAX_NODES = 100_000

class SearchLimit(RuntimeError): ...

@dataclass
class ScheduleResult:
    schedule: list[Section] | None   # one section per course, in search order; None = impossible
    nodes: int                       # sections tried (each candidate considered counts 1)
    backtracks: int                  # times a course ran out of candidates and returned None
    order: list[str]                 # course codes in the order searched

def check_manual(picks: list[Section]) -> list[tuple[Section, Section]]
    # = conflict_pairs(picks)

def order_courses(courses: list[Course]) -> list[Course]
    # Welsh-Powell ordering at course level, a stable sort by:
    #   1. course_degree in build_conflict_graph(courses), highest first
    #   2. fewer sections first
    #   3. course code ascending

def auto_schedule(courses: list[Course], preferred: dict[str, str] | None = None,
                  max_nodes: int = MAX_NODES) -> ScheduleResult
```
Backtracking, exactly:
```
order = order_courses(courses); nodes = backtracks = 0
bt(i, picked):
    if i == len(order): return picked                    # independent set of size k
    candidates = sections of order[i] in catalog order,
                 with preferred[code] (if given) moved to the front
    for s in candidates:
        nodes += 1; if nodes > max_nodes: raise SearchLimit
        if no p in picked overlaps s:
            r = bt(i + 1, picked + [s]); if r is not None: return r
    backtracks += 1
    return None
```

```python
def find_blocking_set(courses: list[Course]) -> list[str]
    # Only call when auto_schedule(courses).schedule is None.
    # core = codes in given order; for each code c in a copy of core:
    #     if auto_schedule(core without c) is still None: drop c from core
    # return core  — minimal: removing any one remaining course makes it solvable.
```
This replaces the paper's "clique proves impossibility" (a clique of sections does not prove
it — you could pick sections outside the clique). When the blocking set is two courses, the
time edges between them form a complete bipartite graph K(m, n): every section of one clashes
with every section of the other.

### Coloring (registrar-side benchmark; colors = periods)
Colorings work on any adjacency map `dict[V, Iterable[V]]` (a conflict graph or a random
int graph). Colors are ints starting at 0.
```python
def greedy_color(G, order=None) -> dict
    # visit vertices in `order` (default: G's insertion order); each gets the smallest
    # color not used by an already-colored neighbor.  O(V + E)
def welsh_powell(G) -> dict
    # sort vertices by degree, highest first (stable). color k = 0, 1, 2, ...: walk the
    # sorted list and give k to every uncolored vertex with no neighbor already colored k.
def chromatic_number(G, limit: int = 12) -> int
    # exact χ(G): try k = 1, 2, ... with backtracking. ValueError if len(G) > limit.
def is_valid_coloring(G, colors) -> bool   # every vertex colored; no edge joins equal colors
def num_colors(colors) -> int              # number of distinct colors used
def random_graph(n: int, p: float, seed: int) -> dict[int, set[int]]
    # vertices 0..n-1; each pair joined with probability p, random.Random(seed)
def benchmark(sizes=(10, 50, 100, 200), p=0.3, seed=0, repeats=5) -> list[dict]
    # one row per size: {"vertices", "edges", "greedy_colors", "welsh_powell_colors",
    #  "greedy_ms", "welsh_powell_ms", "chromatic": int | None}
    # times = median of `repeats` runs (time.perf_counter); chromatic only when n <= 12
```
Expected on the CS101/CS102/MATH101/ENG101 graph: greedy 3, Welsh-Powell 2, χ(G) = 2.

---

## 6. `validator.py` — predicate logic [3.3]  (owner: Carl)

```python
@dataclass
class RuleResult:
    rule: str        # exact names below
    formula: str     # the formula string below
    passed: bool
    witness: list    # counterexample; [] when passed

def no_student_clash(E: list[Section]) -> RuleResult
def one_section_per_course(E: list[Section], chosen: list[str]) -> RuleResult
def instructor_integrity(sections: list[Section]) -> RuleResult
def room_integrity(sections: list[Section]) -> RuleResult
def validate(E, chosen: list[str], catalog: dict[str, Course]) -> list[RuleResult]
    # the four results in the order above; integrity rules run on all_sections(catalog)
```

| rule | formula | witness when it fails |
|---|---|---|
| `"No student clash"` | `∀a ∀b (a ∈ E ∧ b ∈ E ∧ a ≠ b → ¬Overlap(a, b))` | list of (a, b) section pairs |
| `"One section per course"` | `∀x ∈ C′ ∃!s (s ∈ E ∧ course(s) = x)` | list of course codes with 0 or 2+ sections |
| `"Instructor integrity"` | `∀a ∀b (a ≠ b ∧ instructor(a) = instructor(b) → ¬Overlap(a, b))` | list of (a, b) section pairs |
| `"Room integrity"` | `∀a ∀b (a ≠ b ∧ room(a) = room(b) → ¬Overlap(a, b))` | list of (a, b) section pairs |

Pairs are listed once each, in catalog/input order (i < j). A ∀ rule fails on its first
counterexample, but list all of them. The integrity rules use ¬Overlap, not
`period(a) ≠ period(b)`: two different periods can still clash.

---

## 7. `timetable.py` — the weekly grid

```python
def build_grid(schedule: list[Section], start="07:00", end="19:00", step=30) -> "pd.DataFrame"
    # index: slot start times "07:00", "07:30", ..., last slot before `end` ("18:30")
    # columns: DAYS (Mon–Sat)
    # cell: "" or "SECTION-ID · Rm ROOM" when a meeting covers that slot
    #   (slot t is covered when meeting.start <= t < meeting.end)
def render_timetable(schedule: list[Section]) -> "matplotlib.figure.Figure"
    # colored blocks per meeting, one color per course; label: id, room, "HH:MM–HH:MM"
def course_colors(codes: list[str]) -> dict[str, str]
    # stable color per course code; reuse everywhere (grid, graph) so colors match
```

---

## 8. `app.py` — Streamlit UI

Layout: sidebar inputs, one status banner, four tabs. Every tab ends with an expander
"Math behind this" containing the definition the tab uses (copy from §0 and the formulas).

**Grading drives two UI rules.** The project guidelines require the demo to "show how each of
the 3 problems/features is addressed", and the prototype is 30% of the grade. So:
- Tab titles name the feature: `Feature 1 · Conflict graph`, `Feature 2 · Timetable`,
  `Feature 3 · Validation`, `Benchmark`. Each tab's first line is a caption naming its
  discrete-structures concepts, e.g. *Sets, relations and functions · Graph theory*,
  *Graph theory · Recursion and algorithms (backtracking)*, *Predicate logic*.
- **Demo scenario loader**: a sidebar selectbox `Demo scenario` with `None` and the five
  scenarios of §9. Choosing one sets the catalog, the courses and the preferred sections, and
  runs the right action, so each scenario is one click during the presentation.

**Sidebar:** catalog file selectbox (files in `data/`), course multiselect, one
"Preferred section" selectbox per chosen course (`Any` + its sections),
buttons **Check my picks** and **Auto-schedule**. Keep the last result in `st.session_state`.

**Check my picks** uses the preferred sections as the picks (a course left on `Any`
→ banner asks the student to pick one for every course). **Auto-schedule** runs
`auto_schedule(courses, preferred)`; if it returns None, also run `find_blocking_set`.

**Banner** — one sentence naming sections, days and times:
| situation | call | text |
|---|---|---|
| schedule found | `st.success` | `Conflict-free schedule found: 4 courses, 4 sections (5 sections tried, 0 backtracks).` |
| manual picks clash | `st.warning` | `1 conflict: CS101-A and CS102-A overlap Mon and Wed 08:30–09:30.` |
| manual picks fine | `st.success` | `No conflicts: your 4 picks fit together.` |
| impossible | `st.error` | `No conflict-free schedule exists. CS101 and PHYS101 can't be taken together: every section of one clashes with every section of the other.` |
| search limit | `st.warning` | `Stopped after 100,000 sections tried. Try fewer courses.` |
For a blocking set of 3+ courses: `... These courses can't all be taken together: A, B, C.`

**Tabs** (in this order on screen: Feature 1, Feature 2, Feature 3, Benchmark):
1. *Feature 2 · Timetable* — conflicting pairs (manual check) or the found schedule, then the
   `render_timetable` figure plus the `build_grid` table; when impossible, the blocking set.
2. *Feature 1 · Conflict graph* — draw `to_networkx(G)` with Matplotlib: node label = section id, node
   color = course color, chosen sections filled, others hollow; time edges solid red,
   same-course edges dashed gray; blocking-set sections with a thick outline. Caption:
   vertices, time edges, same-course edges.
3. *Feature 3 · Validation* — table: Rule · Formula · Result (PASS/FAIL) · Counterexample (ids).
4. *Benchmark* — inputs: sizes, edge probability, seed; button Run; results table from
   `benchmark()`; a line chart of ms vs vertices for both algorithms; plus the worked example
   on the current conflict graph (greedy vs Welsh-Powell colors, χ(G) when ≤ 12 vertices).

Consistency: one color per course everywhere, 24-hour HH:MM times, ids exactly as in the catalog.

---

## 9. Demo scenarios (expected outputs — also in the tests)

| # | Action | Expected |
|---|---|---|
| 1 | Auto-schedule CS101, CS102, MATH101, ENG101 | CS101-A, CS102-B, MATH101-A, ENG101-A · 5 tried, 0 backtracks · order CS101, CS102, MATH101, ENG101 |
| 2 | Check picks CS101-A, CS102-A, MATH101-B, ENG101-B; then Auto-schedule with them preferred | 1 conflict: CS101-A & CS102-A, Mon and Wed 08:30–09:30 · then CS101-A, CS102-B, MATH101-B, ENG101-B |
| 3 | Auto-schedule CS101, PHYS101, ENG101 | None · 6 tried, 3 backtracks · blocking set CS101, PHYS101 (K(2,2)) |
| 4 | Validate | scenario 1: all PASS · broken catalog: instructor and room integrity FAIL on CS102-A & CS102-B, Mon 09:00–10:00 |
| 5 | Color scenario 1's graph | greedy 3 · Welsh-Powell 2 · χ(G) = 2 |
