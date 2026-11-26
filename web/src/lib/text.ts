/** Small text helpers for the banner and tables (presentation only). */
import { formatTime, type Section } from "@/engine/models";
import type { Window } from "@/engine/overlap";

export function plural(n: number, word: string): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? word : `${word}s`}`;
}

export function joinAnd(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** [["Mon", 510, 570], ["Wed", 510, 570]] -> "Mon and Wed 08:30–09:30". */
export function describeWindows(windows: readonly Window[]): string {
  const groups = new Map<string, string[]>();
  for (const [day, start, end] of windows) {
    const key = `${formatTime(start)}–${formatTime(end)}`;
    groups.set(key, [...(groups.get(key) ?? []), day]);
  }
  return joinAnd([...groups].map(([range, days]) => `${joinAnd(days)} ${range}`));
}

export function describeMeetings(section: Section): string {
  return section.meetings.map((m) => `${m.day} ${formatTime(m.start)}–${formatTime(m.end)}`).join("; ");
}
