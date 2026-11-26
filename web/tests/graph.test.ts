/** SPEC §4 — graph: the conflict graph (port of tests/test_graph.py). */
import { describe, expect, it } from "vitest";
import { buildConflictGraph, courseDegree, degree, edgeCount, edgeList, isIndependentSet } from "../src/engine/graph";
import { SCENARIO_1, courses, ids, sec } from "./helpers";

describe("graph", () => {
  const G = buildConflictGraph(courses(...SCENARIO_1));

  it("has the scenario 1 counts", () => {
    expect(G.size).toBe(8);
    expect(edgeCount(G)).toBe(6);
    expect(edgeCount(G, "same_course")).toBe(4);
    expect(edgeCount(G, "time")).toBe(2);
  });

  it("inserts vertices in order", () => {
    expect(ids(G.keys())).toEqual([
      "CS101-A", "CS101-B", "CS102-A", "CS102-B", "MATH101-A", "MATH101-B", "ENG101-A", "ENG101-B",
    ]);
  });

  it("labels edge kinds symmetrically", () => {
    expect(G.get(sec("CS101-A"))!.get(sec("CS102-A"))).toBe("time");
    expect(G.get(sec("CS101-B"))!.get(sec("MATH101-B"))).toBe("time");
    expect(G.get(sec("CS101-A"))!.get(sec("CS101-B"))).toBe("same_course");
    expect(G.get(sec("CS101-B"))!.has(sec("ENG101-B"))).toBe(false); // back to back: no edge
    for (const [a, neighbors] of G) {
      for (const [b, kind] of neighbors) {
        expect(G.get(b)!.get(a)).toBe(kind);
        expect(a).not.toBe(b);
      }
    }
  });

  it("makes each course a clique", () => {
    for (const c of courses(...SCENARIO_1)) {
      for (let i = 0; i < c.sections.length; i++) {
        for (let j = i + 1; j < c.sections.length; j++) {
          expect(G.get(c.sections[i])!.get(c.sections[j])).toBe("same_course");
        }
      }
    }
  });

  it("computes degrees", () => {
    const degs = Object.fromEntries(courses(...SCENARIO_1).map((c) => [c.code, courseDegree(G, c)]));
    expect(degs).toEqual({ CS101: 2, CS102: 1, MATH101: 1, ENG101: 0 });
    expect(degree(G, sec("CS101-A"))).toBe(2); // CS101-B (same course) + CS102-A (time)
    expect(degree(G, sec("ENG101-A"))).toBe(1); // ENG101-B only
  });

  it("checks independent sets", () => {
    const good = [sec("CS101-A"), sec("CS102-B"), sec("MATH101-A"), sec("ENG101-A")];
    expect(isIndependentSet(G, good)).toBe(true);
    expect(isIndependentSet(G, [sec("CS101-A"), sec("CS102-A")])).toBe(false); // time edge
    expect(isIndependentSet(G, [sec("CS101-A"), sec("CS101-B")])).toBe(false); // same course
    expect(isIndependentSet(G, [])).toBe(true);
  });

  it("lists each edge once for drawing (replaces to_networkx)", () => {
    const edges = edgeList(G);
    expect(edges.length).toBe(6);
    expect(edges.map((e) => e.kind).sort()).toEqual([...Array(4).fill("same_course"), "time", "time"]);
  });
});
