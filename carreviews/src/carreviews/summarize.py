"""findings -> topic summaries -> overall summary (tldr/short/detailed), all cited [rN]."""
import logging
import re
from collections import defaultdict

from sqlalchemy import func

from . import llm
from .db import CarModel, ModelSummary, Review, Variant

log = logging.getLogger(__name__)

CITATION = re.compile(r"\[r(\d+)\]")
LEVELS = ("tldr", "short", "detailed")


def check_citations(text: str, allowed: set[int]) -> str | None:
    """Error message, or None if every sentence cites only known review ids."""
    if not text:
        return "empty summary"
    unknown = {int(n) for n in CITATION.findall(text)} - allowed
    if unknown:
        return f"unknown review ids {sorted(unknown)}; only use {sorted(allowed)}"
    # "Sentence. [r3]" -> "Sentence [r3]." so the marker stays with its sentence
    text = re.sub(r"([.!?])((?:\s*\[r\d+\])+)", r"\2\1", text)
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+|\n+", text) if s.strip()]
    uncited = [s for s in sentences if not CITATION.search(s)]
    if uncited:
        return "sentences without a [rN] citation: " + " | ".join(uncited[:3])
    return None


def _save(session, model, run, scope, scope_key, level, text, review_ids, llm_model):
    latest = (session.query(func.max(ModelSummary.version))
              .filter_by(model_id=model.id, scope=scope, scope_key=scope_key,
                         level=level, language="en").scalar())
    session.add(ModelSummary(model_id=model.id, scope=scope, scope_key=scope_key, level=level,
                             language="en", text=text, review_ids=sorted(review_ids),
                             version=(latest or 0) + 1, run_id=run.id, llm_model=llm_model))
    session.commit()


def summarize(session, cfg: dict, run, slug: str) -> None:
    model = session.query(CarModel).filter_by(slug=slug).one_or_none()
    if model is None:
        raise SystemExit(f"no model with slug {slug!r}")
    reviews = (session.query(Review).join(Variant)
               .filter(Variant.model_id == model.id).order_by(Review.id).all())
    if not reviews:
        raise SystemExit(f"no reviews stored for {slug}")
    car = f"{model.make} {model.model}"

    def source(r: Review) -> str:
        return f"[r{r.id}] {r.article.publication.name} ({r.variant.market}, {r.variant.trim})"

    by_topic = defaultdict(list)
    for r in reviews:
        for f in r.findings:
            if f.quote_verified:  # unverified findings never reach a summary
                by_topic[f.topic].append((r, f))

    topic_texts = []
    for topic, items in sorted(by_topic.items()):
        allowed = {r.id for r, _ in items}
        material = "\n".join(f"{source(r)}, sentiment {f.sentiment:+d}: {f.text_en} "
                             f"Quote: \"{f.quote_en}\"" for r, f in items)
        try:
            text, used = llm.summarize(
                cfg, f"Task: topic\nCar: {car}\nTopic: {topic}\n\nFindings:\n{material}",
                lambda t: check_citations(t, allowed))
        except RuntimeError:
            log.exception("topic %s skipped", topic)
            continue
        _save(session, model, run, "topic", topic, "short", text, allowed, used)
        topic_texts.append(f"Topic {topic}: {text}")
        log.info("topic %s: %d findings from %d reviews", topic, len(items), len(allowed))

    allowed = {r.id for r in reviews}
    verdicts = "\n".join(f"{source(r)}, score {r.score or '-'}/{r.score_scale or '-'}: "
                         f"{r.summary_tldr_en}" for r in reviews)
    material = f"Verdicts:\n{verdicts}\n\nTopic summaries:\n" + "\n\n".join(topic_texts)
    for level in LEVELS:
        text, used = llm.summarize(
            cfg, f"Task: overall\nLevel: {level}\nCar: {car}\n\n{material}",
            lambda t: check_citations(t, allowed))
        _save(session, model, run, "overall", None, level, text, allowed, used)
        log.info("overall %s saved", level)
