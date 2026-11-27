# Conflict-Free Course Enrollment

**Live app: https://thkdv.github.io/conflict-free-enrollment/**

Final Project in Discrete Structures 1 (S-CSPC212) · Group Boring · BCS23 · Kyle Donaire, Carl Prudencio

A student picks courses from a fixed catalog. The app either finds a conflict-free set of sections
or proves that none exists, checks the result against predicate-logic rules, and benchmarks greedy
against Welsh-Powell graph coloring.

| Feature | What it shows | Discrete-structures concepts |
| --- | --- | --- |
| 1 · Conflict graph | Sections as vertices; time edges (pairs in the relation *K*) and same-course edges | Sets, relations and functions · Graph theory |
| 2 · Timetable | Recursive backtracking finds an independent set of size *k* = \|*C′*\|, or a minimal blocking set proves it is impossible | Graph theory · Recursion and algorithms |
| 3 · Validation | Four ∀-rules checked with every counterexample listed | Predicate logic |
| Benchmark | Greedy vs Welsh-Powell coloring on random graphs, exact χ(G) for small graphs | Graph theory · Algorithms |

Every algorithm is written by hand. No graph library is used.

## Two implementations

| Folder | Stack | Run it |
| --- | --- | --- |
| [`web/`](web) | Next.js 16 + React 19 + TypeScript, static export on GitHub Pages | `cd web` → `npm install` → `npm run dev` → http://localhost:3000 |
| repository root | Python + Streamlit (the original prototype) | `pip install -r requirements.txt` → `streamlit run app.py` |

Both follow the same contract, [`SPEC.md`](SPEC.md). Each has its own acceptance tests.
- **Web:** `web/tests/`, run with `npm test`. These are ported one-to-one from the Python tests.
- **Python:** `tests/`, run with `pytest -q`.

The web version's seeded random generator reproduces Python's `random.Random`. So the benchmark
builds exactly the same graphs in both versions.

```
web/src/engine/     models · overlap · graph · solver · validator · timetable (+ random)
web/src/components/ the React UI: conflict graph, timetable, benchmark
web/tests/          the acceptance tests
```

## Demo scenarios

Pick one from **Demo scenario** in the app. Each runs in one click.

| # | Action | Expected |
| --- | --- | --- |
| 1 | Auto-schedule CS101, CS102, MATH101, ENG101 | CS101-A, CS102-B, MATH101-A, ENG101-A · 5 tried, 0 backtracks |
| 2 | Check picks CS101-A, CS102-A, MATH101-B, ENG101-B, then Auto-schedule | 1 conflict (Mon and Wed 08:30–09:30), then only CS102 changes |
| 3 | Auto-schedule CS101, PHYS101, ENG101 | Impossible · 6 tried, 3 backtracks · blocking set CS101, PHYS101 = K(2, 2) |
| 4 | Validate on the broken catalog | Instructor and room integrity FAIL on CS102-A & CS102-B |
| 5 | Color scenario 1's graph | Greedy 3 · Welsh-Powell 2 · χ(G) = 2 |
| 6 | STEM Grade 11 sample: auto-schedule six senior high school subjects | GENBIO1-A, GENMATH-A, EARTHSCI-B, KOMPAN-A, ORALCOM-B, PRECAL-A · 8 tried, 0 backtracks |

Scenario 6 uses `stem_grade11.json`, a sample Grade 11 STEM load from the K to 12 strand. The
subjects are real; the times, teachers and rooms are made up for the demo. It shows where the
project is headed: digital, conflict-free enrollment for public senior high schools.

## Deployment

Pushing to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). It runs
the tests, builds the static site, and publishes it to GitHub Pages.

`STARTER_KIT.md`, `BUILD_PLAN.md` and `CLAUDE.md` are the original build guide and project rules.
