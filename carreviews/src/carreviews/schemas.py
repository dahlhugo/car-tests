from typing import Literal

from pydantic import BaseModel, Field

Topic = Literal["driving", "comfort", "range_efficiency", "charging", "winter",
                "interior", "infotainment", "practicality", "safety", "value"]


class Finding(BaseModel):
    topic: Topic
    sentiment: int = Field(ge=-2, le=2)
    text_en: str
    quote_original: str          # exact, verbatim from article
    quote_en: str


class Measurement(BaseModel):
    metric: str                  # "range", "consumption", "0-100", "braking_100-0"...
    value: float
    unit: str
    conditions: str | None       # "motorway 110 km/h, -8 °C"
    is_manufacturer_claim: bool  # WLTP/spec vs measured by the publication
    quote_original: str


class ExtractedReview(BaseModel):
    make: str
    model: str
    generation: str | None
    model_year: int | None
    variant: str                 # "Twin Motor Performance 69 kWh"
    powertrain: Literal["bev", "phev", "hev", "ice"] | None
    price_local: str | None
    score: str | None
    score_scale: str | None
    summary_tldr_en: str
    summary_en: str
    findings: list[Finding]
    measurements: list[Measurement]


class Classification(BaseModel):
    is_review: bool              # a test/review of one specific car model
    make: str | None
    model: str | None


class CandidateFilter(BaseModel):
    accepted_urls: list[str]
