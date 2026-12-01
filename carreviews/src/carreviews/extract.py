"""article -> review/findings/measurements, with quote verification against raw_text."""
import logging
import re
import unicodedata
from datetime import datetime, timezone

from . import llm
from .db import Article, Finding, Measurement, Review, now
from .fetch import fetch
from .resolve import resolve

log = logging.getLogger(__name__)

_CHARS = str.maketrans({
    "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u201b": "'", "\u2039": "'", "\u203a": "'",
    "\u00b4": "'", "`": "'", "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u201f": '"',
    "\u00ab": '"', "\u00bb": '"', "\u2010": "-", "\u2011": "-", "\u2012": "-", "\u2013": "-",
    "\u2014": "-", "\u2212": "-", "\u00ad": None,
})
_EDGES = " \"'[](),.;:!?-"


def normalize(s: str) -> str:
    """NFKC (nbsp -> space, ellipsis -> ...), plain quotes/dashes, one space, casefold."""
    s = unicodedata.normalize("NFKC", s).translate(_CHARS)
    return re.sub(r"\s+", " ", s).strip().casefold()


def quote_found(quote: str, text: str) -> bool:
    """Normalized substring match. "..." in a quote marks an elision: the parts
    must appear in order."""
    parts = [p.strip(_EDGES) for p in normalize(quote).split("...")]
    parts = [p for p in parts if p]
    haystack, pos = normalize(text), 0
    for part in parts:
        i = haystack.find(part, pos)
        if i < 0:
            return False
        pos = i + len(part)
    return bool(parts)


def number_in(value: float, quote: str) -> bool:
    """The measured value must appear in its own quote ("5,1 s", "1 234 km", "1,234 km")."""
    raw = unicodedata.normalize("NFKC", quote)
    joined = re.sub(r"(?<=\d)[\s,.](?=\d{3}\b)", "", raw)
    numbers = re.findall(r"\d+(?:[.,]\d+)?", raw) + re.findall(r"\d+(?:[.,]\d+)?", joined)
    return any(abs(float(n.replace(",", ".")) - abs(value)) < 1e-6 for n in numbers)


def _published(date: str | None) -> datetime | None:
    try:
        return datetime.fromisoformat(date).replace(tzinfo=timezone.utc) if date else None
    except ValueError:
        return None


def ingest(session, cfg: dict, run, article: Article, source: dict) -> None:
    """fetch (if not stored yet) -> classify -> extract -> verify -> resolve -> save.
    Errors mark the article failed and are logged; the batch carries on."""
    url = article.url
    try:
        if article.raw_text is None:
            page = fetch(url)
            article.raw_text, article.content_hash = page["text"], page["content_hash"]
            article.title = page["title"] or article.title
            article.author = page["author"]
            article.published_at = _published(page["date"])
            article.fetched_at, article.status = now(), "fetched"
            session.commit()
        extract_article(session, cfg, run, article, source)
    except Exception:
        session.rollback()
        log.exception("ingest failed: %s", url)
        article.status = "failed"
        session.commit()


def extract_article(session, cfg: dict, run, article: Article, source: dict) -> Review | None:
    cls, _ = llm.classify(cfg, article.title, article.raw_text)
    if not cls.is_review:
        log.info("not a review: %s", article.url)
        article.status = "not_a_review"
        session.commit()
        return None

    ext, model_used = llm.extract(cfg, article.title, article.raw_text)
    variant = resolve(session, ext, source["market"])

    # milestone 1 data is disposable: re-extraction replaces the previous review
    if article.review is not None:
        session.delete(article.review)
        session.flush()
        session.expire(article, ["review"])

    text = article.raw_text
    review = Review(
        article=article, variant=variant, score=ext.score, score_scale=ext.score_scale,
        model_year=ext.model_year, price_local=ext.price_local,
        summary_tldr_en=ext.summary_tldr_en, summary_en=ext.summary_en,
        run_id=run.id, llm_model=model_used,
        findings=[Finding(**f.model_dump(), quote_verified=quote_found(f.quote_original, text))
                  for f in ext.findings],
        measurements=[Measurement(**m.model_dump(),
                                  quote_verified=quote_found(m.quote_original, text)
                                  and number_in(m.value, m.quote_original))
                      for m in ext.measurements],
    )
    session.add(review)
    for row in review.findings + review.measurements:
        if not row.quote_verified:
            log.warning("unverified quote (%s, %s): %r", article.url,
                        getattr(row, "topic", None) or row.metric, row.quote_original)
    article.status = "extracted"
    session.commit()
    log.info("extracted %s: %s %s (%s), %d findings, %d measurements, model %s",
             article.url, ext.make, ext.model, ext.variant, len(review.findings),
             len(review.measurements), model_used)
    return review
