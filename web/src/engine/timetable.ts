/** The weekly timetable: a slot grid, stable course colors, and side-by-side lanes for clashes. */
import { DAYS, type Day, type Section, formatTime, parseTime } from "./models";

// One fixed palette; a course's color is its position in the list passed to courseColors.
// The app always passes every course code of the catalog, so a course keeps its color whichever
// courses the student picks. Red and gray are left out: the graph uses them for its edges.
export const PALETTE = [
  "#4C78A8", // blue
  "#F58518", // orange
  "#54A24B", // green
  "#B279A2", // purple
  "#EECA3B", // yellow
  "#72B7B2", // teal
  "#9D755D", // brown
  "#FF9DA6", // pink
  "#2F4B7C", // navy
  "#A0CBE8", // light blue
  "#8CD17D", // light green
  "#FFBE7D", // light orange
] as const;

/** color: C′ → PALETTE, color(codes[i]) = PALETTE[i mod |PALETTE|]. */
export function courseColors(codes: readonly string[]): Record<string, string> {
  return Object.fromEntries(codes.map((code, i) => [code, PALETTE[i % PALETTE.length]]));
}

/** Dark or white text, whichever reads better on the given fill. */
export function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? "#1a1a1a" : "#ffffff";
}

export interface Grid {
  index: string[]; // slot start times "07:00" … "18:30"
  columns: Day[];
  cells: Record<string, Record<Day, string>>;
}

/** cell(t, d) = "ID · Rm ROOM" for each s ∈ schedule with a meeting m on day d where m.start ≤ t < m.end. */
export function buildGrid(schedule: readonly Section[], start = "07:00", end = "19:00", step = 30): Grid {
  const slots: number[] = [];
  for (let t = parseTime(start); t < parseTime(end); t += step) slots.push(t);
  const cells: Grid["cells"] = {};
  for (const t of slots) {
    const row = {} as Record<Day, string[]>;
    for (const d of DAYS) row[d] = [];
    for (const s of schedule) {
      for (const m of s.meetings) {
        if (m.start <= t && t < m.end) row[m.day].push(`${s.id} · Rm ${s.room}`);
      }
    }
    cells[formatTime(t)] = Object.fromEntries(DAYS.map((d) => [d, row[d].join(" / ")])) as Record<Day, string>;
  }
  return { index: slots.map(formatTime), columns: [...DAYS], cells };
}

/**
 * Side-by-side lanes for clashing meetings: "id|day|start" → [lane, lanes in its cluster].
 *
 * Per day, meetings sorted by start are split into clusters of overlapping meetings; inside a
 * cluster each meeting takes the lowest lane that is free again by its start (greedy interval
 * coloring). A conflict-free schedule gives every meeting lane 0 of 1.
 */
export function lanes(schedule: readonly Section[]): Map<string, [number, number]> {
  const placed = new Map<string, [number, number]>();
  for (const day of DAYS) {
    const items = schedule
      .flatMap((s) => s.meetings.filter((m) => m.day === day).map((m) => ({ s, m })))
      .sort((x, y) => x.m.start - y.m.start || x.m.end - y.m.end || (x.s.id < y.s.id ? -1 : 1));
    let cluster: { key: string; lane: number }[] = [];
    let laneEnds: number[] = [];
    let clusterEnd = 0;
    const close = () => cluster.forEach(({ key, lane }) => placed.set(key, [lane, laneEnds.length]));
    for (const { s, m } of items) {
      if (cluster.length && m.start >= clusterEnd) {
        close();
        cluster = [];
        laneEnds = [];
      }
      let lane = laneEnds.findIndex((e) => e <= m.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(m.end);
      } else {
        laneEnds[lane] = m.end;
      }
      clusterEnd = cluster.length ? Math.max(clusterEnd, m.end) : m.end;
      cluster.push({ key: `${s.id}|${day}|${m.start}`, lane });
    }
    close();
  }
  return placed;
}
