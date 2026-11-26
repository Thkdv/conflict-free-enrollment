import { type Graph, edgeList } from "@/engine/graph";
import type { Course, Section } from "@/engine/models";
import { textOn } from "@/engine/timetable";

const TIME_EDGE = "#D62728";
const SAME_EDGE = "#9A9A9A";
const W = 560;
const H = 470;
const NODE_R = 34;

/** Course clusters on a big circle, each course's sections on a small circle around its center. */
function layout(courses: readonly Course[]): Map<Section, { x: number; y: number }> {
  const pos = new Map<Section, { x: number; y: number }>();
  const n = Math.max(courses.length, 1);
  const R = n > 1 ? 165 : 0;
  courses.forEach((course, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n; // first course at the top, then clockwise
    const cx = W / 2 + R * Math.cos(angle);
    const cy = H / 2 + R * Math.sin(angle);
    const m = course.sections.length;
    const r = m === 1 ? 0 : m === 2 ? 44 : 30 + 14 * m;
    course.sections.forEach((s, j) => {
      const a = angle - Math.PI / 2 + (2 * Math.PI * j) / m; // first section on the left of the top cluster
      pos.set(s, { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    });
  });
  return pos;
}

export default function ConflictGraph({
  G, courses, chosen, blocking, colors,
}: {
  G: Graph;
  courses: readonly Course[];
  chosen: readonly Section[];
  blocking: readonly string[];
  colors: Record<string, string>;
}) {
  const pos = layout(courses);
  const chosenSet = new Set(chosen);
  const blockingSet = new Set(blocking);
  const edges = edgeList(G);
  // Same-course edges first so the red time edges are drawn on top.
  const ordered = [...edges.filter((e) => e.kind === "same_course"), ...edges.filter((e) => e.kind === "time")];

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img"
        aria-label={`Conflict graph with ${G.size} vertices and ${edges.length} edges`}>
        {ordered.map(({ a, b, kind }) => {
          const p = pos.get(a)!;
          const q = pos.get(b)!;
          return (
            <line key={`${a.id}-${b.id}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y}
              stroke={kind === "time" ? TIME_EDGE : SAME_EDGE}
              strokeWidth={kind === "time" ? 2.6 : 1.8}
              strokeDasharray={kind === "time" ? undefined : "6 5"} />
          );
        })}
        {[...G.keys()].map((s) => {
          const { x, y } = pos.get(s)!;
          const color = colors[s.course] ?? "#888888";
          const isChosen = chosenSet.has(s);
          const isBlocking = blockingSet.has(s.course);
          return (
            <g key={s.id}>
              <circle cx={x} cy={y} r={NODE_R}
                fill={isChosen ? color : "var(--background)"}
                stroke={isBlocking ? "var(--foreground)" : color}
                strokeWidth={isBlocking ? 4.5 : 2.6} />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central"
                fontSize={10} fontWeight={700}
                fill={isChosen ? textOn(color) : "var(--foreground)"}>
                {s.id}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <svg width="26" height="8"><line x1="0" y1="4" x2="26" y2="4" stroke={TIME_EDGE} strokeWidth="2.6" /></svg>
          time edge: (a, b) ∈ K
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="26" height="8"><line x1="0" y1="4" x2="26" y2="4" stroke={SAME_EDGE} strokeWidth="1.8" strokeDasharray="6 5" /></svg>
          same-course edge
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-full bg-muted" /> chosen section
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-full border-2 border-muted" /> not chosen
        </span>
        {blocking.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-full border-[3px] border-foreground" /> blocking-set section
          </span>
        )}
      </div>
    </div>
  );
}
