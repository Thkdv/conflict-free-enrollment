"""The weekly timetable: a pandas grid and a Matplotlib picture of a schedule."""
from __future__ import annotations

from models import DAYS, Section, format_time, parse_time

# One fixed palette; a course's color is its position in the list passed to course_colors.
# The app always passes every course code of the catalog, so a course keeps its color
# whichever courses the student picks. Red and gray are left out: the graph tab uses them
# for time edges and same-course edges.
PALETTE = (
    "#4C78A8",  # blue
    "#F58518",  # orange
    "#54A24B",  # green
    "#B279A2",  # purple
    "#EECA3B",  # yellow
    "#72B7B2",  # teal
    "#9D755D",  # brown
    "#FF9DA6",  # pink
    "#2F4B7C",  # navy
    "#A0CBE8",  # light blue
    "#8CD17D",  # light green
    "#FFBE7D",  # light orange
)


def course_colors(codes: list[str]) -> dict[str, str]:
    """color: C′ → PALETTE, color(codes[i]) = PALETTE[i mod |PALETTE|]."""
    return {code: PALETTE[i % len(PALETTE)] for i, code in enumerate(codes)}


def _slots(start: str, end: str, step: int) -> list[int]:
    t, stop = parse_time(start), parse_time(end)
    slots = []
    while t < stop:
        slots.append(t)
        t += step
    return slots


def build_grid(schedule: list[Section], start="07:00", end="19:00", step=30):
    """cell(t, d) = "ID · Rm ROOM" for each s ∈ schedule with a meeting m on day d where m.start ≤ t < m.end."""
    import pandas as pd

    slots = _slots(start, end, step)
    cells = {t: {d: [] for d in DAYS} for t in slots}
    for s in schedule:
        for m in s.meetings:
            for t in slots:
                if m.start <= t < m.end:
                    cells[t][m.day].append(f"{s.id} · Rm {s.room}")
    rows = {format_time(t): {d: " / ".join(cells[t][d]) for d in DAYS} for t in slots}
    grid = pd.DataFrame.from_dict(rows, orient="index", columns=list(DAYS))
    grid.index.name = "Time"
    return grid


def _text_color(hex_color: str) -> str:
    r, g, b = (int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return "#1a1a1a" if luminance > 0.55 else "white"


def _lanes(schedule: list[Section]) -> dict[tuple[str, str, int], tuple[int, int]]:
    """Side-by-side lanes for clashing meetings: (section id, day, start) -> (lane, lanes in its cluster).

    Per day, meetings sorted by start are split into clusters of overlapping meetings; inside a
    cluster each meeting takes the lowest lane that is free again by its start. A conflict-free
    schedule gives every meeting lane 0 of 1, so clashes are the only blocks drawn narrower.
    """
    placed = {}
    for day in DAYS:
        items = sorted((m.start, m.end, s.id) for s in schedule for m in s.meetings if m.day == day)
        cluster: list = []          # [(key, lane)] of the current cluster
        lane_ends: list[int] = []   # end time of the last meeting in each lane
        cluster_end = 0

        def close_cluster():
            for key, lane in cluster:
                placed[key] = (lane, len(lane_ends))

        for start, end, sid in items:
            if cluster and start >= cluster_end:       # no overlap with the cluster: start a new one
                close_cluster()
                cluster, lane_ends = [], []
            lane = next((i for i, e in enumerate(lane_ends) if e <= start), len(lane_ends))
            if lane == len(lane_ends):
                lane_ends.append(end)
            else:
                lane_ends[lane] = end
            cluster_end = end if not cluster else max(cluster_end, end)
            cluster.append(((sid, day, start), lane))
        close_cluster()
    return placed


def render_timetable(schedule: list[Section], colors: dict[str, str] | None = None,
                     start="07:00", end="19:00"):
    """Draw each meeting of the schedule as a colored block on a Mon–Sat × time grid."""
    from matplotlib.figure import Figure
    from matplotlib.patches import FancyBboxPatch

    if colors is None:
        codes = []
        for s in schedule:
            if s.course not in codes:
                codes.append(s.course)
        colors = course_colors(codes)

    t0, t1 = parse_time(start), parse_time(end)
    fig = Figure(figsize=(10, 6.2), dpi=110)
    ax = fig.add_subplot(1, 1, 1)
    ax.set_xlim(0, len(DAYS))
    ax.set_ylim(t1, t0)                                   # morning at the top
    ax.set_xticks([i + 0.5 for i in range(len(DAYS))])
    ax.set_xticklabels(DAYS)
    ax.xaxis.tick_top()
    hours = list(range(t0, t1 + 1, 60))
    ax.set_yticks(hours)
    ax.set_yticklabels([format_time(h) for h in hours])
    ax.set_yticks(list(range(t0 + 30, t1, 60)), minor=True)
    ax.grid(axis="y", which="major", color="#d0d0d0", linewidth=0.8)
    ax.grid(axis="y", which="minor", color="#ececec", linewidth=0.6)
    for i in range(1, len(DAYS)):
        ax.axvline(i, color="#d0d0d0", linewidth=0.8)
    ax.tick_params(length=0)
    for spine in ax.spines.values():
        spine.set_color("#bbbbbb")

    lanes = _lanes(schedule)
    for s in schedule:
        fill = colors.get(s.course, PALETTE[0])
        for m in s.meetings:
            lane, n_lanes = lanes[(s.id, m.day, m.start)]
            width = 0.88 / n_lanes
            x = DAYS.index(m.day) + 0.06 + lane * width
            clash = n_lanes > 1
            ax.add_patch(FancyBboxPatch(
                (x + 0.01, m.start + 2), width - 0.02, (m.end - m.start) - 4,
                boxstyle="round,pad=0,rounding_size=0.04", mutation_aspect=40,
                facecolor=fill, edgecolor="#D62728" if clash else "white",
                linewidth=2.2 if clash else 1.5, alpha=0.95,
            ))
            label = f"{s.id}\nRm {s.room}\n{format_time(m.start)}–{format_time(m.end)}"
            ax.text(x + width / 2, (m.start + m.end) / 2, label, ha="center", va="center",
                    fontsize=8.5 if n_lanes == 1 else 7, color=_text_color(fill), linespacing=1.25)

    fig.tight_layout()
    return fig
