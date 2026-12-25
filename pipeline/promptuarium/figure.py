"""SVG figure -> plain JSON tree ``[tag, {attr: value}, [children | text]]``, keeping only whitelisted tags and attributes.

The app builds React elements from the tree (app/src/notes/Figure.tsx), so no markup string is ever injected.
"""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET

TAGS = {"svg", "g", "text", "tspan", "rect", "path", "circle", "ellipse", "line", "polygon", "polyline", "marker", "defs"}
ATTRS = {
    "viewBox", "x", "y", "x1", "y1", "x2", "y2", "dx", "dy", "width", "height", "rx", "ry", "cx", "cy", "r", "d", "points", "transform",
    "fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "opacity",
    "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline", "id", "refX", "refY", "markerWidth", "markerHeight",
    "orient", "marker-end", "marker-start", "paint-order",
}
_VARS = {"var(--sig)": "var(--primary)", "var(--mute)": "var(--slate)", "var(--bg)": "var(--surface)", "var(--bg, #fff)": "var(--surface)"}
_SAFE = re.compile(r"^(?:[\w\s.,#%()+-]*|var\(--(?:primary|slate|surface)\)|url\(#[\w-]+\))$")


def tree(svg: str, prefix: str) -> tuple[list, str]:
    """(tree, accessible label). ids are prefixed so several figures can share a page."""
    def walk(el: ET.Element) -> list:
        tag = el.tag.split("}")[-1]
        if tag not in TAGS:
            raise ValueError(f"{prefix}: figure tag <{tag}> not allowed")
        attrs = {}
        for k, v in el.attrib.items():
            if k in ("role", "aria-label", "aria-hidden"):
                continue
            v = _VARS.get(v.strip(), v.strip())
            if k == "id":
                v = f"{prefix}-{v}"
            v = re.sub(r"url\(#([\w-]+)\)", lambda m: f"url(#{prefix}-{m[1]})", v)
            if k not in ATTRS or not _SAFE.match(v):
                raise ValueError(f"{prefix}: figure attribute {k}={v!r} not allowed")
            attrs[k] = v
        kids: list = [el.text] if el.text and el.text.strip() else []
        for c in el:
            kids.append(walk(c))
            if c.tail and c.tail.strip():
                kids.append(c.tail)
        return [tag, attrs, kids]

    root = ET.fromstring(svg)
    return walk(root), root.attrib.get("aria-label", "")


# Labels that ran out of their box, off the drawing, over each other or across a line in the source figures.
# {page: {"view": viewBox, "text": {label: {attr: value, "lines": [split label]}}, "geom": {shape: {attr: value}}}}
# A shape is named by its d (path), points (polyline), "x1 y1 x2 y2" (line) or "x y" (rect).
_SMALL = {"font-size": "10.5"}
_HALO = {"paint-order": "stroke", "stroke": "var(--surface)", "stroke-width": "5"}  # for a label that has to sit on contour lines
_INK = {"fill": "currentColor", "stroke": "none"}


def _box(y: int, name: str, rule: str) -> dict:
    return {name: {"y": str(y + 17)}, rule: {"y": str(y + 34)}}


RETOUCH: dict[str, dict] = {
    "bhel-it-dbms": {"view": "0 -2 762 232", "geom": {
        "590 0": {"height": "42"}, "445 30": {"y": "46", "height": "42"}, "290 70": {"y": "92", "height": "42"},
        "145 110": {"y": "138", "height": "42"}, "0 150": {"y": "184", "height": "42"}}, "text": {
        **_box(0, "4NF", "no non-trivial MVD"), **_box(46, "BCNF", "X\u2192A: X is a superkey"),
        **_box(92, "3NF", "X\u2192A: X superkey or A prime"), **_box(138, "2NF", "no partial dep. on a CK"), **_box(184, "1NF", "atomic values only")}},
    "bhel-it-dsa": {"geom": {"380 40 220 100": {"x1": "361.3", "y1": "47"}, "380 40 540 100": {"x1": "398.7", "y1": "47"}},
                    "text": {"1": {"x": "190"}}},
    "bhel-it-toc": {"text": {"analysis = front end": {"x": "246"}, "synthesis = back end": {"x": "586", "text-anchor": "start"}}},
    "math": {"text": {"Combinatorics, asymptotics": {"font-size": "11"}}},
    "math-fourier": {"geom": {"M270 120H500": {"d": "M290 120H470"}}},
    "math-linalg1": {"text": {"I": {"x": "78", "y": "148"}}},
    "math-numer": {"text": {"x\u2082 \u2248 1.431": {"x": "285", "y": "226"}}},
    "math-optim": {"view": "0 0 760 250", "text": {
        "x\u2080": {"x": "133", "y": "50", "text-anchor": "end"}, "x* (minimum)": {"x": "390", "y": "141", **_HALO},
        "f(x) = \u00bd(x\u2081\u00b2 + 10 x\u2082\u00b2) style: \u03ba = \u03bbmax / \u03bbmin large \u21d2 slow, zigzag": {"y": "241"}}},
    "math-probml": {"text": {"posterior p(\u03b8 | D) \u221d p(D | \u03b8) p(\u03b8)": {"x": "428", "y": "26"}}},
    "math-quantum": {"view": "60 0 740 250", "text": {"|+\u27e9 (+x)": {"x": "274", "y": "178", "text-anchor": "end"}, "\u03c6": {"x": "388", "y": "139"}}},
    "mm-econ1": {"geom": {"M610 48V8": {"d": "M582 48V8"}, "M610 168V210": {"d": "M582 168V210"}}, "text": {
        k: {"x": "594"} for k in ("banks borrow", "banks park surplus", "(no collateral)")}},
    "mm-econ2": {"text": {"Median": {"x": "268", "y": "56", "text-anchor": "start"}, "Mean": {"x": "352", "y": "112", "text-anchor": "start"}}},
    "mm-geo2": {"geom": {"M430 150C430 135 430 135 430 124": {"d": "M465 150V124"}, "M430 80C430 60 450 54 470 54": {"d": "M465 82V56"}},
                "text": {k: _INK for k in ("Mitigation", "Preparedness", "Response", "Recovery")}},
    "mm-polity1": {"text": {
        "1951 / Sajjan Singh 1965": _SMALL, "1967, FR not amendable": _SMALL,
        "Parliament may amend FR": {"lines": ["Parliament may", "amend FR"]},
        "Amendment is \u201claw\u201d under Art 13": {"lines": ["Amendment is \u201claw\u201d", "under Art 13"]},
        "Amend, but not the basic structure": {"lines": ["Amend, but not the", "basic structure"]},
        "Struck Art 368(4),(5)": {"lines": ["Struck Art", "368(4),(5)"]},
        "Post-1973 Ninth Sch. laws reviewable": {"lines": ["Post-1973 Ninth Sch.", "laws reviewable"]}}},
    "mppsc-ancient": {"view": "-10 0 790 210", "text": {
        "Mahajanapadas \u00b7 Buddha": {"y": "49", "lines": ["Mahajanapadas,", "Buddha"]}}},
    "mppsc-economy": {"text": {"LAF corridor": {"x": "82", "y": "134", "text-anchor": "start"}, "CPI vs 4% target": {"x": "678", "y": "138", "text-anchor": "end"}}},
    "mppsc-gat": {"view": "-30 0 760 230", "geom": {
        "M100 60L520 151": {"d": "M100 60L308.5 105.2M351.5 114.5L520 151"},
        "M100 160L520 69": {"d": "M100 160L308.5 114.8M351.5 105.5L520 69"}}},
    "mppsc-mpgeo": {"view": "0 0 775 240", "text": {
        "Vindhyan scarp / Kaimur": {"x": "372", "y": "119"}, "Satpura\u2013Maikal": {"y": "164"}, "Narmada": {"x": "300", "y": "133"},
        "Chambal \u2192 Yamuna": {"x": "260", "y": "26"}, "Son": {"x": "743", "y": "46"}, "Tapti (from Multai)": {"x": "232", "y": "199"},
        "Dhupgarh 1,350 m": {"x": "438", "y": "164"}, "Bundelkhand \u2191": {"x": "452", "y": "84"}, "Amarkantak": {"x": "612", "y": "133"},
        "Baghelkhand \u2192": {"x": "608", "y": "98"},
        "Gird (north, Gwalior\u2013Chambal)": {"x": "250", "y": "78", "lines": ["Gird (north,", "Gwalior\u2013Chambal)"]}}},
    "mppsc-tribes": {"text": {
        "Khandwa \u00b7 Burhanpur \u00b7 Betul \u00b7 Harda": {"y": "216", "lines": ["Khandwa \u00b7 Burhanpur", "Betul \u00b7 Harda"]},
        "Patalkot (Chhindwara) \u00b7 Jabalpur": {"y": "216", "lines": ["Patalkot (Chhindwara)", "Jabalpur"]},
        "Centre / Satpura / Mahakoshal \u2192": _SMALL}},
    "quant-advq": {"view": "70 0 760 245"},
    "quant-algebra": {"geom": {"M125 30V215": {"d": "M125 30V194"}}, "text": {"vertex": {"x": "157", "y": "192"}, "min > 0": {"x": "134", "y": "135"}}},
    "quant-arith1": {"geom": {
        "M170 58L590 162": {"d": "M170 58L358.6 104.7M401.4 115.3L590 162"}, "M170 162L590 58": {"d": "M170 162L358.6 115.3M401.4 104.7L590 58"}}},
    "quant-geom": {"view": "35 0 760 260", "text": {"O": {"x": "353", "y": "197"}}},
    "sql-joins": {"view": "0 0 785 190"},
    "stats-corr": {"text": {"Both lines pass through the mean point. Slopes: byx (y on x) and 1/bxy (x on y).": {
        "x": "440", "y": "180", "lines": ["Both lines pass through the mean point.", "Slopes: byx (y on x) and 1/bxy (x on y)."]}}},
    "stats-dist": {"view": "0 -14 760 264", "text": {"n\u2192\u221e (np, nq large)": {"y": "5"}, "Z/\u221a(\u03c7\u00b2/n)": {"x": "492", "y": "192"}}},
    "stats-doe": {"view": "20 0 780 232"},
    "stats-linmod": {"text": {"column space C(X)": {"x": "162", "y": "194"}, "e \u27c2 C(X): X\u2032e = 0": {"x": "500"},
                              "\u2016y\u2016\u00b2 = \u2016\u0177\u2016\u00b2 + \u2016e\u2016\u00b2": {"x": "372", "y": "84", "text-anchor": "end"}}},
    "stats-sporde": {"text": {"out of control: assignable cause": {"x": "616", "y": "26", "text-anchor": "end"}}},
    "stats-test": {"view": "0 0 760 262", "text": {
        "\u2190 accept H\u2080": {"x": "330", "y": "252"}, "reject H\u2080 \u2192": {"x": "350", "y": "252", "text-anchor": "start"},
        "power = 1 \u2212 \u03b2": {"x": "548"}, "P(reject | H\u2081)": {"x": "548"}}},
}
_NAMED_BY = {"path": ("d",), "polyline": ("points",), "line": ("x1", "y1", "x2", "y2"), "rect": ("x", "y")}


def retouch(root: list, page: str) -> None:
    """Apply the fixes above in place. Raises when a label or shape is gone, so a changed source cannot silently lose its fix."""
    fix = RETOUCH.get(page, {})
    if "view" in fix:
        root[1]["viewBox"] = fix["view"]
    text, geom = fix.get("text", {}), fix.get("geom", {})
    todo = set(text) | set(geom)

    def walk(n: list) -> None:
        tag, attrs, kids = n
        if tag == "text" and (key := "".join(k for k in kids if isinstance(k, str)).strip()) in text:
            attrs |= {k: v for k, v in text[key].items() if k != "lines"}
            if "lines" in text[key]:
                n[2] = [["tspan", {"x": attrs["x"], "dy": "15" if i else "0"}, [t]] for i, t in enumerate(text[key]["lines"])]
            todo.discard(key)
        elif tag in _NAMED_BY and (key := " ".join(attrs.get(a, "") for a in _NAMED_BY[tag])) in geom:
            attrs |= geom[key]
            todo.discard(key)
        for c in kids:
            if isinstance(c, list):
                walk(c)

    walk(root)
    if todo:
        raise ValueError(f"{page}: figure parts not found: {sorted(todo)}")
