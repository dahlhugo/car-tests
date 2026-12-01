import hashlib

import httpx
import trafilatura

HEADERS = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) carreviews/0.1",
           # some sites (Autocar) answer 406 to httpx's default "Accept: */*"
           "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"}


def client() -> httpx.Client:
    return httpx.Client(headers=HEADERS, follow_redirects=True, timeout=30)


def fetch(url: str) -> dict:
    """url -> raw_html, text and metadata. Raises if no article text is found."""
    with client() as c:
        resp = c.get(url)
        resp.raise_for_status()
    html = resp.text
    text = trafilatura.extract(html, url=url, include_comments=False, include_tables=True,
                               favor_precision=True)
    if not text:
        raise ValueError(f"no article text extracted from {url}")
    meta = trafilatura.extract_metadata(html, default_url=url)
    return {
        "raw_html": html,
        "text": text,
        "title": meta.title if meta else None,
        "author": meta.author if meta else None,
        "date": meta.date if meta else None,  # "YYYY-MM-DD" or None
        "content_hash": hashlib.sha256(text.encode()).hexdigest(),
    }
