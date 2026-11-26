# BUILD PLAN — step-by-step prompts for Claude Code

Do the steps in order, one per prompt. Each step ends with a test command; don't start the
next step until it passes. Paste the prompt text (the indented block) into Claude Code.

If Claude Code ever proposes changing a file in `tests/`, answer: **"No, don't edit the
tests. Explain which part of SPEC.md the test checks and fix the code instead."**

---

## Step 0 — Set up (you, not Claude Code)

```bash
cd enrollment            # this kit's folder
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
git init && git add . && git commit -m "Starter kit"
claude                           # start Claude Code in this folder
```
Claude Code reads `CLAUDE.md` automatically. Commit after every step that passes
(`git add . && git commit -m "Step N"`) so you can always roll back.

---

## Step 1 — models.py and overlap.py

    Read CLAUDE.md and SPEC.md sections 0–3. Implement models.py and overlap.py exactly as
    specified: the frozen dataclasses, parse_time, format_time, load_catalog with all the
    CatalogError checks, all_sections, meetings_overlap, overlap, overlap_windows and
    conflict_pairs. Put the formal statement in each docstring. Then run
    pytest -q tests/test_models.py tests/test_overlap.py and fix until green.

✅ `pytest -q tests/test_models.py tests/test_overlap.py`

**Check yourself:** why is CS101-B (ends 11:30) vs ENG101-B (starts 11:30) not a conflict?
(Strict `<`.) You'll be asked this in the defense.

---

## Step 2 — graph.py

    Implement graph.py from SPEC.md section 4: build_conflict_graph with both time edges and
    same-course edges, degree, course_degree (time edges only), edge_count, is_independent_set
    and to_networkx (drawing only). Vertex insertion order must follow the spec. Run
    pytest -q tests/test_graph.py.

✅ `pytest -q tests/test_graph.py`

**Check yourself:** why do same-course edges plus "size k" guarantee one section per course?

---

## Step 3 — solver.py: search and impossibility

    Implement the first half of solver.py from SPEC.md section 5: MAX_NODES, SearchLimit,
    ScheduleResult, check_manual, order_courses (Welsh-Powell ordering by course degree with
    the exact tie-breaks), auto_schedule (follow the pseudocode exactly so the node and
    backtrack counts match), and find_blocking_set. Do not use NetworkX. Run
    pytest -q tests/test_solver.py.

✅ `pytest -q tests/test_solver.py`

**Check yourself:** trace Scenario 3 by hand on paper (6 nodes, 3 backtracks). It's a good
slide.

---

## Step 4 — solver.py: coloring benchmark

    Implement the coloring part of solver.py from SPEC.md section 5: greedy_color,
    welsh_powell, chromatic_number, is_valid_coloring, num_colors, random_graph and benchmark.
    Write them by hand; NetworkX is not allowed here. Run pytest -q tests/test_coloring.py.

✅ `pytest -q tests/test_coloring.py`

---

## Step 5 — validator.py (Carl)

Carl can do this step himself in Claude Code, or you run it and he reviews.

    Implement validator.py from SPEC.md section 6: the RuleResult dataclass and the four rule
    functions plus validate(). Use the exact rule names and formula strings from the table,
    put each formula in the function's docstring, and return every counterexample as the
    witness. The integrity rules use ¬Overlap, not period inequality. Run
    pytest -q tests/test_validator.py.

✅ `pytest -q tests/test_validator.py`

---

## Step 6 — timetable.py

    Implement timetable.py from SPEC.md section 7: build_grid (pandas DataFrame, 30-minute
    slots 07:00–18:30, Mon–Sat), course_colors (stable colors per course) and
    render_timetable (Matplotlib figure, colored blocks labeled with id, room and time).
    Run pytest -q tests/test_timetable.py, then the whole suite with pytest -q.

✅ `pytest -q` — everything green before the UI.

---

## Step 7 — app.py

    Build app.py from SPEC.md section 8: sidebar with the Demo scenario loader, status banner
    with the exact sentence patterns, and the four feature-labeled tabs (Feature 1 · Conflict
    graph, Feature 2 · Timetable, Feature 3 · Validation, Benchmark), each opening with its
    concepts caption and ending with a "Math behind this" expander. Use session_state to keep the last result. Engine logic
    stays in the engine modules; app.py only calls them and draws. Then tell me how to run it.

Run `streamlit run app.py` and click through all five scenarios in SPEC.md §9. For each one,
the banner, timetable, graph and validation tab should match the table. If something is
off, paste the screen description into Claude Code:

    In Scenario N I expected <X> but the app shows <Y>. Find the cause and fix it.

---

## Step 8 — Benchmark numbers and screenshots for the paper

    Run benchmark() with sizes 10, 50, 100, 200, p=0.3, seed=0, repeats=5 and print the
    results as a markdown table. Also print greedy vs Welsh-Powell colors and χ(G) for the
    Scenario 1 conflict graph.

Copy the table into the paper's Results/Findings section. Take screenshots of each scenario
in the app, at least one per feature tab; the paper's Prototype Design section has to discuss
them, and the slides need them too.

---

## Step 9 — Final check before the defense

    Review the codebase against CLAUDE.md: list any place an algorithm uses NetworkX, any
    engine module importing Streamlit, and any math function missing its formal docstring.
    Don't change anything yet, just report.

Fix what it finds, run `pytest -q` one last time, commit.

---

## If you're short on time

Priority order: Steps 1–3 and 5 (the discrete-structures core) → Step 7 with only the
Timetable and Validation tabs → graph tab → benchmark tab. A working core with three tabs
beats a half-working app with four.
