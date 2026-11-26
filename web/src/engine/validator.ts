/**
 * Predicate-logic validation [paper §3.3]  (owner: Carl).
 *
 * Each rule is a universally quantified statement. A ∀ rule is false as soon as one
 * counterexample exists; we still collect every counterexample as the witness so the app can
 * show all of them. Pairs are listed once each, in input order (i < j).
 */
import { allSections, type Catalog, type Section } from "./models";
import { overlap } from "./overlap";

export const NO_STUDENT_CLASH = "∀a ∀b (a ∈ E ∧ b ∈ E ∧ a ≠ b → ¬Overlap(a, b))";
export const ONE_SECTION_PER_COURSE = "∀x ∈ C′ ∃!s (s ∈ E ∧ course(s) = x)";
export const INSTRUCTOR_INTEGRITY = "∀a ∀b (a ≠ b ∧ instructor(a) = instructor(b) → ¬Overlap(a, b))";
export const ROOM_INTEGRITY = "∀a ∀b (a ≠ b ∧ room(a) = room(b) → ¬Overlap(a, b))";

export type Witness = [Section, Section] | string;

export interface RuleResult {
  rule: string; // rule name
  formula: string; // the formula it checks
  passed: boolean;
  witness: Witness[]; // counterexamples; [] when passed
}

/** ∀a ∀b (a ∈ E ∧ b ∈ E ∧ a ≠ b → ¬Overlap(a, b)) */
export function noStudentClash(E: readonly Section[]): RuleResult {
  const witness: Witness[] = [];
  for (let i = 0; i < E.length; i++) {
    for (let j = i + 1; j < E.length; j++) {
      if (E[i] !== E[j] && overlap(E[i], E[j])) witness.push([E[i], E[j]]); // the implication is false here
    }
  }
  return { rule: "No student clash", formula: NO_STUDENT_CLASH, passed: witness.length === 0, witness };
}

/** ∀x ∈ C′ ∃!s (s ∈ E ∧ course(s) = x) */
export function oneSectionPerCourse(E: readonly Section[], chosen: readonly string[]): RuleResult {
  const witness: Witness[] = [];
  for (const x of chosen) {
    const count = E.filter((s) => s.course === x).length;
    if (count !== 1) witness.push(x); // ∃! fails with 0 sections or with 2 or more
  }
  return { rule: "One section per course", formula: ONE_SECTION_PER_COURSE, passed: witness.length === 0, witness };
}

function integrity(sections: readonly Section[], same: (a: Section, b: Section) => boolean): Witness[] {
  const witness: Witness[] = [];
  for (let i = 0; i < sections.length; i++) {
    for (let j = i + 1; j < sections.length; j++) {
      const a = sections[i];
      const b = sections[j];
      if (a !== b && same(a, b) && overlap(a, b)) witness.push([a, b]);
    }
  }
  return witness;
}

/** ∀a ∀b (a ≠ b ∧ instructor(a) = instructor(b) → ¬Overlap(a, b)) */
export function instructorIntegrity(sections: readonly Section[]): RuleResult {
  const witness = integrity(sections, (a, b) => a.instructor === b.instructor);
  return { rule: "Instructor integrity", formula: INSTRUCTOR_INTEGRITY, passed: witness.length === 0, witness };
}

/** ∀a ∀b (a ≠ b ∧ room(a) = room(b) → ¬Overlap(a, b)) */
export function roomIntegrity(sections: readonly Section[]): RuleResult {
  const witness = integrity(sections, (a, b) => a.room === b.room);
  return { rule: "Room integrity", formula: ROOM_INTEGRITY, passed: witness.length === 0, witness };
}

/** The four rules in order; the two integrity rules run on every section S of the catalog. */
export function validate(E: readonly Section[], chosen: readonly string[], catalog: Catalog): RuleResult[] {
  const S = allSections(catalog);
  return [noStudentClash(E), oneSectionPerCourse(E, chosen), instructorIntegrity(S), roomIntegrity(S)];
}
