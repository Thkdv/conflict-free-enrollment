# Conflict-Free Course Enrollment — project rules

A Discrete Structures final project (Group Boring, BCS23: Kyle Donaire, Carl Prudencio).
A student picks courses from a fixed catalog; the app finds a conflict-free set of sections
or proves none exists, validates the result with predicate-logic rules, and benchmarks
greedy vs. Welsh-Powell graph coloring.

Stack: Python 3.10+, Streamlit, NetworkX (drawing only), Matplotlib, pandas, pytest.

## Read these first
- `SPEC.md` — the contract for every module: exact names, signatures, return shapes, math.
- `BUILD_PLAN.md` — the order we build in. Work on one step at a time.
- `tests/` — acceptance tests. They define "done".

## Rules (do not break)
1. **Write the algorithms by hand.** Overlap, graph building, degree, independent-set check,
   backtracking, Welsh-Powell, greedy coloring, chromatic number and the validator rules are
   the graded discrete-structures work. Do NOT call NetworkX (or any library) for them.
   NetworkX is allowed only in `graph.to_networkx()` and in `app.py` for drawing.
2. **Never edit files in `tests/` to make them pass.** If a test looks wrong, stop and explain
   why instead of changing it. Adding new tests is fine.
3. **Traceability.** Every function that implements a definition from SPEC.md has a docstring
   whose first line is the formal statement (e.g. `(a, b) ∈ K ⇔ ...`). Keep the math symbols.
4. **Engine modules never import Streamlit.** Dependencies flow one way:
   `models → overlap → graph → solver, validator → timetable → app`.
   A module never imports one to its right.
5. **Determinism.** No randomness except in `random_graph(..., seed)`. Iterate in catalog
   order; use stable sorts. The tests depend on exact orders and counts.
6. Keep it simple: frozen dataclasses, plain functions, type hints. No extra frameworks.

## Commands
```bash
pip install -r requirements.txt
pytest -q                       # all tests
pytest -q tests/test_solver.py  # one module
streamlit run app.py            # the app
```

After finishing any module, run its test file and then the whole suite.
