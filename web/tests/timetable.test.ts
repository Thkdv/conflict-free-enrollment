/** SPEC §7 — timetable: the weekly grid (port of tests/test_timetable.py). */
import { describe, expect, it } from "vitest";
import { buildGrid, courseColors, lanes } from "../src/engine/timetable";
import { sec } from "./helpers";

const schedule1 = () => [sec("CS101-A"), sec("CS102-B"), sec("MATH101-A"), sec("ENG101-A")];

describe("timetable", () => {
  it("has the grid shape", () => {
    const g = buildGrid(schedule1());
    expect(g.columns).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
    expect(g.index[0]).toBe("07:00");
    expect(g.index.at(-1)).toBe("18:30");
    expect(g.index.length).toBe(24);
  });

  it("fills the grid cells", () => {
    const { cells } = buildGrid(schedule1());
    expect(cells["08:00"].Mon).toBe("CS101-A · Rm 301");
    expect(cells["09:00"].Wed).toBe("CS101-A · Rm 301");
    expect(cells["09:30"].Mon).toBe(""); // CS101-A ends at 09:30
    expect(cells["13:00"].Tue).toBe("CS102-B · Rm 303");
    expect(cells["10:30"].Fri).toBe("ENG101-A · Rm 105");
    expect(cells["11:00"].Fri).toBe("");
    expect(Object.values(cells).every((row) => row.Sat === "")).toBe(true);
  });

  it("gives stable course colors", () => {
    const a = courseColors(["CS101", "CS102", "MATH101"]);
    const b = courseColors(["CS101", "CS102", "MATH101"]);
    expect(a).toEqual(b);
    expect(new Set(Object.values(a)).size).toBe(3);
  });

  // Replaces test_render_returns_figure: the drawing is React now, the lane layout is the logic behind it.
  it("puts clashing meetings side by side and nothing else", () => {
    for (const placement of lanes(schedule1()).values()) expect(placement).toEqual([0, 1]);
    const clash = lanes([sec("CS101-A"), sec("CS102-A"), sec("MATH101-B"), sec("ENG101-B")]);
    expect(clash.get("CS101-A|Mon|480")).toEqual([0, 2]);
    expect(clash.get("CS102-A|Mon|510")).toEqual([1, 2]);
    expect(clash.get("MATH101-B|Tue|600")).toEqual([0, 1]);
  });
});
