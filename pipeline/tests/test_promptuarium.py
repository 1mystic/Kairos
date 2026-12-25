"""The Promptuarium import: nothing lost, answers consistent, committed output matches a fresh build."""
import json
from collections import Counter

import pytest

from pipeline.promptuarium import build
from pipeline.promptuarium.figure import RETOUCH, retouch, tree
from pipeline.promptuarium.source import SUBJECTS, load, pages
from pipeline.promptuarium.text import md, undash
from pipeline.schema import Question, check_text


@pytest.fixture(scope="module")
def built():
    return build.questions()


def test_every_source_question_is_imported(built):
    qs, stats = built
    _, notes, banks = load()
    total = sum(len(b["q"]) for b in banks.values()) + sum(len(notes[k].get("practice", [])) for k in banks)
    assert len(qs) + stats["duplicate"] == total
    assert stats["duplicate"] <= 1
    # no practice question sits on a page without a bank
    assert all(k in banks for k, n in notes.items() if n.get("practice"))


def test_questions_are_valid_and_ids_unique(built):
    qs, _ = built
    assert len({q["id"] for q in qs}) == len(qs)
    for q in qs:
        Question.model_validate(q)


def test_no_duplicates_within_an_exam(built):
    def key(q):
        return (tuple(q["in_syllabus"]), " ".join(q["stem"].lower().split()), tuple(sorted(o["text"] for o in q.get("options") or [])))
    assert not [k for k, n in Counter(key(q) for q in built[0]).items() if n > 1]


def test_committed_bank_is_fresh(built):
    assert json.loads(build.OUT_Q.read_text(encoding="utf-8")) == built[0]


def test_sequences_round_trip_to_the_source(built):
    """Shuffled options still spell the source order / pairs, and are never shown already solved."""
    by_stem = {(q["stem"], q["type"]): q for q in built[0]}
    _, _, banks = load()
    n = Counter()
    for b in banks.values():
        for s in b["q"]:
            if s["t"] not in ("order", "match"):
                continue
            q = by_stem[(md(s["q"]), "ORDER" if s["t"] == "order" else "PAIRS")]
            text = {o["key"]: o["text"] for o in q["options"]}
            want = s["o"] if s["t"] == "order" else s["r"]
            got = [text[k] for k in q["answer"]["keys"]]
            if sorted(got) == sorted(md(x) for x in want):  # stems like "Match the terms" repeat across pages
                n[s["t"]] += 1
                assert got == [md(x) for x in want]
                assert q["answer"]["keys"] != sorted(q["answer"]["keys"])
    assert n["order"] > 150 and n["match"] > 200


def test_text_conversion():
    assert md("COUNT(*) and $5, a*b*c") == "COUNT(\u2217) and \\$5, a\u2217b\u2217c"
    assert md("**bold** `a * $x` *it*") == "**bold** `a * \\$x` *it*"
    assert not check_text("t", md("x < y and y > z"))
    assert not check_text("t", md("use `<div>` here"))


def test_figures_reject_anything_unexpected():
    ok, label = tree('<svg viewBox="0 0 1 1" aria-label="L"><rect id="a" fill="var(--sig)"/></svg>', "p")
    assert label == "L" and ok[2][0][1] == {"id": "p-a", "fill": "var(--primary)"}
    for bad in ('<svg><script/></svg>', '<svg><rect onclick="x()"/></svg>', '<svg><rect fill="url(http://x)"/></svg>'):
        with pytest.raises(ValueError):
            tree(bad, "p")


def test_every_page_and_subject_is_covered():
    assert len(pages()) == 87
    tax = json.loads(build.TAXONOMY_PATH.read_text(encoding="utf-8"))
    ours = {s["id"]: s for s in tax["subjects"] if s["id"] in SUBJECTS}
    assert set(ours) == set(SUBJECTS) and sum(len(s["chapters"]) for s in ours.values()) == 80


def test_no_em_dash_reaches_a_student():
    assert undash({"a": ["\u2014", "west \u2014 Jhabua", "a\u2014b"]}) == {"a": ["n/a", "west: Jhabua", "a: b"]}
    files = [*build.OUT_NOTES.glob("*.json"), *(build.TAXONOMY_PATH.parents[2] / "pipeline" / "bank_src").glob("*.json")]
    assert len(files) > 85
    assert [f.name for f in files if "\u2014" in (t := f.read_text(encoding="utf-8")) or "\\u2014" in t] == []


def test_figure_fixes_fail_loudly_when_the_source_changes():
    svg = ["svg", {"viewBox": "0 0 1 1"}, [["text", {"x": "1", "y": "2"}, ["O"]]]]
    retouch(svg, "quant-geom")
    assert svg[1]["viewBox"] == RETOUCH["quant-geom"]["view"] and svg[2][0][1] == {"x": "353", "y": "197"}
    with pytest.raises(ValueError, match="not found"):
        retouch(["svg", {}, []], "quant-geom")
