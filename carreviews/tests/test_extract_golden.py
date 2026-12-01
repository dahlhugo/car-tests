"""Runs the pinned extract model on saved articles. Makes real LLM calls: run by hand
when prompts change, with CARREVIEWS_GOLDEN=1 and a pinned [llm.extract] model.

Fixture format, tests/fixtures/<name>.json next to <name>.txt (the article's raw_text):
{"title": "...", "expected": {"make": "Volvo", "model": "EX30", "score": "4",
  "measurements": [{"value": 312, "is_manufacturer_claim": false}]}}
"""
import json
import os
from pathlib import Path

import pytest

from carreviews import config, llm
from carreviews.extract import number_in, quote_found

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = sorted((ROOT / "tests" / "fixtures").glob("*.json"))

pytestmark = pytest.mark.skipif(os.environ.get("CARREVIEWS_GOLDEN") != "1",
                                reason="golden tests call the LLM; set CARREVIEWS_GOLDEN=1")


@pytest.fixture(scope="module")
def cfg():
    cfg = config.load(str(ROOT / "carreviews.toml"))
    model = cfg["llm"]["extract"]["model"]
    if model == "openrouter/free":
        pytest.fail("pin a specific model in [llm.extract] (or --extract-model) for golden tests")
    return cfg


@pytest.mark.parametrize("fixture", FIXTURES, ids=[f.stem for f in FIXTURES])
def test_golden(cfg, fixture):
    spec = json.loads(fixture.read_text())
    text = fixture.with_suffix(".txt").read_text()
    expected = spec["expected"]
    ext, model_used = llm.extract(cfg, spec.get("title"), text)

    assert ext.make.casefold() == expected["make"].casefold(), model_used
    assert ext.model.casefold() == expected["model"].casefold(), model_used
    if "score" in expected:
        assert ext.score == expected["score"], model_used
    for want in expected.get("measurements", []):
        hits = [m for m in ext.measurements
                if abs(m.value - want["value"]) < 1e-6
                and m.is_manufacturer_claim == want["is_manufacturer_claim"]
                and quote_found(m.quote_original, text) and number_in(m.value, m.quote_original)]
        assert hits, f"missing verified measurement {want} ({model_used})"
