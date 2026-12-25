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
    "orient", "marker-end", "marker-start",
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
