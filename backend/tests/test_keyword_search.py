from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api import lab
from app.models.schemas import SourceEvidence


def fake_passages(document_id):
    texts = {
        "d1": ["Employees receive 20 days of annual leave.", "Remote work is allowed 2 days per week."],
        "d2": ["Employees receive 25 days of annual leave per year.", "Probation lasts six months."],
    }[document_id]
    return [SourceEvidence(chunk_id=f"{document_id}-{i}", document_id=document_id, filename=f"{document_id}.txt",
                           page=i + 1, section=None, evidence=t) for i, t in enumerate(texts)]


@pytest.fixture
def workspace(monkeypatch):
    docs = [SimpleNamespace(document_id="d1"), SimpleNamespace(document_id="d2")]
    monkeypatch.setattr(lab, "store", SimpleNamespace(get_all_documents=lambda: docs))
    monkeypatch.setattr(lab, "passages", fake_passages)


def test_phrase_matches_rank_first_and_cite_the_page(workspace):
    hits = lab.keyword_search("annual leave per year")
    assert hits[0]["source"]["chunk_id"] == "d2-0"
    assert hits[0]["exact_phrase"] is True
    assert hits[1]["source"]["chunk_id"] == "d1-0"
    assert set(hits[1]["matched_terms"]) == {"annual", "leave"}


def test_single_word_and_limit(workspace):
    assert [h["source"]["chunk_id"] for h in lab.keyword_search("remote")] == ["d1-1"]
    assert len(lab.keyword_search("employees", limit=1)) == 1
    assert lab.keyword_search("stock options") == []


def test_rejects_empty_and_long_queries(workspace):
    with pytest.raises(HTTPException):
        lab.keyword_search("  a ! ")
    with pytest.raises(HTTPException):
        lab.search_documents("x" * 201)
