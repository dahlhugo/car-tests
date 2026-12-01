import copy
import hashlib
import os
import tomllib
from pathlib import Path
from urllib.parse import urlparse


def load_env(path: Path) -> None:
    """Minimal .env reader: KEY=VALUE lines; real environment variables win."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip("\"'"))


def domain_of(url: str) -> str:
    host = urlparse(url).hostname or ""
    return host.removeprefix("www.")


def load(path: str = "carreviews.toml", extract_model: str | None = None,
         search_provider: str | None = None) -> dict:
    config_path = Path(path).resolve()
    base = config_path.parent
    load_env(base / ".env")
    cfg = tomllib.loads(config_path.read_text())

    if extract_model:
        cfg["llm"]["extract"]["model"] = extract_model
    if search_provider:
        cfg["search"]["provider"] = search_provider

    for step in ("filter", "classify", "extract", "summarize"):
        step_cfg = cfg["llm"][step]
        text = (base / step_cfg["prompt"]).read_text()
        step_cfg["prompt_text"] = text
        step_cfg["prompt_sha256"] = hashlib.sha256(text.encode()).hexdigest()

    for source in cfg.get("source", []):
        source["domain"] = domain_of(source["url"])
    cfg["config_file"] = str(config_path)
    return cfg


def for_run(cfg: dict) -> dict:
    """Settings copy stored in runs.config: prompts by hash, not full text."""
    out = copy.deepcopy(cfg)
    for step_cfg in out["llm"].values():
        if isinstance(step_cfg, dict):
            step_cfg.pop("prompt_text", None)
    return out


def find_source(cfg: dict, name: str) -> dict:
    """Match by name (case-insensitive), or by a substring of the domain ("autocar")."""
    key = name.casefold()
    for source in cfg["source"]:
        if source["name"].casefold() == key or key in source["domain"]:
            return source
    raise SystemExit(f"unknown source {name!r}; check [[source]] in the config")
