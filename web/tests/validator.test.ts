/** SPEC §6 — validator: the four predicate-logic rules. Demo scenario 4 (port of tests/test_validator.py). */
import { describe, expect, it } from "vitest";
import { allSections } from "../src/engine/models";
import {
  type Witness, instructorIntegrity, noStudentClash, oneSectionPerCourse, roomIntegrity, validate,
} from "../src/engine/validator";
import { SCENARIO_1, broken, cat, sec } from "./helpers";

const NAMES = ["No student clash", "One section per course", "Instructor integrity", "Room integrity"];
const FORMULAS = [
  "∀a ∀b (a ∈ E ∧ b ∈ E ∧ a ≠ b → ¬Overlap(a, b))",
  "∀x ∈ C′ ∃!s (s ∈ E ∧ course(s) = x)",
  "∀a ∀b (a ≠ b ∧ instructor(a) = instructor(b) → ¬Overlap(a, b))",
  "∀a ∀b (a ≠ b ∧ room(a) = room(b) → ¬Overlap(a, b))",
];
const witnessIds = (w: Witness[]) => w.map((x) => (typeof x === "string" ? x : [x[0].id, x[1].id]));
const schedule1 = () => [sec("CS101-A"), sec("CS102-B"), sec("MATH101-A"), sec("ENG101-A")];

describe("validator", () => {
  it("scenario 4: all rules pass on scenario 1", () => {
    const results = validate(schedule1(), SCENARIO_1, cat);
    expect(results.map((r) => r.rule)).toEqual(NAMES);
    expect(results.map((r) => r.formula)).toEqual(FORMULAS);
    for (const r of results) {
      expect(r.passed).toBe(true);
      expect(r.witness).toEqual([]);
    }
  });

  it("no student clash fails with pairs", () => {
    const r = noStudentClash([sec("CS101-A"), sec("CS102-A"), sec("MATH101-B")]);
    expect(r.passed).toBe(false);
    expect(witnessIds(r.witness)).toEqual([["CS101-A", "CS102-A"]]);
  });

  it("one section per course", () => {
    const two = oneSectionPerCourse([sec("CS101-A"), sec("CS101-B")], ["CS101"]);
    expect([two.passed, two.witness]).toEqual([false, ["CS101"]]);
    const none = oneSectionPerCourse([sec("CS101-A")], ["CS101", "CS102"]);
    expect([none.passed, none.witness]).toEqual([false, ["CS102"]]);
    expect(oneSectionPerCourse([sec("CS101-A"), sec("CS102-B")], ["CS101", "CS102"]).passed).toBe(true);
  });

  it("scenario 4: broken catalog fails both integrity rules", () => {
    const S = allSections(broken);
    const i = instructorIntegrity(S);
    const r = roomIntegrity(S);
    expect(i.passed).toBe(false);
    expect(witnessIds(i.witness)).toEqual([["CS102-A", "CS102-B"]]);
    expect(r.passed).toBe(false);
    expect(witnessIds(r.witness)).toEqual([["CS102-A", "CS102-B"]]);
  });

  it("integrity passes on the good catalog", () => {
    const S = allSections(cat);
    expect(instructorIntegrity(S).passed).toBe(true);
    expect(roomIntegrity(S).passed).toBe(true);
  });

  it("integrity uses overlap, not period equality", () => {
    // Same instructor, different periods that still overlap (08:00–09:30 vs 08:30–10:00) must FAIL.
    const a = cat.get("CS101")!.sections[0]; // Prof. Reyes, Mon/Wed 08:00–09:30
    const b = { ...cat.get("CS102")!.sections[0], instructor: "Prof. Reyes" }; // Mon/Wed 08:30–10:00
    expect(instructorIntegrity([a, b]).passed).toBe(false);
  });
});
