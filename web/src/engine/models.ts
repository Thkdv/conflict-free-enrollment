/**
 * Sets and functions of the enrollment problem [paper §3.1].
 *
 * C = courses, S = sections, I = instructors, R = rooms.
 * Each section carries the functions course: S → C, instructor: S → I, room: S → R
 * and its set of weekly meetings.
 *
 * TypeScript port of models.py. Sections are frozen objects created once per catalog,
 * so they can be Set members and Map keys (graph vertices) directly.
 */

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export type Day = (typeof DAYS)[number];

export class CatalogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogError";
  }
}

/** m = (day, start, end) with day ∈ DAYS and start < end (minutes after midnight). */
export interface Meeting {
  readonly day: Day;
  readonly start: number;
  readonly end: number;
}

/** s ∈ S, with course(s) ∈ C, instructor(s) ∈ I, room(s) ∈ R and its meetings. */
export interface Section {
  readonly id: string;
  readonly course: string; // course: S → C   (the course code)
  readonly instructor: string; // instructor: S → I
  readonly room: string; // room: S → R
  readonly meetings: readonly Meeting[];
}

/** c ∈ C, with sections(c) = {s ∈ S : course(s) = c} in catalog order. */
export interface Course {
  readonly code: string;
  readonly title: string;
  readonly sections: readonly Section[];
}

/** catalog: C → Course, in file order (a Map keeps insertion order). */
export type Catalog = Map<string, Course>;

const TIME = /^([0-9]{2}):([0-9]{2})$/;

/** t("HH:MM") = 60·HH + MM, with 0 ≤ HH ≤ 23 and 0 ≤ MM ≤ 59. */
export function parseTime(hhmm: unknown): number {
  const match = typeof hhmm === "string" ? TIME.exec(hhmm) : null;
  if (!match) {
    throw new CatalogError(`Bad time ${JSON.stringify(hhmm)}: expected 24-hour HH:MM, e.g. 08:30.`);
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new CatalogError(`Bad time ${JSON.stringify(hhmm)}: hours must be 00–23 and minutes 00–59.`);
  }
  return hours * 60 + minutes;
}

/** t⁻¹(m) = "HH:MM" with HH = ⌊m / 60⌋ and MM = m mod 60. */
export function formatTime(minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function isDay(value: unknown): value is Day {
  return typeof value === "string" && (DAYS as readonly string[]).includes(value);
}

function parseMeeting(raw: unknown, sectionId: string): Meeting {
  if (!Array.isArray(raw) || raw.length !== 3) {
    throw new CatalogError(`Section ${sectionId}: each meeting must be [day, start, end], got ${JSON.stringify(raw)}.`);
  }
  const [day, startText, endText] = raw;
  if (!isDay(day)) {
    throw new CatalogError(`Section ${sectionId}: unknown day ${JSON.stringify(day)}; use one of ${DAYS.join(", ")}.`);
  }
  const start = parseTime(startText);
  const end = parseTime(endText);
  if (end <= start) {
    throw new CatalogError(`Section ${sectionId}: meeting on ${day} ends at ${endText}, which is not after its start ${startText}.`);
  }
  return Object.freeze({ day, start, end });
}

type RawRecord = Record<string, unknown>;

/** catalog: C → Course, read from the parsed JSON {"courses": [...]} in file order (SPEC §1). */
export function parseCatalog(data: unknown): Catalog {
  const root = data as RawRecord | null;
  if (!root || typeof root !== "object" || !Array.isArray(root.courses)) {
    throw new CatalogError('Expected an object with a "courses" list.');
  }
  const catalog: Catalog = new Map();
  const seenSections = new Set<string>();

  for (const rawCourse of root.courses as RawRecord[]) {
    const code = rawCourse?.code;
    if (typeof code !== "string" || !code) throw new CatalogError("A course is missing its code.");
    if (catalog.has(code)) throw new CatalogError(`Duplicate course code ${JSON.stringify(code)}.`);
    const rawSections = Array.isArray(rawCourse.sections) ? (rawCourse.sections as RawRecord[]) : [];
    if (rawSections.length === 0) throw new CatalogError(`Course ${code} has no sections.`);

    const sections: Section[] = [];
    for (const rawSection of rawSections) {
      const id = rawSection?.id;
      if (typeof id !== "string" || !id) throw new CatalogError(`Course ${code}: a section is missing its id.`);
      if (seenSections.has(id)) throw new CatalogError(`Duplicate section id ${JSON.stringify(id)}.`);
      seenSections.add(id);
      const rawMeetings = Array.isArray(rawSection.meetings) ? rawSection.meetings : [];
      if (rawMeetings.length === 0) throw new CatalogError(`Section ${id} has no meetings.`);
      sections.push(
        Object.freeze({
          id,
          course: code,
          instructor: String(rawSection.instructor ?? ""),
          room: String(rawSection.room ?? ""),
          meetings: Object.freeze(rawMeetings.map((m) => parseMeeting(m, id))),
        }),
      );
    }
    catalog.set(
      code,
      Object.freeze({ code, title: String(rawCourse.title ?? code), sections: Object.freeze(sections) }),
    );
  }
  return catalog;
}

/** S = ⋃_{c ∈ C} sections(c), listed in catalog order. */
export function allSections(catalog: Catalog): Section[] {
  return [...catalog.values()].flatMap((course) => [...course.sections]);
}
