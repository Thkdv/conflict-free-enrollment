"use client";

import { type ReactNode, useMemo, useRef, useState } from "react";
import { buildConflictGraph, edgeCount, edgeList } from "@/engine/graph";
import type { Section } from "@/engine/models";
import { overlapWindows } from "@/engine/overlap";
import { MAX_NODES } from "@/engine/solver";
import { courseColors } from "@/engine/timetable";
import { type Witness, validate } from "@/engine/validator";
import {
  ANY, CATALOG_FILES, CATALOGS, type Result, SCENARIOS, TABS, type TabId, runAuto, runCheck,
} from "@/lib/enrollment";
import { describeMeetings, describeWindows, joinAnd, plural } from "@/lib/text";
import Benchmark, { type BenchState } from "./Benchmark";
import ConflictGraph from "./ConflictGraph";
import { SlotGrid, WeekView } from "./Timetable";

function MathBox({ children }: { children: ReactNode }) {
  return (
    <details className="mt-8 rounded-xl border border-border bg-surface">
      <summary className="cursor-pointer select-none px-4 py-2.5 text-sm font-medium">Math behind this</summary>
      <div className="space-y-3 border-t border-border px-4 py-4 text-sm leading-relaxed">{children}</div>
    </details>
  );
}

function Banner({ result, blocking }: { result: Result | null; blocking: string[] }) {
  const box = (tone: "ok" | "warn" | "bad" | "info", text: string) => {
    const tones = {
      ok: "bg-ok-soft text-ok border-ok/30",
      warn: "bg-warn-soft text-warn border-warn/30",
      bad: "bg-bad-soft text-bad border-bad/30",
      info: "bg-info-soft text-info border-info/30",
    };
    return <div role="status" className={`rounded-xl border px-4 py-3 text-sm font-medium ${tones[tone]}`}>{text}</div>;
  };
  if (!result) {
    return box("info", "Pick courses, then press Check my picks or Auto-schedule, or choose a demo scenario.");
  }
  switch (result.kind) {
    case "empty":
      return box("info", "Choose at least one course first.");
    case "need_picks":
      return box("info", `To check your picks, choose a preferred section for every course. Still on Any: ${joinAnd(result.missing)}.`);
    case "found": {
      const { schedule, nodes, backtracks } = result.res;
      const n = schedule!.length;
      return box("ok", `Conflict-free schedule found: ${plural(n, "course")}, ${plural(n, "section")} (${plural(nodes, "section")} tried, ${plural(backtracks, "backtrack")}).`);
    }
    case "manual": {
      if (!result.conflicts.length) return box("ok", `No conflicts: your ${result.picks.length} picks fit together.`);
      const parts = result.conflicts.map(([a, b]) => `${a.id} and ${b.id} overlap ${describeWindows(overlapWindows(a, b))}`);
      return box("warn", `${plural(result.conflicts.length, "conflict")}: ${parts.join("; ")}.`);
    }
    case "impossible":
      return blocking.length === 2
        ? box("bad", `No conflict-free schedule exists. ${blocking[0]} and ${blocking[1]} can't be taken together: every section of one clashes with every section of the other.`)
        : box("bad", `No conflict-free schedule exists. These courses can't all be taken together: ${blocking.join(", ")}.`);
    case "limit":
      return box("warn", `Stopped after ${MAX_NODES.toLocaleString("en-US")} sections tried. Try fewer courses.`);
  }
}

function witnessText(witness: Witness[]): string {
  return witness
    .map((w) => (typeof w === "string" ? w : `${w[0].id} & ${w[1].id} (${describeWindows(overlapWindows(w[0], w[1]))})`))
    .join("; ");
}

export default function EnrollmentApp() {
  const [scenarioId, setScenarioId] = useState("none");
  const [catalogFile, setCatalogFile] = useState("offerings.json");
  const [chosen, setChosen] = useState<string[]>([]);
  const [prefs, setPrefs] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [tab, setTab] = useState<TabId>("graph");
  const [bench, setBench] = useState<BenchState | null>(null);

  const catalog = CATALOGS[catalogFile];
  const colors = useMemo(() => courseColors([...catalog.keys()]), [catalog]);
  const courseKey = chosen.filter((c) => catalog.has(c)).join(",");
  const courses = useMemo(() => (courseKey ? courseKey.split(",").map((c) => catalog.get(c)!) : []), [courseKey, catalog]);
  const G = useMemo(() => buildConflictGraph(courses), [courses]);
  const scenario = SCENARIOS.find((s) => s.id === scenarioId);

  const chosenSections: Section[] =
    result?.kind === "found" ? result.res.schedule! : result?.kind === "manual" ? result.picks : [];
  const blocking = result?.kind === "impossible" ? result.blocking : [];

  // On phones the results sit below the input panel: bring them into view after an action.
  const resultsRef = useRef<HTMLElement>(null);
  const showResults = () => {
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  };

  /** The student changed an input by hand: the last result no longer matches it. */
  const touched = () => {
    setResult(null);
    setScenarioId("none");
  };

  const loadScenario = (id: string) => {
    setScenarioId(id);
    const sc = SCENARIOS.find((s) => s.id === id);
    if (!sc) return;
    const cat = CATALOGS[sc.catalog];
    const nextPrefs = Object.fromEntries([...cat.keys()].map((code) => [code, sc.preferred[code] ?? ANY]));
    setCatalogFile(sc.catalog);
    setChosen(sc.courses);
    setPrefs(nextPrefs);
    setResult(sc.action === "check" ? runCheck(cat, sc.courses, nextPrefs) : runAuto(cat, sc.courses, nextPrefs));
    setTab(sc.tab);
    showResults();
  };

  const toggleCourse = (code: string) => {
    setChosen((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
    touched();
  };

  const activeTab = TABS.find((t) => t.id === tab)!;
  const scheduleTable = (sections: readonly Section[]) => (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="data-table">
        <thead>
          <tr><th>Course</th><th className="hidden sm:table-cell">Title</th><th>Section</th><th>Instructor</th><th>Room</th><th>Meetings</th></tr>
        </thead>
        <tbody>
          {sections.map((s) => (
            <tr key={s.id}>
              <td className="whitespace-nowrap">
                <span className="mr-2 inline-block size-2.5 rounded-full align-middle" style={{ background: colors[s.course] }} />
                {s.course}
              </td>
              <td className="hidden sm:table-cell">{catalog.get(s.course)?.title}</td>
              <td className="whitespace-nowrap font-medium">{s.id}</td>
              <td className="whitespace-nowrap">{s.instructor}</td>
              <td>{s.room}</td>
              <td>{describeMeetings(s)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Conflict-Free Course Enrollment</h1>
        <p className="mt-1 text-sm text-muted">
          Final Project in Discrete Structures 1 (S-CSPC212) · Group Boring · BCS23 · Kyle Donaire, Carl Prudencio
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* ---------------- Inputs ---------------- */}
        <aside className="space-y-5 self-start rounded-2xl border border-border bg-surface p-5 lg:sticky lg:top-6">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Demo scenario</span>
            <select value={scenarioId} onChange={(e) => loadScenario(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2">
              <option value="none">None</option>
              {SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          {scenario?.hint && <p className="rounded-lg bg-info-soft px-3 py-2 text-sm text-info">{scenario.hint}</p>}

          <hr className="border-border" />

          <label className="block text-sm">
            <span className="mb-1 block font-medium">Catalog file</span>
            <select value={catalogFile}
              onChange={(e) => {
                const next = CATALOGS[e.target.value];
                setCatalogFile(e.target.value);
                setChosen((prev) => prev.filter((c) => next.has(c)));
                touched();
              }}
              className="w-full rounded-lg border border-border bg-background px-3 py-2">
              {CATALOG_FILES.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>

          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-medium">Courses</legend>
            <div className="space-y-1.5">
              {[...catalog.values()].map((c) => {
                const on = chosen.includes(c.code);
                return (
                  <label key={c.code}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${on ? "border-accent bg-accent-soft" : "border-border bg-background hover:border-muted"}`}>
                    <input type="checkbox" checked={on} onChange={() => toggleCourse(c.code)} className="accent-[var(--accent)]" />
                    <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: colors[c.code] }} />
                    <span className="font-medium">{c.code}</span>
                    <span className="min-w-0 truncate text-muted">{c.title}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {courses.length > 0 && (
            <div className="space-y-2.5">
              {courses.map((c) => (
                <label key={c.code} className="block text-sm">
                  <span className="mb-1 block text-muted">Preferred section · {c.code}</span>
                  <select value={prefs[c.code] ?? ANY}
                    onChange={(e) => {
                      setPrefs((prev) => ({ ...prev, [c.code]: e.target.value }));
                      touched();
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2">
                    <option value={ANY}>{ANY}</option>
                    {c.sections.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}
                  </select>
                </label>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => { setResult(runCheck(catalog, chosen, prefs)); showResults(); }}
              className="whitespace-nowrap rounded-lg border border-border bg-background px-2 py-2 text-sm font-semibold hover:border-muted">
              Check my picks
            </button>
            <button onClick={() => { setResult(runAuto(catalog, chosen, prefs)); showResults(); }}
              className="whitespace-nowrap rounded-lg bg-accent px-2 py-2 text-sm font-semibold text-white hover:opacity-90">
              Auto-schedule
            </button>
          </div>
        </aside>

        {/* ---------------- Results ---------------- */}
        <main ref={resultsRef} className="min-w-0 scroll-mt-4 space-y-5">
          <Banner result={result} blocking={blocking} />

          <div role="tablist" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors ${tab === t.id ? "border-accent text-accent" : "border-transparent text-muted hover:text-foreground"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-xs uppercase tracking-wide text-muted">{activeTab.concepts}</p>

          {/* Feature 1 · Conflict graph */}
          {tab === "graph" && (
            <section>
              {!courses.length ? (
                <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-info">Choose courses to build their conflict graph.</p>
              ) : (
                <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                  <div className="rounded-xl border border-border bg-background p-3">
                    <ConflictGraph G={G} courses={courses} chosen={chosenSections} blocking={blocking} colors={colors} />
                  </div>
                  <div className="space-y-3">
                    <p className="font-semibold">
                      {G.size} vertices · {edgeCount(G, "time")} time edges · {edgeCount(G, "same_course")} same-course edges
                    </p>
                    <p className="text-sm text-muted">
                      Vertices are the sections of the chosen courses. Filled = chosen, hollow = not chosen. A valid
                      schedule is an independent set with one vertex per course.
                    </p>
                    {edgeList(G).some((e) => e.kind === "time") ? (
                      <div className="overflow-x-auto rounded-xl border border-border">
                        <table className="data-table">
                          <thead><tr><th>Section a</th><th>Section b</th><th>Overlap</th></tr></thead>
                          <tbody>
                            {edgeList(G).filter((e) => e.kind === "time").map(({ a, b }) => (
                              <tr key={`${a.id}-${b.id}`}>
                                <td>{a.id}</td><td>{b.id}</td><td>{describeWindows(overlapWindows(a, b))}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-sm text-muted">No time edges: no two chosen courses clash.</p>
                    )}
                  </div>
                </div>
              )}
              <MathBox>
                <p><b>Sets.</b> <i>C</i> courses, <i>S</i> sections, <i>I</i> instructors, <i>R</i> rooms.{" "}
                  <b>Functions on <i>S</i>.</b> course: <i>S</i> → <i>C</i>, instructor: <i>S</i> → <i>I</i>,
                  room: <i>S</i> → <i>R</i>, and each section&apos;s set of weekly meetings.</p>
                <p><b>The conflict relation</b> <i>K</i> ⊆ <i>S</i> × <i>S</i>:</p>
                <p className="formula rounded-lg bg-background px-3 py-2">
                  (a, b) ∈ K ⇔ a ≠ b ∧ ∃m ∈ a, n ∈ b: m.day = n.day ∧ m.start &lt; n.end ∧ n.start &lt; m.end
                </p>
                <p><i>K</i> is <b>symmetric</b> and <b>irreflexive</b>. The strict &lt; means back-to-back classes (one
                  ends 11:30, the next starts 11:30) do not conflict.</p>
                <p><b>The conflict graph</b> <i>G</i> for the chosen courses <i>C′</i>: vertices are their sections.
                  <i> Time edges</i> join pairs in <i>K</i> from different courses. <i>Same-course edges</i> join every
                  two sections of one course, so each course is a <b>clique</b>.</p>
                <p>A valid schedule is exactly an <b>independent set of size <i>k</i> = |<i>C′</i>|</b>: the cliques allow
                  at most one section per course, and size <i>k</i> forces exactly one.</p>
              </MathBox>
            </section>
          )}

          {/* Feature 2 · Timetable */}
          {tab === "timetable" && (
            <section className="space-y-4">
              {result?.kind === "manual" && (
                <>
                  {result.conflicts.length > 0 && (
                    <>
                      <h3 className="text-lg font-semibold">Conflicting pairs</h3>
                      <div className="overflow-x-auto rounded-xl border border-border">
                        <table className="data-table">
                          <thead><tr><th>Section a</th><th>Section b</th><th>Overlap</th></tr></thead>
                          <tbody>
                            {result.conflicts.map(([a, b]) => (
                              <tr key={`${a.id}-${b.id}`}><td>{a.id}</td><td>{b.id}</td><td>{describeWindows(overlapWindows(a, b))}</td></tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                  <h3 className="text-lg font-semibold">Your picks</h3>
                  {scheduleTable(result.picks)}
                  <WeekView schedule={result.picks} colors={colors} />
                  <SlotGrid schedule={result.picks} />
                </>
              )}
              {result?.kind === "found" && (
                <>
                  <h3 className="text-lg font-semibold">Conflict-free schedule</h3>
                  <p className="text-sm text-muted">
                    Search order (Welsh-Powell, most conflicts first): {result.res.order.join(" → ")} ·{" "}
                    {plural(result.res.nodes, "section")} tried · {plural(result.res.backtracks, "backtrack")}
                  </p>
                  {scheduleTable(result.res.schedule!)}
                  <WeekView schedule={result.res.schedule!} colors={colors} />
                  <SlotGrid schedule={result.res.schedule!} />
                </>
              )}
              {result?.kind === "impossible" && (
                <>
                  <h3 className="text-lg font-semibold">No schedule exists</h3>
                  <p className="text-sm text-muted">
                    Search order: {result.res.order.join(" → ")} · {plural(result.res.nodes, "section")} tried ·{" "}
                    {plural(result.res.backtracks, "backtrack")}: every branch of the search tree was pruned.
                  </p>
                  <p className="text-sm">
                    <b>Minimal blocking set:</b> {blocking.join(", ")}. These courses cannot be combined, and removing
                    any one of them makes the rest schedulable.
                  </p>
                  {blocking.length === 2 && (() => {
                    const A = catalog.get(blocking[0])!;
                    const B = catalog.get(blocking[1])!;
                    return (
                      <>
                        <p className="text-sm">
                          Between {A.code} and {B.code} the time edges form the complete bipartite graph{" "}
                          <b>K({A.sections.length}, {B.sections.length})</b>: every section of one clashes with every
                          section of the other.
                        </p>
                        <div className="overflow-x-auto rounded-xl border border-border">
                          <table className="data-table">
                            <thead><tr><th />{B.sections.map((b) => <th key={b.id}>{b.id}</th>)}</tr></thead>
                            <tbody>
                              {A.sections.map((a) => (
                                <tr key={a.id}>
                                  <td className="whitespace-nowrap font-medium">{a.id}</td>
                                  {B.sections.map((b) => <td key={b.id}>{describeWindows(overlapWindows(a, b)) || "—"}</td>)}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    );
                  })()}
                </>
              )}
              {result?.kind === "limit" && (
                <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">The search was stopped before it finished. Try fewer courses.</p>
              )}
              {(!result || result.kind === "empty" || result.kind === "need_picks") && (
                <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-info">Press Check my picks or Auto-schedule to see a timetable.</p>
              )}
              <MathBox>
                <p><b>Search: recursive backtracking with Welsh-Powell ordering and pruning.</b> Courses are ordered
                  Welsh-Powell style at the course level: most time conflicts first, then fewer sections, then course
                  code. Then:</p>
                <pre className="overflow-x-auto rounded-lg bg-background px-3 py-2 font-mono text-xs leading-relaxed">{`bt(i, picked):
    if i == k: return picked                  # base case: one section per course
    for s in sections of course i (preferred first):
        if no p in picked overlaps s:         # pruning
            r = bt(i + 1, picked + [s])       # recursive case
            if r is not None: return r
    return None                               # backtrack`}</pre>
                <p><b>Impossibility proof: minimal blocking set.</b> When the search fails, the system removes courses
                  one at a time while the rest stays unsatisfiable. What remains is a minimal set <i>B</i> of courses that
                  cannot be combined:</p>
                <p className="formula rounded-lg bg-background px-3 py-2">schedule(B) = ∅ ∧ ∀c ∈ B: schedule(B − {"{c}"}) ≠ ∅</p>
                <p>For two courses this appears in <i>G</i> as a complete bipartite subgraph K(m, n).</p>
              </MathBox>
            </section>
          )}

          {/* Feature 3 · Validation */}
          {tab === "validation" && (
            <section className="space-y-4">
              {result && (result.kind === "found" || result.kind === "manual" || result.kind === "impossible") ? (
                <>
                  {result.kind === "impossible" && (
                    <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-info">No schedule exists, so only the two catalog rules are checked.</p>
                  )}
                  <p className="text-sm">
                    <b>E</b> = {"{"}{chosenSections.map((s) => s.id).join(", ")}{"}"} · <b>C′</b> = {"{"}
                    {courses.map((c) => c.code).join(", ")}{"}"} · catalog: <code className="font-mono text-xs">{catalogFile}</code>
                  </p>
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="data-table">
                      <thead><tr><th>Rule</th><th>Formula</th><th>Result</th><th>Counterexample</th></tr></thead>
                      <tbody>
                        {validate(chosenSections, courses.map((c) => c.code), catalog)
                          .slice(result.kind === "impossible" ? 2 : 0)
                          .map((r) => (
                            <tr key={r.rule}>
                              <td className="whitespace-nowrap font-medium">{r.rule}</td>
                              <td className="formula whitespace-nowrap">{r.formula}</td>
                              <td className={`font-bold ${r.passed ? "text-ok" : "text-bad"}`}>{r.passed ? "PASS" : "FAIL"}</td>
                              <td>{witnessText(r.witness)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-info">Press Check my picks or Auto-schedule, then the schedule is checked here.</p>
              )}
              <MathBox>
                <p><i>E</i> is the student&apos;s set of sections and <i>C′</i> the chosen courses.</p>
                <ul className="formula space-y-1.5 rounded-lg bg-background px-3 py-2">
                  <li>No student clash: ∀a ∀b (a ∈ E ∧ b ∈ E ∧ a ≠ b → ¬Overlap(a, b))</li>
                  <li>One section per course: ∀x ∈ C′ ∃!s (s ∈ E ∧ course(s) = x)</li>
                  <li>Instructor integrity: ∀a ∀b (a ≠ b ∧ instructor(a) = instructor(b) → ¬Overlap(a, b))</li>
                  <li>Room integrity: ∀a ∀b (a ≠ b ∧ room(a) = room(b) → ¬Overlap(a, b))</li>
                </ul>
                <p>A ∀ rule is false as soon as one counterexample exists; the table lists all of them. The integrity
                  rules run on every section of the catalog. They use ¬Overlap, not &ldquo;different periods&rdquo;: two
                  different periods can still clash (08:00–09:30 vs 08:30–10:00).</p>
              </MathBox>
            </section>
          )}

          {/* Benchmark */}
          {tab === "benchmark" && (
            <section>
              <Benchmark G={G} bench={bench} setBench={setBench} />
              <MathBox>
                <p>A <b>coloring</b> is f: V → {"{"}0, 1, 2, …{"}"} with f(u) ≠ f(v) for every edge {"{"}u, v{"}"}. Colors are
                  periods: same color, same period, no clash.</p>
                <p><b>Greedy.</b> Visit vertices in a fixed order; give each the smallest color not used by an
                  already-colored neighbor. O(V + E). It never needs more than Δ(G) + 1 colors.</p>
                <p><b>Welsh-Powell.</b> Sort vertices by degree, highest first. For k = 0, 1, 2, … walk the sorted list
                  and give k to every uncolored vertex with no neighbor already colored k.</p>
                <p><b>Chromatic number</b> χ(G): the fewest colors any valid coloring can use, found exactly by
                  backtracking on k = 1, 2, … (exponential, so only for small graphs). On the four-course demo graph
                  greedy uses 3 colors, Welsh-Powell 2, and χ(G) = 2.</p>
              </MathBox>
            </section>
          )}
        </main>
      </div>

      <footer className="mt-12 border-t border-border pt-5 text-xs text-muted">
        Every algorithm (overlap, conflict graph, backtracking, blocking set, greedy and Welsh-Powell coloring, χ(G),
        validation) is hand-written in TypeScript and runs in your browser. No server, no graph library.
      </footer>
    </div>
  );
}
