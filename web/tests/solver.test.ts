/** SPEC §5 — solver: manual check, backtracking, minimal blocking set. Demo scenarios 1–3 (port of tests/test_solver.py). */
import { describe, expect, it } from "vitest";
import { buildConflictGraph, isIndependentSet } from "../src/engine/graph";
import { MAX_NODES, SearchLimit, autoSchedule, checkManual, findBlockingSet, orderCourses } from "../src/engine/solver";
import { SCENARIO_1, SCENARIO_3, cat, courses, ids, pairIds, sec } from "./helpers";

const codes = (cs: { code: string }[]) => cs.map((c) => c.code);

describe("solver", () => {
  it("caps the search at 100,000 nodes", () => {
    expect(MAX_NODES).toBe(100_000);
  });

  it("orders courses Welsh-Powell style", () => {
    expect(codes(orderCourses(courses(...SCENARIO_1)))).toEqual(["CS101", "CS102", "MATH101", "ENG101"]);
    expect(codes(orderCourses(courses("ENG101", "MATH101", "CS102", "CS101")))).toEqual([
      "CS101", "CS102", "MATH101", "ENG101",
    ]); // input order doesn't matter
    expect(codes(orderCourses(courses(...SCENARIO_3)))).toEqual(["CS101", "PHYS101", "ENG101"]);
  });

  it("scenario 1: auto-schedule", () => {
    const r = autoSchedule(courses(...SCENARIO_1));
    expect(ids(r.schedule!)).toEqual(["CS101-A", "CS102-B", "MATH101-A", "ENG101-A"]);
    expect([r.nodes, r.backtracks]).toEqual([5, 0]);
    expect(r.order).toEqual(["CS101", "CS102", "MATH101", "ENG101"]);
  });

  it("scenario 2: manual check, then preferred sections", () => {
    const picks = [sec("CS101-A"), sec("CS102-A"), sec("MATH101-B"), sec("ENG101-B")];
    expect(pairIds(checkManual(picks))).toEqual([["CS101-A", "CS102-A"]]);
    const preferred = { CS101: "CS101-A", CS102: "CS102-A", MATH101: "MATH101-B", ENG101: "ENG101-B" };
    const r = autoSchedule(courses(...SCENARIO_1), preferred);
    expect(ids(r.schedule!)).toEqual(["CS101-A", "CS102-B", "MATH101-B", "ENG101-B"]); // only CS102 changes
  });

  it("scenario 3: impossible", () => {
    const r = autoSchedule(courses(...SCENARIO_3));
    expect(r.schedule).toBeNull();
    expect([r.nodes, r.backtracks]).toEqual([6, 3]);
    expect(findBlockingSet(courses(...SCENARIO_3)).sort()).toEqual(["CS101", "PHYS101"]);
  });

  it("finds a minimal blocking set", () => {
    const block = findBlockingSet(courses(...SCENARIO_3));
    expect(autoSchedule(courses(...block)).schedule).toBeNull();
    for (const c of block) {
      expect(autoSchedule(courses(...block.filter((x) => x !== c))).schedule).not.toBeNull();
    }
  });

  it("every schedule is an independent set of size k", () => {
    const all = [...cat.keys()].filter((c) => c !== "PHYS101");
    const combos = (k: number, from = 0): string[][] =>
      k === 0 ? [[]] : all.slice(from).flatMap((c, i) => combos(k - 1, from + i + 1).map((rest) => [c, ...rest]));
    for (let k = 1; k <= all.length; k++) {
      for (const combo of combos(k)) {
        const cs = courses(...combo);
        const r = autoSchedule(cs);
        expect(r.schedule).not.toBeNull();
        expect(r.schedule!.length).toBe(k);
        expect(r.schedule!.map((s) => s.course).sort()).toEqual([...combo].sort());
        expect(isIndependentSet(buildConflictGraph(cs), r.schedule!)).toBe(true);
      }
    }
  });

  it("raises SearchLimit", () => {
    expect(() => autoSchedule(courses(...SCENARIO_3), {}, 3)).toThrow(SearchLimit);
  });
});
