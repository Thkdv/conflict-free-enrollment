/** Shared fixtures — the TypeScript twin of tests/conftest.py. These tests are the contract in SPEC.md. */
import brokenData from "../src/data/broken_offerings.json";
import offeringsData from "../src/data/offerings.json";
import { type Course, type Section, parseCatalog } from "../src/engine/models";

export const cat = parseCatalog(offeringsData);
export const broken = parseCatalog(brokenData);

/** sec("CS101-A") -> that Section from the sample catalog. */
export function sec(sectionId: string): Section {
  const code = sectionId.slice(0, sectionId.lastIndexOf("-"));
  const found = cat.get(code)?.sections.find((s) => s.id === sectionId);
  if (!found) throw new Error(`no section ${sectionId}`);
  return found;
}

/** courses("CS101", "CS102") -> [Course, Course] in that order. */
export function courses(...codes: string[]): Course[] {
  return codes.map((c) => cat.get(c)!);
}

export const ids = (sections: Iterable<Section>) => [...sections].map((s) => s.id);
export const pairIds = (pairs: Iterable<readonly [Section, Section]>) => [...pairs].map(([a, b]) => [a.id, b.id]);

export const SCENARIO_1 = ["CS101", "CS102", "MATH101", "ENG101"];
export const SCENARIO_3 = ["CS101", "PHYS101", "ENG101"];
