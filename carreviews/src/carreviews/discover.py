"""Find candidate test articles for a car model on one publication."""
import gzip
import logging
import os
import re
import xml.etree.ElementTree as ET

import httpx

from . import llm
from .db import Article, now
from .fetch import client

log = logging.getLogger(__name__)

# shortcut: caps keep huge news sitemaps and free LLM limits in check; raise when sites miss tests
MAX_SITEMAPS = 300
MAX_CANDIDATES = 50


def _alnum(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.casefold())


def url_matches(url: str, car_model: str) -> bool:
    """All model words (make excluded, URLs often omit it) appear in the URL path.
    Separators are ignored so "ex30" also matches "ex-30"."""
    words = car_model.split()
    tokens = [_alnum(w) for w in (words[1:] or words)]
    path = _alnum(httpx.URL(url).path)
    return all(t and t in path for t in tokens)


def parse_sitemap(data: bytes) -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    """-> (child sitemaps, page urls), each as (loc, lastmod)."""
    if data[:2] == b"\x1f\x8b":
        data = gzip.decompress(data)
    children, pages = [], []
    for el in ET.fromstring(data):
        kind = el.tag.rsplit("}", 1)[-1]
        fields = {c.tag.rsplit("}", 1)[-1]: (c.text or "").strip() for c in el}
        if fields.get("loc"):
            entry = (fields["loc"], fields.get("lastmod", ""))
            (children if kind == "sitemap" else pages).append(entry)
    return children, pages


def sitemap_roots(c: httpx.Client, source: dict, pub) -> list[str]:
    if source.get("sitemap"):
        return [source["sitemap"]]
    if pub.sitemap_urls:
        return pub.sitemap_urls
    base = source["url"].rstrip("/")
    roots = []
    try:
        resp = c.get(f"{base}/robots.txt")
        if resp.status_code == 200:
            roots = [line.split(":", 1)[1].strip() for line in resp.text.splitlines()
                     if line.lower().startswith("sitemap:")]
    except httpx.HTTPError as e:
        log.warning("%s: robots.txt failed: %s", source["name"], e)
    return roots or [f"{base}/sitemap.xml"]


def sitemap_candidates(c: httpx.Client, roots: list[str], car_model: str) -> list[dict]:
    queue, seen, found = list(roots), set(), []
    while queue and len(seen) < MAX_SITEMAPS:
        url = queue.pop(0)
        if url in seen:
            continue
        seen.add(url)
        try:
            resp = c.get(url)
            resp.raise_for_status()
            children, pages = parse_sitemap(resp.content)
        except (httpx.HTTPError, ET.ParseError, OSError) as e:
            log.warning("sitemap %s failed: %s", url, e)
            continue
        # newest first, so the cap drops old archive sitemaps
        queue += [loc for loc, _ in sorted(children, key=lambda x: x[1], reverse=True)]
        found += [{"url": loc, "lastmod": lastmod} for loc, lastmod in pages
                  if url_matches(loc, car_model)]
    found.sort(key=lambda x: x["lastmod"], reverse=True)
    return found


def tavily_candidates(cfg: dict, source: dict, query: str) -> list[dict]:
    key = os.environ.get("TAVILY_API_KEY")
    if not key:
        raise SystemExit("TAVILY_API_KEY is not set (put it in .env, or set search provider to none)")
    resp = httpx.post("https://api.tavily.com/search", timeout=60,
                      headers={"Authorization": f"Bearer {key}"},
                      json={"query": query, "max_results": cfg["search"]["max_results"],
                            "include_domains": [source["domain"]]})
    resp.raise_for_status()
    return [{"url": r["url"], "title": r.get("title")} for r in resp.json().get("results", [])]


def discover(session, cfg: dict, run, source: dict, pub, car_model: str) -> list[Article]:
    """Sitemap first, search API fallback, then one LLM call to filter.
    Returns the newly discovered articles (rejected ones are stored too)."""
    via, query = "sitemap", None
    with client() as c:
        roots = sitemap_roots(c, source, pub)
        candidates = sitemap_candidates(c, roots, car_model)
    pub.sitemap_urls = roots

    provider = cfg["search"]["provider"]
    if not candidates and provider != "none":
        if provider != "tavily":
            raise SystemExit(f"unknown search provider {provider!r}")
        via, query = "tavily", f"site:{source['domain']} {car_model} test"
        candidates = tavily_candidates(cfg, source, query)

    known = {u for (u,) in session.query(Article.url)
             .filter(Article.url.in_([x["url"] for x in candidates]))}
    candidates = list({x["url"]: x for x in candidates if x["url"] not in known}.values())
    candidates = candidates[:MAX_CANDIDATES]
    log.info("%s: %d new candidates via %s", source["name"], len(candidates), via)
    if not candidates:
        return []

    result, _ = llm.filter_candidates(cfg, car_model, candidates)
    accepted = set(result.accepted_urls)
    articles = []
    for x in candidates:
        article = Article(publication_id=pub.id, url=x["url"], title=x.get("title"),
                          language=source["language"], discovered_via=via,
                          search_query=query, run_id=run.id,
                          status="discovered" if x["url"] in accepted else "rejected_candidate")
        session.add(article)
        if x["url"] in accepted:
            articles.append(article)
    pub.last_checked_at, pub.fail_count = now(), 0
    session.commit()
    log.info("%s: %d accepted, %d rejected", source["name"], len(articles),
             len(candidates) - len(articles))
    return articles
