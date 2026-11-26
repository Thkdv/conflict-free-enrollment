"use client";

import { useState } from "react";
import type { Graph } from "@/engine/graph";
import { type BenchmarkRow, benchmark, chromaticNumber, greedyColor, numColors, welshPowell } from "@/engine/solver";

export interface BenchState {
  rows: BenchmarkRow[];
  p: number;
  seed: number;
}

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(value));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * exp >= value) return m * exp;
  return 10 * exp;
}

function LineChart({ rows }: { rows: BenchmarkRow[] }) {
  const W = 640;
  const H = 260;
  const m = { l: 52, r: 16, t: 14, b: 40 };
  const xMax = Math.max(...rows.map((r) => r.vertices));
  const yMax = niceMax(Math.max(...rows.flatMap((r) => [r.greedy_ms, r.welsh_powell_ms])));
  const sx = (v: number) => m.l + (v / xMax) * (W - m.l - m.r);
  const sy = (v: number) => H - m.b - (v / yMax) * (H - m.t - m.b);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const series = [
    { key: "greedy_ms" as const, label: "Greedy", color: "#4C78A8" },
    { key: "welsh_powell_ms" as const, label: "Welsh-Powell", color: "#F58518" },
  ];
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Run time in milliseconds against vertices">
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={sy(t)} y2={sy(t)} stroke="var(--grid)" />
            <text x={m.l - 8} y={sy(t)} textAnchor="end" dominantBaseline="central" fontSize={11} fill="var(--muted)">
              {Number(t.toPrecision(3))}
            </text>
          </g>
        ))}
        {rows.map((r) => (
          <text key={r.vertices} x={sx(r.vertices)} y={H - m.b + 18} textAnchor="middle" fontSize={11} fill="var(--muted)">
            {r.vertices}
          </text>
        ))}
        <text x={(W + m.l) / 2} y={H - 4} textAnchor="middle" fontSize={11} fill="var(--muted)">Vertices</text>
        <text x={12} y={(H - m.b) / 2} textAnchor="middle" fontSize={11} fill="var(--muted)"
          transform={`rotate(-90 12 ${(H - m.b) / 2})`}>ms (median)</text>
        {series.map((s) => (
          <g key={s.key}>
            <polyline fill="none" stroke={s.color} strokeWidth={2.2}
              points={rows.map((r) => `${sx(r.vertices)},${sy(r[s.key])}`).join(" ")} />
            {rows.map((r) => <circle key={r.vertices} cx={sx(r.vertices)} cy={sy(r[s.key])} r={3.5} fill={s.color} />)}
          </g>
        ))}
      </svg>
      <div className="flex gap-5 text-xs text-muted">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-5" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function Benchmark({
  G, bench, setBench,
}: {
  G: Graph;
  bench: BenchState | null;
  setBench: (b: BenchState) => void;
}) {
  const [sizesText, setSizesText] = useState("10, 50, 100, 200");
  const [p, setP] = useState(0.3);
  const [seed, setSeed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    const sizes = sizesText.split(",").map((x) => x.trim()).filter(Boolean).map(Number);
    if (!sizes.length || sizes.some((n) => !Number.isInteger(n) || n < 1 || n > 2000)) {
      setError("Sizes must be whole numbers from 1 to 2000, separated by commas, e.g. 10, 50, 100, 200.");
      return;
    }
    setError(null);
    setBench({ rows: benchmark(sizes, p, seed, 5), p, seed });
  };

  const g = G.size ? greedyColor(G) : null;
  const w = G.size ? welshPowell(G) : null;

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">Greedy vs Welsh-Powell on random graphs</h3>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end">
          <label className="text-sm">
            <span className="mb-1 block text-muted">Sizes (vertices)</span>
            <input value={sizesText} onChange={(e) => setSizesText(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted">Edge probability p = {p.toFixed(2)}</span>
            <input type="range" min={0.05} max={0.95} step={0.05} value={p}
              onChange={(e) => setP(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted">Seed</span>
            <input type="number" min={0} step={1} value={seed}
              onChange={(e) => setSeed(Math.max(0, Math.trunc(Number(e.target.value) || 0)))}
              className="w-full rounded-lg border border-border bg-background px-3 py-2" />
          </label>
          <button onClick={run}
            className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white hover:opacity-90">
            Run
          </button>
        </div>
        {error && <p className="text-sm text-bad">{error}</p>}
        {bench && (
          <div className="space-y-4">
            <p className="text-xs text-muted">
              p = {bench.p.toFixed(2)} · seed = {bench.seed} · times are the median of 5 runs in your browser ·
              χ(G) only for 12 vertices or fewer · same seed, same graphs as the Python version
            </p>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="num">Vertices</th><th className="num">Edges</th>
                    <th className="num">Greedy colors</th><th className="num">Welsh-Powell colors</th>
                    <th className="num">Greedy ms</th><th className="num">Welsh-Powell ms</th><th className="num">χ(G)</th>
                  </tr>
                </thead>
                <tbody>
                  {bench.rows.map((r) => (
                    <tr key={r.vertices}>
                      <td className="num">{r.vertices}</td>
                      <td className="num">{r.edges.toLocaleString("en-US")}</td>
                      <td className="num">{r.greedy_colors}</td>
                      <td className="num">{r.welsh_powell_colors}</td>
                      <td className="num">{r.greedy_ms.toFixed(3)}</td>
                      <td className="num">{r.welsh_powell_ms.toFixed(3)}</td>
                      <td className="num">{r.chromatic ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <LineChart rows={bench.rows} />
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-semibold">Worked example: the current conflict graph</h3>
        {!g || !w ? (
          <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-info">
            Choose courses in the panel to color their conflict graph.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              {[
                ["Greedy colors", numColors(g)],
                ["Welsh-Powell colors", numColors(w)],
                ["χ(G)", G.size <= 12 ? chromaticNumber(G) : "—"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-border bg-surface px-4 py-3">
                  <div className="text-xs text-muted">{label}</div>
                  <div className="text-2xl font-semibold tabular-nums">{value}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted">
              Colors are periods: sections with the same color can share a period. Greedy visits sections in catalog
              order; Welsh-Powell visits them by degree, highest first. χ(G) is exact (backtracking), so it is only
              computed for 12 vertices or fewer.
            </p>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="data-table">
                <thead>
                  <tr><th>Section</th><th className="num">Degree</th><th className="num">Greedy color</th><th className="num">Welsh-Powell color</th></tr>
                </thead>
                <tbody>
                  {[...G.keys()].map((s) => (
                    <tr key={s.id}>
                      <td>{s.id}</td>
                      <td className="num">{G.get(s)!.size}</td>
                      <td className="num">{g.get(s)}</td>
                      <td className="num">{w.get(s)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
