# Conflict-Free Course Enrollment — starter kit

Group Boring · BCS23 · Kyle Donaire, Carl Prudencio

## What's in here

| File | What it's for |
|---|---|
| `CLAUDE.md` | Rules Claude Code follows on every prompt (loaded automatically) |
| `SPEC.md` | The full contract: every module, function, signature and expected output |
| `BUILD_PLAN.md` | Step-by-step prompts to paste into Claude Code, with a test after each |
| `data/offerings.json` | Sample catalog built for the five demo scenarios |
| `data/broken_offerings.json` | Same catalog with an instructor/room clash, for the validator demo |
| `tests/` | Acceptance tests, one file per module. All green = engine done |
| `requirements.txt`, `pytest.ini` | Dependencies and test config |

Start with `BUILD_PLAN.md`, Step 0.

## How the build maps to the grading

| Criterion (weight) | What covers it |
|---|---|
| Prototype design and functionality (30%) | The app: one feature per tab, one-click demo scenarios, all five scenarios working |
| Application of discrete structures (25%) | Needs ≥ 3 concepts; this covers all four listed: sets/relations/functions (models, overlap), graph theory (graph, coloring), recursion and algorithms (recursive backtracking, Welsh-Powell), predicate logic (validator) |
| Relevance of topic (15%) | The 4⁶ = 4,096 combinations argument in the Introduction |
| Research and documentation (15%) | Paper sections below, RRL from Research Day, ≥ 3 references |
| Presentation (10%) | 10–15 min; slides: background, problems, concepts, prototype, results |
| Completion (5%) | Everything below submitted on time |

Say "recursion" out loud in the defense: `auto_schedule`'s backtracking is a recursive
function, and recursion is one of the four concepts the guidelines name.

### Paper checklist (short bond, Arial Narrow 12)
- [ ] Title page: title, "Final Project in Discrete Structures 1" (S-CSPC212), Group Boring,
      Kyle Donaire and Carl Prudencio, BCS23, teacher, date of submission
- [ ] Introduction: background and problem statement
- [ ] Research objectives: the three features
- [ ] Related works: the Research Day RRL
- [ ] Research methodology: the concepts applied (SPEC §0 plus the formulas)
- [ ] Prototype design: diagrams and app screenshots, each discussed
- [ ] Results/findings: the five scenarios and the benchmark table
- [ ] Conclusion and recommendations: the syllabus scanner fits here as a future improvement
- [ ] References: at least 3 (the RRL has 6)

### Prototype demo
- [ ] Each of the three features shown on its own tab, with a scenario that exercises it
- [ ] Scenario 3 (impossible) and Scenario 4 (broken catalog), because failures show the math best

## Fixes to make in the paper

The draft (Donaire_ConflictFreeCourseEnrollment_Draft.pdf) still has these. The code in this
kit follows the corrected versions, so the paper should match it before submission.

1. **§2 Objectives numbering** starts at 5 and runs to 12. Renumber 1–8.
2. **§2 Objective 9 and §3.2 "Clique" bullet.** A clique of sections does not prove
   impossibility; a student could pick sections outside it. Replace with: *"Minimal blocking
   set. When backtracking exhausts the search, the system removes courses one at a time while
   the remaining set stays unsatisfiable. The result is a minimal set of courses that cannot be
   combined; for two courses this appears in G as a complete bipartite subgraph K(m, n)."*
3. **§3.2 graph definition.** Add same-course edges: *"Sections of the same course are pairwise
   adjacent (each course forms a clique), so a valid schedule is an independent set of size
   k = |C′|."* The cliques are still in the paper, just in the right role.
4. **§3.3 Instructor and Room integrity.** Change `period(a) ≠ period(b)` to `¬Overlap(a, b)`.
   Different periods can still clash (08:00–09:30 vs 08:30–10:00).
5. **§4 Feature 2.** "backtracking with constraint propagation" → "backtracking with
   Welsh-Powell ordering and pruning". The solver checks each candidate against the sections
   already picked; it doesn't propagate constraints ahead.
6. **§6 Technology stack.** NetworkX is used for drawing the graph only. Drop "topological
   analysis, and clique detection"; those are hand-written (that's the discrete-structures work).
7. **§3.4.** You can state Welsh-Powell ordering is applied at the course level: courses are
   sorted by how many time conflicts their sections have, highest first.
