"""Build everything Kairos takes from Promptuarium.

python -m pipeline.promptuarium.build   (deterministic; run before pipeline.publish)

  content/taxonomy/taxonomy.json          refreshes only the subjects in source.SUBJECTS
  pipeline/bank_src/promptuarium.json     questions
  app/public/notes-data/                  index.json, search.json and one file per page
"""
from __future__ import annotations

import hashlib
import json
import random
import shutil
from collections import Counter

from ..paths import BANK_SRC, ROOT, TAXONOMY_PATH
from ..taxonomy import EXAMS
from .figure import retouch, tree
from .source import EXAM_OF_TRACK, SUBJECTS, chapter_id, load, pages, subject_of, topic_id
from .text import md, undash

OUT_Q = BANK_SRC / "promptuarium.json"
OUT_NOTES = ROOT / "app" / "public" / "notes-data"
KEYS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
AR = ["Both A and R are true, and R explains A", "Both A and R are true, but R does not explain A",
      "A is true, R is false", "A is false, R is true"]
LEVEL = {1: "E", 2: "M", 3: "H"}
# working time per format in seconds (our estimates; only the timed mode and plan durations use them)
SECS = {"TF": 25, "SCQ": 45, "FILL": 35, "MSQ": 60, "ASSERT_REASON": 60, "ORDER": 60, "PAIRS": 70, "NVQ": 90, "WRITE": 480}
SKIP_SECTIONS = {"How to use these notes", "How to use this pack"}  # about the old site, see ATTRIBUTION.md


def _opts(texts: list[str]) -> list[dict]:
    return [{"key": KEYS[i], "text": md(t)} for i, t in enumerate(texts)]


def _shuffled(texts: list[str], seed: str) -> tuple[list[dict], list[str]]:
    """Options in a stable shuffled order that is never already solved, and the key of each original position."""
    idx = list(range(len(texts)))
    rng = random.Random(seed)
    while idx == sorted(idx):
        rng.shuffle(idx)
    return _opts([texts[i] for i in idx]), [KEYS[idx.index(i)] for i in range(len(texts))]


def convert(page: dict, q: dict, sec: int) -> dict:
    t = q["t"]
    seed = f"{page['id']}|{t}|{q.get('q') or q['A'] + '|' + q['R']}|{'|'.join([*q.get('o', []), *q.get('l', []), *q.get('r', [])])}"
    out: dict = {"id": "q_pr" + hashlib.sha256(seed.encode()).hexdigest()[:14]}
    stem = md(q["q"]) if "q" in q else ""
    if t == "mcq":
        out |= {"type": "SCQ", "options": _opts(q["o"]), "answer": {"keys": [KEYS[q["a"]]]}}
    elif t == "multi":
        out |= {"type": "MSQ", "options": _opts(q["o"]), "answer": {"keys": sorted(KEYS[i] for i in q["a"])}}
    elif t == "tf":
        out |= {"type": "TF", "options": _opts(["True", "False"]), "answer": {"keys": ["A" if q["a"] else "B"]}}
    elif t == "ar":
        stem = f"**Assertion (A):** {md(q['A'])}\n\n**Reason (R):** {md(q['R'])}"
        out |= {"type": "ASSERT_REASON", "options": _opts(AR), "answer": {"keys": [KEYS[q["a"]]]}}
    elif t == "num":
        if q.get("u"):
            stem += f"\n\n(Answer in {md(q['u'])}.)"
        out |= {"type": "NVQ", "answer": {"value": q["a"], "tol": q.get("tol") or 0}}
    elif t == "fill":
        out |= {"type": "FILL", "answer": {"texts": list(dict.fromkeys(str(a) for a in q["a"]))}}
    elif t == "match":
        opts, keys = _shuffled(q["r"], seed)
        out |= {"type": "PAIRS", "lefts": [md(x) for x in q["l"]], "options": opts, "answer": {"keys": keys}}
    elif t == "order":
        opts, keys = _shuffled(q["o"], seed)
        out |= {"type": "ORDER", "options": opts, "answer": {"keys": keys}}
    elif t == "write":
        stem += f"\n\n({q['m']} marks)"
        out |= {"type": "WRITE", "points": [md(p) for p in q["pts"]]}
    else:
        raise ValueError(f"unknown question type {t!r}")
    out["stem"] = stem
    if q.get("w"):
        out |= {"solution": md(q["w"]), "solution_source": "in_house"}
    exam = EXAM_OF_TRACK[page["track"]]
    out |= {
        "tax": {"subject": subject_of(page), "chapter": chapter_id(page), "topics": [topic_id(page, sec)]},
        "in_syllabus": {exam: {"2027": True}},
        "difficulty": {"label": LEVEL[q.get("d", 2)], "median_time_s": SECS[out["type"]]},
        "source": {"kind": "authored"},
        "status": "verified",
    }
    return out


def questions() -> tuple[list[dict], Counter]:
    _, notes, banks = load()
    seen: dict[str, str] = {}
    out, stats = [], Counter()
    for p in pages():
        b = banks.get(p["id"])
        if not b:
            continue
        old = [{"t": "mcq", "d": 2, **m} for m in notes[p["id"]].get("practice", [])]
        for q, sec in [(q, q["s"]) for q in b["q"]] + list(zip(old, b["map"], strict=True)):
            c = undash(convert(p, q, sec))
            key = c["tax"]["chapter"].split(".")[0] + "".join((c["stem"] + json.dumps(c.get("options"))).lower().split())
            if key in seen:
                stats["duplicate"] += 1
                continue
            seen[key] = c["id"]
            stats[c["type"]] += 1
            out.append(c)
    return sorted(out, key=lambda q: q["id"]), stats


def taxonomy() -> None:
    data = json.loads(TAXONOMY_PATH.read_text(encoding="utf-8"))
    subs = {sid: {"id": sid, "name": name, "chapters": []} for sid, (name, _) in SUBJECTS.items()}
    for p in pages():
        cid = chapter_id(p)
        if not cid:
            continue
        exam = EXAM_OF_TRACK[p["track"]]
        flags = {"JEE_MAIN": False, "NEET_UG": False, "IAT": False, exam: True}
        subs[subject_of(p)]["chapters"].append({
            "id": cid, "name": p["short"], "class": 12, "exams": flags,
            "topics": [{"id": topic_id(p, i), "name": h} for i, h in enumerate(p["secs"])],
        })
    data["subjects"] = [s for s in data["subjects"] if s["id"] not in subs] + list(subs.values())
    TAXONOMY_PATH.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def _dump(path, obj) -> None:
    path.write_text(json.dumps(undash(obj), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def notes_pages(counts: Counter) -> None:
    cat, notes, banks = load()
    shutil.rmtree(OUT_NOTES, ignore_errors=True)
    OUT_NOTES.mkdir(parents=True)
    tracks = {t["id"]: {"exam": EXAM_OF_TRACK[t["id"]], "title": t["title"], "point": md(t["point"]), "pages": []} for t in cat["tracks"]}
    search = []
    for p in pages():
        n, cards, cid = notes[p["id"]], (banks.get(p["id"]) or {}).get("cards"), chapter_id(p)
        secs = []
        for i, s in enumerate(n.get("sections", [])):
            if s["h"] in SKIP_SECTIONS:
                continue
            sec = {"h": s["h"], "b": [md(x) for x in s["b"]]}
            if cards:
                sec |= {"topic": topic_id(p, i), "gist": md(cards[i]["g"]), "keys": [md(k) for k in cards[i]["k"]]}
            if s.get("trap"):
                sec["trap"] = [md(x) for x in s["trap"]]
            if s.get("l"):
                sec["levels"] = [md(x) for x in s["l"]]
            secs.append(sec)
        page = {"id": p["id"], "exam": EXAM_OF_TRACK[p["track"]], "chapter": cid, "title": n["title"], "point": md(n["point"]),
                "meta": n.get("meta", []), "sections": secs,
                "tables": [{"h": t["h"], "head": t["head"], "rows": [[md(c) for c in r] for r in t["rows"]]} for t in n.get("tables", [])],
                "sheet": [md(x) for x in n.get("sheet", [])],
                "sources": [s for s in n.get("sources", []) if s[1].startswith("https://")]}
        if n.get("figure"):
            t, label = tree(n["figure"]["svg"], p["id"])
            retouch(t, p["id"])
            page["figure"] = {"cap": md(n["figure"]["cap"]), "label": label, "svg": t}
        _dump(OUT_NOTES / f"{p['id']}.json", page)
        tracks[p["track"]]["pages"].append({"id": p["id"], "title": p["short"], "note": p["note"], "chapter": cid,
                                            "secs": [s["h"] for s in secs], "n": counts.get(cid, 0)})
        search += [[p["id"], i, s["h"], " ".join([s.get("gist", ""), *s.get("keys", s["b"])]).strip()] for i, s in enumerate(secs)]
        if page["sheet"]:
            search.append([p["id"], -1, "Revision sheet", " ".join(page["sheet"])])
    _dump(OUT_NOTES / "index.json", {"v": 1, "tracks": list(tracks.values())})
    _dump(OUT_NOTES / "search.json", search)


def main() -> None:
    assert set(EXAM_OF_TRACK.values()) <= set(EXAMS)
    taxonomy()
    qs, stats = questions()
    OUT_Q.write_text(json.dumps(qs, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    notes_pages(Counter(q["tax"]["chapter"] for q in qs))
    print(f"{len(qs)} questions {dict(stats)}; {len(pages())} notes pages")


if __name__ == "__main__":
    main()
