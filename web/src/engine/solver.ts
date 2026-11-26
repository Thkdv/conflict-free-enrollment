/**
 * Search, impossibility proof and coloring [paper §3.4].
 *
 * Student side: find an independent set of size k = |C′| in the conflict graph by recursive
 * backtracking with Welsh-Powell ordering and pruning, or prove none exists with a minimal
 * blocking set of courses.
 *
 * Registrar side: vertex coloring of G (colors = periods), greedy vs Welsh-Powell, with the
 * exact chromatic number χ(G) for small graphs.
 */
import { buildConflictGraph, courseDegree } from "./graph";
import type { Course, Section } from "./models";
import { conflictPairs, overlap } from "./overlap";
import { PyRandom } from "./random";

export const MAX_NODES = 100_000;

export class SearchLimit extends Error {
  constructor(maxNodes: number) {
    super(`Stopped after ${maxNodes.toLocaleString("en-US")} sections tried.`);
    this.name = "SearchLimit";
  }
}

export interface ScheduleResult {
  schedule: Section[] | null; // one section per course, in search order; null = impossible
  nodes: number; // sections tried (each candidate considered counts 1)
  backtracks: number; // times a course ran out of candidates and returned null
  order: string[]; // course codes in the order searched
}

// ---------------------------------------------------------------------------
// Student side: manual check, backtracking, minimal blocking set
// ---------------------------------------------------------------------------

/** K ∩ (P × P) for the student's picks P: every clashing pair, each once (i < j). */
export function checkManual(picks: readonly Section[]): [Section, Section][] {
  return conflictPairs(picks);
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Welsh-Powell ordering on courses: sort by deg_time(c) ↓, then |sections(c)| ↑, then code ↑.
 *
 * The most-constrained course goes first, so dead ends are found near the root of the search
 * tree, where pruning saves the most work. The sort is stable and the key has no ties left
 * after the code, so the order never depends on the order the courses were given in.
 */
export function orderCourses(courses: readonly Course[]): Course[] {
  const G = buildConflictGraph(courses);
  const deg = new Map(courses.map((c) => [c.code, courseDegree(G, c)]));
  return [...courses].sort(
    (a, b) =>
      deg.get(b.code)! - deg.get(a.code)! ||
      a.sections.length - b.sections.length ||
      compareText(a.code, b.code),
  );
}

/**
 * Find E ⊆ V with |E| = k = |C′| and E independent in G, by recursive backtracking.
 *
 * bt(i, picked) returns an extension of `picked` covering courses order[i:], or null.
 * Each candidate s is checked against the sections already picked (pruning): if some
 * p ∈ picked has (p, s) ∈ K, the whole subtree under s is skipped.
 */
export function autoSchedule(
  courses: readonly Course[],
  preferred: Record<string, string> = {},
  maxNodes: number = MAX_NODES,
): ScheduleResult {
  const order = orderCourses(courses);
  let nodes = 0;
  let backtracks = 0;

  const candidates = (course: Course): Section[] => {
    const sections = [...course.sections];
    const idx = sections.findIndex((s) => s.id === preferred[course.code]);
    if (idx > 0) sections.unshift(...sections.splice(idx, 1)); // preferred section first
    return sections;
  };

  const bt = (i: number, picked: Section[]): Section[] | null => {
    if (i === order.length) return picked; // base case: one section per course, no clashes
    for (const s of candidates(order[i])) {
      nodes += 1;
      if (nodes > maxNodes) throw new SearchLimit(maxNodes);
      if (!picked.some((p) => overlap(p, s))) {
        const result = bt(i + 1, [...picked, s]); // recursive case
        if (result !== null) return result;
      }
    }
    backtracks += 1; // this course ran out of candidates
    return null;
  };

  const schedule = bt(0, []);
  return { schedule, nodes, backtracks, order: order.map((c) => c.code) };
}

/**
 * B ⊆ C′ with autoSchedule(B) = null and ∀c ∈ B: autoSchedule(B − {c}) ≠ null.
 *
 * Deletion filter: drop a course whenever the rest is still unsatisfiable. What remains is a
 * minimal set of courses that cannot be combined. Only call it when autoSchedule(courses)
 * found no schedule.
 */
export function findBlockingSet(courses: readonly Course[]): string[] {
  const byCode = new Map(courses.map((c) => [c.code, c]));
  let core = courses.map((c) => c.code);
  for (const code of [...core]) {
    const rest = core.filter((x) => x !== code).map((x) => byCode.get(x)!);
    if (autoSchedule(rest).schedule === null) core = core.filter((x) => x !== code);
  }
  return core;
}

// ---------------------------------------------------------------------------
// Registrar side: vertex coloring (colors = periods).
// Works on any adjacency map: a conflict graph (Map of Maps) or a random int graph (Map of Sets).
// ---------------------------------------------------------------------------

export type Adjacency<V> = Map<V, Map<V, unknown> | Set<V> | readonly V[]>;
export type Coloring<V> = Map<V, number>;

function neighborSets<V>(G: Adjacency<V>): Map<V, Set<V>> {
  const adj = new Map<V, Set<V>>();
  for (const [v, nb] of G) adj.set(v, new Set(nb instanceof Map ? nb.keys() : nb));
  return adj;
}

/** f(v) = min{c ∈ ℕ : ∀u ∈ N(v) already colored, f(u) ≠ c}, visiting v in `order`.  O(V + E) */
export function greedyColor<V>(G: Adjacency<V>, order?: readonly V[]): Coloring<V> {
  const adj = neighborSets(G);
  const colors: Coloring<V> = new Map();
  for (const v of order ?? [...G.keys()]) {
    const used = new Set<number>();
    for (const u of adj.get(v) ?? []) if (colors.has(u)) used.add(colors.get(u)!);
    let c = 0;
    while (used.has(c)) c += 1;
    colors.set(v, c);
  }
  return colors;
}

/** Sort V by deg(v) ↓ (stable); for k = 0, 1, 2, …: f(v) = k for each uncolored v with no u ∈ N(v) where f(u) = k. */
export function welshPowell<V>(G: Adjacency<V>): Coloring<V> {
  const adj = neighborSets(G);
  const ordered = [...G.keys()].sort((a, b) => adj.get(b)!.size - adj.get(a)!.size); // stable
  const colors: Coloring<V> = new Map();
  for (let k = 0; colors.size < ordered.length; k++) {
    for (const v of ordered) {
      if (colors.has(v)) continue;
      let free = true;
      for (const u of adj.get(v)!) {
        if (colors.get(u) === k) {
          free = false;
          break;
        }
      }
      if (free) colors.set(v, k);
    }
  }
  return colors;
}

/** χ(G) = min{k : ∃f: V → {0, …, k−1} with ∀{u, v} ∈ E: f(u) ≠ f(v)}, by backtracking on k = 1, 2, … */
export function chromaticNumber<V>(G: Adjacency<V>, limit = 12): number {
  if (G.size > limit) {
    throw new RangeError(`chromaticNumber is exact and exponential; ${G.size} vertices is over the limit of ${limit}.`);
  }
  if (G.size === 0) return 0;
  const adj = neighborSets(G);
  const vertices = [...G.keys()].sort((a, b) => adj.get(b)!.size - adj.get(a)!.size); // high degree first

  const colorable = (k: number): boolean => {
    const colors = new Map<V, number>();
    const bt = (i: number): boolean => {
      if (i === vertices.length) return true;
      const v = vertices[i];
      for (let c = 0; c < k; c++) {
        let ok = true;
        for (const u of adj.get(v)!) {
          if (colors.get(u) === c) {
            ok = false;
            break;
          }
        }
        if (ok) {
          colors.set(v, c);
          if (bt(i + 1)) return true;
          colors.delete(v);
        }
      }
      return false;
    };
    return bt(0);
  };

  let k = 1;
  while (!colorable(k)) k += 1;
  return k;
}

/** ∀v ∈ V: v ∈ dom(f)  ∧  ∀{u, v} ∈ E: f(u) ≠ f(v) */
export function isValidColoring<V>(G: Adjacency<V>, colors: Coloring<V>): boolean {
  for (const v of G.keys()) if (!colors.has(v)) return false;
  for (const [u, nb] of neighborSets(G)) {
    for (const v of nb) if (colors.get(u) === colors.get(v)) return false;
  }
  return true;
}

/** |f(V)| = |{f(v) : v ∈ V}|, the number of distinct colors used. */
export function numColors<V>(colors: Coloring<V>): number {
  return new Set(colors.values()).size;
}

/** G(n, p): V = {0, …, n−1}; each pair {u, v} is an edge independently with probability p (seeded). */
export function randomGraph(n: number, p: number, seed: number): Map<number, Set<number>> {
  const rng = new PyRandom(seed);
  const G = new Map<number, Set<number>>();
  for (let v = 0; v < n; v++) G.set(v, new Set());
  for (let u = 0; u < n; u++) {
    for (let v = u + 1; v < n; v++) {
      if (rng.random() < p) {
        G.get(u)!.add(v);
        G.get(v)!.add(u);
      }
    }
  }
  return G;
}

export interface BenchmarkRow {
  vertices: number;
  edges: number;
  greedy_colors: number;
  welsh_powell_colors: number;
  greedy_ms: number;
  welsh_powell_ms: number;
  chromatic: number | null;
}

/**
 * Median time of one call, in ms. Browsers round performance.now() to about 0.1 ms, so each sample
 * repeats the call until at least 3 ms have passed and divides by the number of calls.
 */
function medianMs(fn: () => unknown, repeats: number): number {
  const times: number[] = [];
  for (let r = 0; r < repeats; r++) {
    let calls = 0;
    const t0 = performance.now();
    let elapsed = 0;
    do {
      fn();
      calls += 1;
      elapsed = performance.now() - t0;
    } while (elapsed < 3);
    times.push(elapsed / calls);
  }
  times.sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  return times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
}

/** Greedy vs Welsh-Powell on G(n, p) for each n: colors used and median run time in ms. */
export function benchmark(
  sizes: readonly number[] = [10, 50, 100, 200],
  p = 0.3,
  seed = 0,
  repeats = 5,
): BenchmarkRow[] {
  return sizes.map((n) => {
    const G = randomGraph(n, p, seed);
    let degreeSum = 0;
    for (const nb of G.values()) degreeSum += nb.size;
    return {
      vertices: n,
      edges: degreeSum / 2,
      greedy_colors: numColors(greedyColor(G)),
      welsh_powell_colors: numColors(welshPowell(G)),
      greedy_ms: medianMs(() => greedyColor(G), repeats),
      welsh_powell_ms: medianMs(() => welshPowell(G), repeats),
      chromatic: n <= 12 ? chromaticNumber(G) : null,
    };
  });
}
