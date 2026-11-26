/**
 * The conflict graph G [paper §3.2].
 *
 * Representation: an adjacency map  Graph = Map<Section, Map<Section, EdgeKind>>  where
 * G.get(a).get(b) is "time" (the pair is in K, different courses) or "same_course" (two
 * sections of one course). The map is always symmetric.
 *
 * Same-course edges make each course a clique, so an independent set can hold at most one
 * section per course; asking for size k = |C′| forces exactly one. A valid schedule is
 * therefore exactly an independent set of size k.
 */
import type { Course, Section } from "./models";
import { overlap } from "./overlap";

export type EdgeKind = "time" | "same_course";
export type Graph = Map<Section, Map<Section, EdgeKind>>;

function addEdge(G: Graph, a: Section, b: Section, kind: EdgeKind): void {
  G.get(a)!.set(b, kind);
  G.get(b)!.set(a, kind);
}

/**
 * G = (V, E) with V = ⋃_{c ∈ C′} sections(c) and E = E_same ∪ E_time, where
 * E_same = {{a, b} : a ≠ b ∧ course(a) = course(b)} and
 * E_time = {{a, b} : course(a) ≠ course(b) ∧ (a, b) ∈ K}.
 *
 * Vertices are inserted courses-in-given-order, sections-in-catalog-order.
 */
export function buildConflictGraph(courses: readonly Course[]): Graph {
  const G: Graph = new Map();
  const vertices: Section[] = [];
  for (const course of courses) {
    for (const s of course.sections) {
      G.set(s, new Map());
      vertices.push(s);
    }
  }
  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      const a = vertices[i];
      const b = vertices[j];
      if (a.course === b.course) addEdge(G, a, b, "same_course");
      else if (overlap(a, b)) addEdge(G, a, b, "time");
    }
  }
  return G;
}

/** deg(v) = |N(v)| = |G[v]|, counting edges of every kind. */
export function degree(G: Graph, v: Section): number {
  return G.get(v)?.size ?? 0;
}

/** deg_time(c) = |{{a, b} ∈ E_time : course(a) = c ∨ course(b) = c}| */
export function courseDegree(G: Graph, course: Course): number {
  let count = 0;
  for (const s of course.sections) {
    for (const kind of G.get(s)?.values() ?? []) {
      if (kind === "time") count += 1; // a time edge never joins two sections of the same course
    }
  }
  return count;
}

/** |E| = ½ · Σ_{v ∈ V} deg(v)   (handshake lemma; restricted to one edge kind when given) */
export function edgeCount(G: Graph, kind?: EdgeKind): number {
  let total = 0;
  for (const neighbors of G.values()) {
    for (const k of neighbors.values()) {
      if (kind === undefined || k === kind) total += 1;
    }
  }
  return total / 2;
}

/** ∀a, b ∈ chosen: a ≠ b → b ∉ G[a] */
export function isIndependentSet(G: Graph, chosen: Iterable<Section>): boolean {
  const list = [...chosen];
  for (const a of list) {
    const neighbors = G.get(a);
    for (const b of list) {
      if (a !== b && neighbors?.has(b)) return false;
    }
  }
  return true;
}

/** E listed once per edge as (a, b, kind), a before b in vertex order — what the drawing needs. */
export function edgeList(G: Graph): { a: Section; b: Section; kind: EdgeKind }[] {
  const rank = new Map<Section, number>();
  [...G.keys()].forEach((v, i) => rank.set(v, i));
  const edges: { a: Section; b: Section; kind: EdgeKind }[] = [];
  for (const [a, neighbors] of G) {
    for (const [b, kind] of neighbors) {
      if (rank.get(a)! < rank.get(b)!) edges.push({ a, b, kind });
    }
  }
  return edges;
}
