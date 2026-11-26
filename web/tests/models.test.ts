/** SPEC §2 — models: the sets and functions (port of tests/test_models.py). */
import { describe, expect, it } from "vitest";
import { CatalogError, DAYS, allSections, formatTime, parseCatalog, parseTime } from "../src/engine/models";
import { cat } from "./helpers";

describe("models", () => {
  it("parses and formats time", () => {
    expect(parseTime("08:30")).toBe(510);
    expect(parseTime("00:00")).toBe(0);
    expect(formatTime(510)).toBe("08:30");
    expect(formatTime(parseTime("13:05"))).toBe("13:05");
  });

  it.each(["8.30", "25:00", "08:60", "abc", ""])("rejects bad time %j", (bad) => {
    expect(() => parseTime(bad)).toThrow(CatalogError);
  });

  it("has the six days", () => {
    expect(DAYS).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
  });

  it("loads the catalog shape", () => {
    expect([...cat.keys()]).toEqual(["CS101", "CS102", "MATH101", "ENG101", "PHYS101"]);
    const cs101 = cat.get("CS101")!;
    expect(cs101.title).toBe("Discrete Structures");
    expect(cs101.sections.map((s) => s.id)).toEqual(["CS101-A", "CS101-B"]);
    const a = cs101.sections[0];
    expect([a.course, a.instructor, a.room]).toEqual(["CS101", "Prof. Reyes", "301"]);
    expect(a.meetings).toEqual([
      { day: "Mon", start: 480, end: 570 },
      { day: "Wed", start: 480, end: 570 },
    ]);
  });

  it("uses sections as set members and map keys", () => {
    const s = cat.get("CS101")!.sections[0];
    expect(new Map([[s, 1]]).get(s)).toBe(1);
    expect(new Set(allSections(cat)).size).toBe(10);
  });

  it("lists all sections in catalog order", () => {
    expect(allSections(cat).slice(0, 4).map((s) => s.id)).toEqual(["CS101-A", "CS101-B", "CS102-A", "CS102-B"]);
  });

  const course = (code: string, sections: unknown[]) => ({ code, title: code, sections });
  const section = (id: string, meetings: unknown[]) => ({ id, instructor: "X", room: "1", meetings });

  it.each([
    ["unknown day", [course("A", [section("A-1", [["Sun", "08:00", "09:00"]])])]],
    ["end before start", [course("A", [section("A-1", [["Mon", "09:00", "08:00"]])])]],
    ["end equals start", [course("A", [section("A-1", [["Mon", "09:00", "09:00"]])])]],
    ["bad time format", [course("A", [section("A-1", [["Mon", "9am", "10am"]])])]],
    ["duplicate section id", [
      course("A", [section("A-1", [["Mon", "08:00", "09:00"]])]),
      course("B", [section("A-1", [["Tue", "08:00", "09:00"]])]),
    ]],
    ["duplicate course code", [
      course("A", [section("A-1", [["Mon", "08:00", "09:00"]])]),
      course("A", [section("A-2", [["Tue", "08:00", "09:00"]])]),
    ]],
    ["course with no sections", [course("A", [])]],
  ])("rejects bad data: %s", (_label, courses) => {
    expect(() => parseCatalog({ courses })).toThrow(CatalogError);
  });
});
