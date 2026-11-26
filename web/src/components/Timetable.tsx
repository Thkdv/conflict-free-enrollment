import { DAYS, type Section, formatTime } from "@/engine/models";
import { buildGrid, lanes, textOn } from "@/engine/timetable";

const START = 7 * 60;
const END = 19 * 60;
const LEFT = 52;
const TOP = 30;
const COL = 118;
const PX_PER_MIN = 0.8;
const W = LEFT + COL * DAYS.length + 4;
const H = TOP + (END - START) * PX_PER_MIN + 6;

const y = (minutes: number) => TOP + (minutes - START) * PX_PER_MIN;

/** Weekly view: one colored block per meeting; clashing meetings sit side by side with a red outline. */
export function WeekView({ schedule, colors }: { schedule: readonly Section[]; colors: Record<string, string> }) {
  const placed = lanes(schedule);
  const hours: number[] = [];
  for (let t = START; t <= END; t += 60) hours.push(t);

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-background">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full min-w-[640px]" role="img" aria-label="Weekly timetable">
        {hours.map((t) => (
          <g key={t}>
            <line x1={LEFT} x2={W - 4} y1={y(t)} y2={y(t)} stroke="var(--grid)" />
            <text x={LEFT - 8} y={y(t)} textAnchor="end" dominantBaseline="central" fontSize={11} fill="var(--muted)">
              {formatTime(t)}
            </text>
          </g>
        ))}
        {DAYS.map((d, i) => (
          <g key={d}>
            <line x1={LEFT + i * COL} x2={LEFT + i * COL} y1={TOP} y2={H - 6} stroke="var(--grid)" />
            <text x={LEFT + i * COL + COL / 2} y={TOP - 12} textAnchor="middle" fontSize={12} fontWeight={600}
              fill="var(--foreground)">
              {d}
            </text>
          </g>
        ))}
        <line x1={LEFT + DAYS.length * COL} x2={LEFT + DAYS.length * COL} y1={TOP} y2={H - 6} stroke="var(--grid)" />
        {schedule.flatMap((s) =>
          s.meetings.map((m) => {
            const [lane, nLanes] = placed.get(`${s.id}|${m.day}|${m.start}`) ?? [0, 1];
            const width = (COL - 10) / nLanes;
            const x = LEFT + DAYS.indexOf(m.day) * COL + 5 + lane * width;
            const top = y(m.start) + 1.5;
            const height = (m.end - m.start) * PX_PER_MIN - 3;
            const fill = colors[s.course] ?? "#888888";
            const clash = nLanes > 1;
            const ink = textOn(fill);
            const cx = x + width / 2;
            const cy = top + height / 2;
            const small = clash ? 8 : 10.5;
            return (
              <g key={`${s.id}-${m.day}-${m.start}`}>
                <rect x={x + 1} y={top} width={width - 2} height={height} rx={6} fill={fill}
                  stroke={clash ? "#D62728" : "none"} strokeWidth={clash ? 2.5 : 0} />
                <text x={cx} y={cy - 13} textAnchor="middle" fontSize={small + 0.5} fontWeight={700} fill={ink}>{s.id}</text>
                <text x={cx} y={cy + 1} textAnchor="middle" fontSize={small} fill={ink}>Rm {s.room}</text>
                <text x={cx} y={cy + 14} textAnchor="middle" fontSize={small} fill={ink}>
                  {formatTime(m.start)}–{formatTime(m.end)}
                </text>
              </g>
            );
          }),
        )}
      </svg>
    </div>
  );
}

/** The 30-minute slot grid (the build_grid table), folded away by default. */
export function SlotGrid({ schedule }: { schedule: readonly Section[] }) {
  const grid = buildGrid(schedule);
  return (
    <details className="rounded-xl border border-border">
      <summary className="cursor-pointer select-none px-4 py-2.5 text-sm font-medium">Weekly grid (30-minute slots)</summary>
      <div className="overflow-x-auto border-t border-border">
        <table className="data-table">
          <thead>
            <tr>
              <th>Time</th>
              {grid.columns.map((d) => <th key={d}>{d}</th>)}
            </tr>
          </thead>
          <tbody>
            {grid.index.map((t) => (
              <tr key={t}>
                <td className="font-mono text-xs text-muted">{t}</td>
                {grid.columns.map((d) => <td key={d} className="whitespace-nowrap text-xs">{grid.cells[t][d]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
