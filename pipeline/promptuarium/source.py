"""Read the Promptuarium snapshot and map its tracks and pages to Kairos exams, subjects and chapters."""
from __future__ import annotations

import gzip
import json
from functools import lru_cache

from ..paths import SOURCES_DIR

SNAPSHOT = SOURCES_DIR / "promptuarium" / "source.json.gz"

# track id -> exam id
EXAM_OF_TRACK = {
    "bhel-it": "BHEL_IT", "mppsc-pre": "MPPSC_PRE", "mppsc-mains": "MPPSC_MAINS", "stats": "STATS",
    "math": "MATH_CORE", "quant": "QUANT", "sql": "SQL",
}
# subject id -> (name, exam id). BHEL and MPPSC Prelims have two parts that their papers treat separately.
SUBJECTS = {
    "BHT": ("Computer Science & IT", "BHEL_IT"),
    "BHA": ("Reasoning, English & GK", "BHEL_IT"),
    "MPG": ("General Studies (Paper I)", "MPPSC_PRE"),
    "MGA": ("Aptitude Test (Paper II)", "MPPSC_PRE"),
    "MPM": ("MPPSC Mains", "MPPSC_MAINS"),
    "STA": ("Statistics", "STATS"),
    "MTH": ("Maths Foundations", "MATH_CORE"),
    "QNT": ("Quantitative Aptitude", "QUANT"),
    "SQL": ("SQL", "SQL"),
}
_SPLIT = {"bhel-it-reason": "BHA", "bhel-it-eng": "BHA", "bhel-it-gk": "BHA", "mppsc-gat": "MGA"}
_DEFAULT = {"bhel-it": "BHT", "mppsc-pre": "MPG", "mppsc-mains": "MPM", "stats": "STA", "math": "MTH", "quant": "QNT", "sql": "SQL"}


@lru_cache(maxsize=1)
def load() -> tuple[dict, dict, dict]:
    """(catalogue, notes by page id, quiz bank by page id)."""
    raw = json.loads(gzip.decompress(SNAPSHOT.read_bytes()))
    cat = raw["js/catalog.js"][0][1][0]
    notes: dict = {}
    banks: dict = {}
    for calls in raw.values():
        for name, args in calls:
            if name == "add":
                notes[args[0]["id"]] = args[0]
            elif name == "bank":
                banks[args[0]["id"]] = args[0]
    return cat, notes, banks


def subject_of(page: dict) -> str:
    return _SPLIT.get(page["id"]) or _DEFAULT[page["track"]]


def chapter_id(page: dict) -> str | None:
    """'bhel-it-cn' -> 'BHT.CN'. None for a track's overview page (it has no questions)."""
    if page["id"] in EXAM_OF_TRACK:
        return None
    return f"{subject_of(page)}.{page['id'].rsplit('-', 1)[1].upper()}"


def topic_id(page: dict, sec: int) -> str:
    return f"{chapter_id(page)}.T{sec + 1:02d}"


def pages() -> list[dict]:
    """Catalogue pages in reading order (the order of each track's subject list)."""
    cat, _, _ = load()
    by_id = {p["id"]: p for p in cat["pages"]}
    out = []
    for t in cat["tracks"]:
        for s in t["subjects"]:
            if s["id"] in by_id:
                out.append({**by_id[s["id"]], "short": s["title"], "note": s.get("note", "")})
    return out
