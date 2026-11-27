/** Catalogs, demo scenarios and the two student actions, shared by the UI. */
import brokenData from "@/data/broken_offerings.json";
import offeringsData from "@/data/offerings.json";
import stemData from "@/data/stem_grade11.json";
import { type Catalog, type Section, parseCatalog } from "@/engine/models";
import { type ScheduleResult, SearchLimit, autoSchedule, checkManual, findBlockingSet } from "@/engine/solver";

export const CATALOGS: Record<string, Catalog> = {
  "offerings.json": parseCatalog(offeringsData),
  "broken_offerings.json": parseCatalog(brokenData),
  // A sample Grade 11 STEM load from the K to 12 strand; times, teachers and rooms are made up.
  "stem_grade11.json": parseCatalog(stemData),
};
export const CATALOG_FILES = Object.keys(CATALOGS);

export const ANY = "Any";

export type TabId = "graph" | "timetable" | "validation" | "benchmark";
export const TABS: { id: TabId; label: string; concepts: string }[] = [
  { id: "graph", label: "Feature 1 · Conflict graph", concepts: "Sets, relations and functions · Graph theory" },
  { id: "timetable", label: "Feature 2 · Timetable", concepts: "Graph theory · Recursion and algorithms (backtracking)" },
  { id: "validation", label: "Feature 3 · Validation", concepts: "Predicate logic" },
  { id: "benchmark", label: "Benchmark", concepts: "Graph theory · Recursion and algorithms (coloring)" },
];

export interface Scenario {
  id: string;
  label: string;
  catalog: string;
  courses: string[];
  preferred: Record<string, string>;
  action: "check" | "auto";
  tab: TabId;
  hint?: string;
}

const FOUR = ["CS101", "CS102", "MATH101", "ENG101"];

// The five demo scenarios of SPEC §9.
export const SCENARIOS: Scenario[] = [
  { id: "1", label: "1 · Auto-schedule four courses", catalog: "offerings.json", courses: FOUR,
    preferred: {}, action: "auto", tab: "timetable" },
  { id: "2", label: "2 · Check my picks (clash), then Auto-schedule", catalog: "offerings.json", courses: FOUR,
    preferred: { CS101: "CS101-A", CS102: "CS102-A", MATH101: "MATH101-B", ENG101: "ENG101-B" },
    action: "check", tab: "timetable",
    hint: "Step 2: press Auto-schedule. It keeps your picks where it can and changes only what clashes." },
  { id: "3", label: "3 · Impossible: CS101 + PHYS101", catalog: "offerings.json",
    courses: ["CS101", "PHYS101", "ENG101"], preferred: {}, action: "auto", tab: "timetable" },
  { id: "4", label: "4 · Validate on the broken catalog", catalog: "broken_offerings.json", courses: FOUR,
    preferred: {}, action: "auto", tab: "validation",
    hint: "In this catalog CS102-B was moved to Mon 09:00–10:30, the same instructor and room as CS102-A." },
  { id: "5", label: "5 · Color the conflict graph", catalog: "offerings.json", courses: FOUR,
    preferred: {}, action: "auto", tab: "benchmark" },
  { id: "6", label: "6 · STEM Grade 11 sample", catalog: "stem_grade11.json",
    courses: ["ORALCOM", "KOMPAN", "GENMATH", "EARTHSCI", "PRECAL", "GENBIO1"], preferred: {}, action: "auto",
    tab: "timetable",
    hint: "A sample Grade 11 STEM load from the K to 12 strand. The subjects are real; the times, teachers and rooms are made up for the demo." },
];

export type Result =
  | { kind: "empty" }
  | { kind: "need_picks"; missing: string[] }
  | { kind: "manual"; picks: Section[]; conflicts: [Section, Section][] }
  | { kind: "found"; res: ScheduleResult }
  | { kind: "impossible"; res: ScheduleResult; blocking: string[] }
  | { kind: "limit" };

function preferredMap(catalog: Catalog, chosen: string[], prefs: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const code of chosen) {
    const value = prefs[code] ?? ANY;
    if (catalog.has(code) && value !== ANY) out[code] = value;
  }
  return out;
}

/** "Check my picks": the preferred sections are the picks. */
export function runCheck(catalog: Catalog, chosen: string[], prefs: Record<string, string>): Result {
  const courses = chosen.filter((c) => catalog.has(c)).map((c) => catalog.get(c)!);
  if (courses.length === 0) return { kind: "empty" };
  const picked = preferredMap(catalog, chosen, prefs);
  const missing = courses.filter((c) => !(c.code in picked)).map((c) => c.code);
  if (missing.length) return { kind: "need_picks", missing };
  const picks = courses.map((c) => c.sections.find((s) => s.id === picked[c.code])!);
  return { kind: "manual", picks, conflicts: checkManual(picks) };
}

/** "Auto-schedule": backtracking, and the minimal blocking set when it fails. */
export function runAuto(catalog: Catalog, chosen: string[], prefs: Record<string, string>): Result {
  const courses = chosen.filter((c) => catalog.has(c)).map((c) => catalog.get(c)!);
  if (courses.length === 0) return { kind: "empty" };
  try {
    const res = autoSchedule(courses, preferredMap(catalog, chosen, prefs));
    if (res.schedule !== null) return { kind: "found", res };
    return { kind: "impossible", res, blocking: findBlockingSet(courses) };
  } catch (err) {
    if (err instanceof SearchLimit) return { kind: "limit" };
    throw err;
  }
}
