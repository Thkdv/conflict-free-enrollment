"""The conflict relation K ⊆ S × S [paper §3.1].

K is symmetric and irreflexive. Intervals are half-open in effect (strict <), so
back-to-back classes (one ends 11:30, the next starts 11:30) do not conflict.
"""
from __future__ import annotations

from models import DAYS, Meeting, Section


def meetings_overlap(m: Meeting, n: Meeting) -> bool:
    """m.day = n.day ∧ m.start < n.end ∧ n.start < m.end"""
    return m.day == n.day and m.start < n.end and n.start < m.end


def overlap(a: Section, b: Section) -> bool:
    """(a, b) ∈ K ⇔ a ≠ b ∧ ∃m ∈ a, n ∈ b: meetings_overlap(m, n)"""
    if a == b:
        return False
    for m in a.meetings:
        for n in b.meetings:
            if meetings_overlap(m, n):
                return True
    return False


def overlap_windows(a: Section, b: Section) -> list[tuple[str, int, int]]:
    """W(a, b) = {(d, max(m.start, n.start), min(m.end, n.end)) : m ∈ a, n ∈ b, meetings_overlap(m, n)}

    Listed in DAYS order, then by start time.
    """
    if a == b:
        return []
    windows = []
    for m in a.meetings:
        for n in b.meetings:
            if meetings_overlap(m, n):
                windows.append((m.day, max(m.start, n.start), min(m.end, n.end)))
    # Stable sort by (day index, start, end) — no randomness, same input gives same order.
    windows.sort(key=lambda w: (DAYS.index(w[0]), w[1], w[2]))
    return windows


def conflict_pairs(sections: list[Section]) -> list[tuple[Section, Section]]:
    """K ∩ (X × X) for X = sections, each pair once as (sections[i], sections[j]) with i < j.  O(n²)."""
    pairs = []
    for i in range(len(sections)):
        for j in range(i + 1, len(sections)):
            if overlap(sections[i], sections[j]):
                pairs.append((sections[i], sections[j]))
    return pairs
