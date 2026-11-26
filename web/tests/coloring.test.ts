/** SPEC §5 (coloring) — greedy vs Welsh-Powell, chromatic number. Demo scenario 5 (port of tests/test_coloring.py). */
import { describe, expect, it } from "vitest";
import { buildConflictGraph } from "../src/engine/graph";
import { PyRandom } from "../src/engine/random";
import {
  benchmark, chromaticNumber, greedyColor, isValidColoring, numColors, randomGraph, welshPowell,
} from "../src/engine/solver";
import { SCENARIO_1, courses } from "./helpers";

const graph = (adj: Record<number, number[]>) => new Map(Object.entries(adj).map(([k, v]) => [Number(k), new Set(v)]));

describe("coloring", () => {
  it("scenario 5: worked example", () => {
    const G = buildConflictGraph(courses(...SCENARIO_1));
    const g = greedyColor(G);
    const w = welshPowell(G);
    expect(isValidColoring(G, g) && isValidColoring(G, w)).toBe(true);
    expect(numColors(g)).toBe(3);
    expect(numColors(w)).toBe(2);
    expect(chromaticNumber(G)).toBe(2);
  });

  it("greedy follows the given order", () => {
    const G = graph({ 0: [1], 1: [0, 2], 2: [1] }); // path 0-1-2
    expect(Object.fromEntries(greedyColor(G))).toEqual({ 0: 0, 1: 1, 2: 0 });
    expect(Object.fromEntries(greedyColor(G, [1, 0, 2]))).toEqual({ 1: 0, 0: 1, 2: 1 });
  });

  it("computes the chromatic number of small graphs", () => {
    expect(chromaticNumber(graph({ 0: [1, 2], 1: [0, 2], 2: [0, 1] }))).toBe(3); // triangle
    expect(chromaticNumber(graph({ 0: [], 1: [] }))).toBe(1);
    const c5 = new Map([0, 1, 2, 3, 4].map((i) => [i, new Set([(i + 4) % 5, (i + 1) % 5])]));
    expect(chromaticNumber(c5)).toBe(3); // odd cycle
    expect(() => chromaticNumber(randomGraph(13, 0.3, 1))).toThrow(RangeError);
  });

  it("catches invalid colorings", () => {
    const G = graph({ 0: [1], 1: [0] });
    expect(isValidColoring(G, new Map([[0, 0], [1, 0]]))).toBe(false); // edge joins equal colors
    expect(isValidColoring(G, new Map([[0, 0]]))).toBe(false); // vertex uncolored
    expect(isValidColoring(G, new Map([[0, 0], [1, 1]]))).toBe(true);
  });

  it("makes seeded, symmetric random graphs", () => {
    const a = randomGraph(30, 0.3, 7);
    const b = randomGraph(30, 0.3, 7);
    expect(a).toEqual(b);
    expect([...a.keys()]).toEqual([...Array(30).keys()]);
    for (const [u, nb] of a) {
      expect(nb.has(u)).toBe(false);
      for (const v of nb) expect(a.get(v)!.has(u)).toBe(true);
    }
  });

  it.each([10, 30, 60])("colorings are valid on random graphs (n = %i)", (n) => {
    for (let seed = 0; seed < 3; seed++) {
      const G = randomGraph(n, 0.3, seed);
      expect(isValidColoring(G, greedyColor(G))).toBe(true);
      expect(isValidColoring(G, welshPowell(G))).toBe(true);
      if (n <= 12) {
        const chi = chromaticNumber(G);
        expect(numColors(greedyColor(G))).toBeGreaterThanOrEqual(chi);
        expect(numColors(welshPowell(G))).toBeGreaterThanOrEqual(chi);
      }
    }
  });

  it("returns benchmark rows", () => {
    const rows = benchmark([10, 20], 0.3, 0, 2);
    expect(rows.map((r) => r.vertices)).toEqual([10, 20]);
    const keys = ["vertices", "edges", "greedy_colors", "welsh_powell_colors", "greedy_ms", "welsh_powell_ms", "chromatic"];
    for (const r of rows) {
      expect(Object.keys(r).sort()).toEqual([...keys].sort());
      expect(r.greedy_ms).toBeGreaterThanOrEqual(0);
      expect(r.welsh_powell_ms).toBeGreaterThanOrEqual(0);
    }
    expect(Number.isInteger(rows[0].chromatic)).toBe(true);
    expect(rows[1].chromatic).toBeNull();
  });

  // New in the web version: the seeded generator matches Python's random.Random, so the
  // benchmark builds the same graphs as the Python version and the paper's table.
  it("matches Python's random.Random(0)", () => {
    const rng = new PyRandom(0);
    expect(rng.random()).toBe(0.8444218515250481);
    expect(rng.random()).toBe(0.7579544029403025);
    expect(rng.random()).toBe(0.420571580830845);
  });

  it("builds the same benchmark graphs as the Python version", () => {
    const rows = benchmark([10, 50, 100, 200], 0.3, 0, 1);
    expect(rows.map((r) => r.edges)).toEqual([8, 362, 1434, 5938]);
    expect(rows.map((r) => [r.greedy_colors, r.welsh_powell_colors])).toEqual([[2, 2], [9, 9], [14, 12], [23, 21]]);
    expect(rows[0].chromatic).toBe(2);
  });
});
