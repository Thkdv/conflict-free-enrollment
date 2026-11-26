"""SPEC §7 — timetable.py: the weekly grid."""
from timetable import build_grid, course_colors, render_timetable


def _schedule_1(sec):
    return [sec("CS101-A"), sec("CS102-B"), sec("MATH101-A"), sec("ENG101-A")]


def test_grid_shape(sec):
    g = build_grid(_schedule_1(sec))
    assert list(g.columns) == ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    assert g.index[0] == "07:00" and g.index[-1] == "18:30"
    assert len(g.index) == 24


def test_grid_cells(sec):
    g = build_grid(_schedule_1(sec))
    assert g.loc["08:00", "Mon"] == "CS101-A · Rm 301"
    assert g.loc["09:00", "Wed"] == "CS101-A · Rm 301"
    assert g.loc["09:30", "Mon"] == ""                      # CS101-A ends at 09:30
    assert g.loc["13:00", "Tue"] == "CS102-B · Rm 303"
    assert g.loc["10:30", "Fri"] == "ENG101-A · Rm 105"
    assert g.loc["11:00", "Fri"] == ""
    assert (g["Sat"] == "").all()


def test_course_colors_stable():
    a = course_colors(["CS101", "CS102", "MATH101"])
    b = course_colors(["CS101", "CS102", "MATH101"])
    assert a == b and len(set(a.values())) == 3


def test_render_returns_figure(sec):
    import matplotlib
    matplotlib.use("Agg")
    from matplotlib.figure import Figure
    assert isinstance(render_timetable(_schedule_1(sec)), Figure)
