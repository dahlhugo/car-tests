"""Map LLM make/model/variant strings onto models/variants rows."""
import re
import unicodedata

from .db import CarModel, Variant
from .schemas import ExtractedReview


def slugify(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def _number(pattern: str, text: str) -> float | None:
    m = re.search(pattern, text, re.IGNORECASE)
    return float(m.group(1).replace(",", ".")) if m else None


def resolve_model(session, make: str, model: str, generation: str | None) -> CarModel:
    slug = slugify(f"{make} {model}")
    row = session.query(CarModel).filter_by(slug=slug).one_or_none()
    if row is None:
        row = CarModel(make=make, model=model, generation=generation, slug=slug,
                       needs_review=True)
        session.add(row)
        session.flush()
    return row


def resolve(session, ext: ExtractedReview, market: str) -> Variant:
    """Unknown models are created with needs_review=true. Market comes from config."""
    model = resolve_model(session, ext.make, ext.model, ext.generation)
    trim = ext.variant.strip()
    row = (session.query(Variant)
           .filter_by(model_id=model.id, market=market, trim=trim).one_or_none())
    if row is None:
        row = Variant(model_id=model.id, market=market, trim=trim, powertrain=ext.powertrain,
                      battery_kwh=_number(r"(\d+(?:[.,]\d+)?)\s*kWh", trim),
                      power_kw=_number(r"(\d+(?:[.,]\d+)?)\s*kW\b", trim))
        session.add(row)
        session.flush()
    return row
