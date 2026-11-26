/**
 * The conflict relation K ⊆ S × S [paper §3.1].
 *
 * K is symmetric and irreflexive. The comparison is strict (<), so back-to-back classes
 * (one ends 11:30, the next starts 11:30) do not conflict.
 */
import { DAYS, type Day, type Meeting, type Section } from "./models";

export type Window = readonly [day: Day, start: number, end: number];

/** m.day = n.day ∧ m.start < n.end ∧ n.start < m.end */
export function meetingsOverlap(m: Meeting, n: Meeting): boolean {
  return m.day === n.day && m.start < n.end && n.start < m.end;
}

/** (a, b) ∈ K ⇔ a ≠ b ∧ ∃m ∈ a, n ∈ b: meetingsOverlap(m, n) */
export function overlap(a: Section, b: Section): boolean {
  if (a === b) return false;
  for (const m of a.meetings) {
    for (const n of b.meetings) {
      if (meetingsOverlap(m, n)) return true;
    }
  }
  return false;
}

/**
 * W(a, b) = {(d, max(m.start, n.start), min(m.end, n.end)) : m ∈ a, n ∈ b, meetingsOverlap(m, n)}
 *
 * Listed in DAYS order, then by start time.
 */
export function overlapWindows(a: Section, b: Section): Window[] {
  if (a === b) return [];
  const windows: Window[] = [];
  for (const m of a.meetings) {
    for (const n of b.meetings) {
      if (meetingsOverlap(m, n)) windows.push([m.day, Math.max(m.start, n.start), Math.min(m.end, n.end)]);
    }
  }
  // Array.prototype.sort is stable, so equal keys keep their order.
  return windows.sort((x, y) => DAYS.indexOf(x[0]) - DAYS.indexOf(y[0]) || x[1] - y[1] || x[2] - y[2]);
}

/** K ∩ (X × X) for X = sections, each pair once as (sections[i], sections[j]) with i < j.  O(n²). */
export function conflictPairs(sections: readonly Section[]): [Section, Section][] {
  const pairs: [Section, Section][] = [];
  for (let i = 0; i < sections.length; i++) {
    for (let j = i + 1; j < sections.length; j++) {
      if (overlap(sections[i], sections[j])) pairs.push([sections[i], sections[j]]);
    }
  }
  return pairs;
}
