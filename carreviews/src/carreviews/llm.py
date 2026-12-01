"""OpenRouter calls. Every function returns (result, actual_model_used)."""
import json
import logging
import os

from openai import OpenAI
from pydantic import BaseModel, ValidationError

from .schemas import CandidateFilter, Classification, ExtractedReview

log = logging.getLogger(__name__)
RETRIES = 3

# shortcut: long articles are cut to fit free models' context, upgrade if tests are truncated
MAX_ARTICLE_CHARS = 40_000


def _client(cfg: dict) -> OpenAI:
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        raise SystemExit("OPENROUTER_API_KEY is not set (put it in .env)")
    return OpenAI(base_url=cfg["llm"]["base_url"], api_key=key)


def chat(cfg: dict, step: str, messages: list[dict]) -> tuple[str, str]:
    step_cfg = cfg["llm"][step]
    kwargs = {"temperature": step_cfg["temperature"]} if "temperature" in step_cfg else {}
    resp = _client(cfg).chat.completions.create(
        model=step_cfg["model"],
        messages=[{"role": "system", "content": step_cfg["prompt_text"]}, *messages],
        **kwargs,
    )
    if not resp.choices or not resp.choices[0].message.content:
        raise RuntimeError(f"{step}: empty response from {resp.model}")
    return resp.choices[0].message.content, resp.model


def parse_json(text: str) -> str:
    """Models often wrap JSON in ``` fences or add prose; keep the outermost {...}."""
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end < start:
        raise ValueError("no JSON object in response")
    return text[start:end + 1]


def ask(cfg: dict, step: str, schema: type[BaseModel], content: str,
        check=None) -> tuple[BaseModel, str]:
    """Ask for JSON matching `schema`; on bad JSON, validation or `check` failure, retry
    with the error. `check(result)` returns an error string or None."""
    messages = [{"role": "user", "content": (
        f"{content}\n\nReply with only a JSON object matching this JSON schema:\n"
        f"{json.dumps(schema.model_json_schema())}")}]
    last_error = None
    for attempt in range(1, RETRIES + 1):
        text, model = chat(cfg, step, messages)
        try:
            result = schema.model_validate_json(parse_json(text))
            error = check(result) if check else None
            if not error:
                return result, model
        except (ValueError, ValidationError) as e:
            error = str(e)
        last_error = error
        log.warning("%s attempt %d (%s) rejected: %s", step, attempt, model, error[:500])
        messages += [{"role": "assistant", "content": text},
                     {"role": "user", "content": f"That was invalid: {error}\nTry again."}]
    raise RuntimeError(f"{step}: no valid answer after {RETRIES} attempts: {last_error}")


def filter_candidates(cfg: dict, car_model: str,
                      candidates: list[dict]) -> tuple[CandidateFilter, str]:
    lines = "\n".join(f"- {c['url']}" + (f"  title: {c['title']}" if c.get("title") else "")
                      for c in candidates)
    return ask(cfg, "filter", CandidateFilter,
               f"Car model: {car_model}\n\nCandidates:\n{lines}")


def classify(cfg: dict, title: str | None, text: str) -> tuple[Classification, str]:
    return ask(cfg, "classify", Classification,
               f"Title: {title or ''}\n\nArticle start:\n{text[:4000]}")


def extract(cfg: dict, title: str | None, text: str) -> tuple[ExtractedReview, str]:
    return ask(cfg, "extract", ExtractedReview,
               f"Title: {title or ''}\n\nArticle:\n{text[:MAX_ARTICLE_CHARS]}")


def summarize(cfg: dict, content: str, check) -> tuple[str, str]:
    """Plain-text summary with [rN] markers; `check(text)` returns an error or None."""
    messages = [{"role": "user", "content": content}]
    last_error = None
    for attempt in range(1, RETRIES + 1):
        text, model = chat(cfg, "summarize", messages)
        text = text.strip()
        error = check(text)
        if not error:
            return text, model
        last_error = error
        log.warning("summarize attempt %d (%s) rejected: %s", attempt, model, error)
        messages += [{"role": "assistant", "content": text},
                     {"role": "user", "content": f"Rejected: {error}\nRewrite it."}]
    raise RuntimeError(f"summarize: no valid answer after {RETRIES} attempts: {last_error}")
