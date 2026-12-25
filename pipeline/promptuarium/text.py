"""Promptuarium inline marks -> Kairos markdown.

The source knows only **bold**, `code` and *italic*; everything else is literal. Kairos markdown also gives meaning to
`$` (math) and is looser about `*`, and its validator rejects anything shaped like an HTML tag, so those are neutralised.
"""
from __future__ import annotations

import re

_CODE = re.compile(r"`([^`]+)`")
_BOLD = re.compile(r"\*\*(.+?)\*\*")
_ITAL = re.compile(r"(^|\s)\*([A-Za-z][^*]*?[A-Za-z.])\*(?=[\s).,;:]|$)")
_TAG = re.compile(r"<(?=\s*/?\s*[A-Za-z!][^>]*>)")
STAR = "\u2217"  # ∗, a literal asterisk outside code
_O, _C = "\ue010", "\ue011"


def undash(x):
    """House style: no em dashes. Applied to every string of the output, never to the seeds that make question ids."""
    if isinstance(x, dict):
        return {k: undash(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [undash(v) for v in x]
    if not isinstance(x, str) or "\u2014" not in x:
        return x
    if x.strip() == "\u2014":  # an empty table cell
        return "n/a"
    x = re.sub(r"(^|, )\u2014 ", "\\1\u2013 ", x)  # the symbol itself, in a legend
    x = re.sub(r" \u2014 (?=i\.e\.|a |what )", ", ", x)
    return re.sub(r"\s*\u2014\s*", ": ", x)


def md(s: str) -> str:
    keep: list[str] = []

    def stash(x: str) -> str:
        keep.append(x)
        return f"{_O}{len(keep) - 1}{_C}"

    s = " ".join(s.split())
    s = _CODE.sub(lambda m: stash("`" + m[1].replace("$", "\\$") + "`"), s)
    s = s.replace("$", "\\$")
    s = _BOLD.sub(lambda m: stash("**") + m[1].strip() + stash("**"), s)
    s = _ITAL.sub(lambda m: m[1] + stash("*") + m[2] + stash("*"), s)
    s = s.replace("*", STAR)
    while _TAG.search(s):  # "x < y and y > z" looks like a tag: set the sign as math
        s = _TAG.sub("$<$", s, count=1)
    s = re.sub(r"^([-+]) ", lambda m: ("\u2212" if m[1] == "-" else "+") + " ", s)  # not a list item
    return re.sub(f"{_O}(\\d+){_C}", lambda m: keep[int(m[1])], s)
