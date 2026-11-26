/** SPEC §3 — overlap: the conflict relation K (port of tests/test_overlap.py). */
import { describe, expect, it } from "vitest";
import { allSections } from "../src/engine/models";
import { conflictPairs, meetingsOverlap, overlap, overlapWindows } from "../src/engine/overlap";
import { cat, pairIds, sec } from "./helpers";

describe("overlap", () => {
  it("uses strict comparison", () => {
    expect(meetingsOverlap({ day: "Mon", start: 480, end: 570 }, { day: "Mon", start: 510, end: 600 })).toBe(true);
    expect(meetingsOverlap({ day: "Mon", start: 480, end: 570 }, { day: "Mon", start: 570, end: 600 })).toBe(false); // back to back
    expect(meetingsOverlap({ day: "Mon", start: 480, end: 570 }, { day: "Tue", start: 480, end: 570 })).toBe(false); // other day
    expect(meetingsOverlap({ day: "Fri", start: 480, end: 660 }, { day: "Fri", start: 540, end: 600 })).toBe(true); // contained
  });

  it("knows the sample pairs", () => {
    expect(overlap(sec("CS101-A"), sec("CS102-A"))).toBe(true); // Mon/Wed 08:30–09:30
    expect(overlap(sec("CS101-B"), sec("ENG101-B"))).toBe(false); // back to back at 11:30
    expect(overlap(sec("CS101-A"), sec("MATH101-B"))).toBe(false); // no shared day
  });

  it("K is irreflexive and symmetric", () => {
    const S = allSections(cat);
    for (const a of S) {
      expect(overlap(a, a)).toBe(false);
      for (const b of S) expect(overlap(a, b)).toBe(overlap(b, a));
    }
  });

  it("lists overlap windows", () => {
    expect(overlapWindows(sec("CS101-A"), sec("CS102-A"))).toEqual([["Mon", 510, 570], ["Wed", 510, 570]]);
    expect(overlapWindows(sec("CS101-B"), sec("ENG101-B"))).toEqual([]);
  });

  it("lists conflict pairs", () => {
    const picks = [sec("CS101-A"), sec("CS102-A"), sec("MATH101-B"), sec("ENG101-B")];
    expect(pairIds(conflictPairs(picks))).toEqual([["CS101-A", "CS102-A"]]);
    expect(conflictPairs([])).toEqual([]);
  });

  it("CS101 vs PHYS101 is complete bipartite", () => {
    for (const a of ["CS101-A", "CS101-B"]) {
      for (const b of ["PHYS101-A", "PHYS101-B"]) expect(overlap(sec(a), sec(b))).toBe(true);
    }
  });
});
