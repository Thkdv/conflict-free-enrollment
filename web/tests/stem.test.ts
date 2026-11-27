/** The sample Grade 11 STEM catalog (demo scenario 6): a six-subject senior high school load. */
import { describe, expect, it } from "vitest";
import stemData from "../src/data/stem_grade11.json";
import { buildConflictGraph, edgeCount, isIndependentSet } from "../src/engine/graph";
import { allSections, parseCatalog } from "../src/engine/models";
import { autoSchedule, orderCourses } from "../src/engine/solver";
import { validate } from "../src/engine/validator";

const stem = parseCatalog(stemData);
const SUBJECTS = ["ORALCOM", "KOMPAN", "GENMATH", "EARTHSCI", "PRECAL", "GENBIO1"];
const courses = SUBJECTS.map((c) => stem.get(c)!);

describe("STEM Grade 11 sample", () => {
  it("has six subjects with two sections each", () => {
    expect([...stem.keys()]).toEqual(SUBJECTS);
    expect(allSections(stem).length).toBe(12);
  });

  it("builds the conflict graph", () => {
    const G = buildConflictGraph(courses);
    expect(G.size).toBe(12);
    expect(edgeCount(G, "same_course")).toBe(6);
    expect(edgeCount(G, "time")).toBe(4);
  });

  it("scenario 6: auto-schedules all six subjects", () => {
    expect(orderCourses(courses).map((c) => c.code)).toEqual([
      "GENBIO1", "GENMATH", "EARTHSCI", "KOMPAN", "ORALCOM", "PRECAL",
    ]);
    const r = autoSchedule(courses);
    expect(r.schedule!.map((s) => s.id)).toEqual([
      "GENBIO1-A", "GENMATH-A", "EARTHSCI-B", "KOMPAN-A", "ORALCOM-B", "PRECAL-A",
    ]);
    expect([r.nodes, r.backtracks]).toEqual([8, 0]);
    expect(isIndependentSet(buildConflictGraph(courses), r.schedule!)).toBe(true);
  });

  it("passes all four predicate-logic rules", () => {
    const r = autoSchedule(courses);
    for (const rule of validate(r.schedule!, SUBJECTS, stem)) expect(rule.passed).toBe(true);
  });
});
