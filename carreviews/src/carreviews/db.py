import os
import subprocess
from datetime import datetime, timezone

from sqlalchemy import (ARRAY, BigInteger, Boolean, DateTime, Float, ForeignKey, Integer,
                        SmallInteger, String, Text, create_engine)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker


def now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    type_annotation_map = {datetime: DateTime(timezone=True)}


class Run(Base):
    __tablename__ = "runs"
    id: Mapped[int] = mapped_column(primary_key=True)
    command: Mapped[str]
    args: Mapped[dict] = mapped_column(JSONB)
    config: Mapped[dict] = mapped_column(JSONB)
    git_sha: Mapped[str | None]
    started_at: Mapped[datetime] = mapped_column(default=now)
    finished_at: Mapped[datetime | None]
    status: Mapped[str] = mapped_column(default="running")  # running | ok | failed


class Publication(Base):
    __tablename__ = "publications"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    domain: Mapped[str] = mapped_column(unique=True)
    country: Mapped[str]
    language: Mapped[str]
    tier: Mapped[int | None] = mapped_column(SmallInteger)
    notes: Mapped[str | None] = mapped_column(Text)
    sitemap_urls: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    last_checked_at: Mapped[datetime | None]
    fail_count: Mapped[int] = mapped_column(default=0)


class Article(Base):
    __tablename__ = "articles"
    id: Mapped[int] = mapped_column(primary_key=True)
    publication_id: Mapped[int] = mapped_column(ForeignKey("publications.id"))
    url: Mapped[str] = mapped_column(Text, unique=True)
    title: Mapped[str | None] = mapped_column(Text)
    author: Mapped[str | None]
    published_at: Mapped[datetime | None]
    language: Mapped[str]
    raw_text: Mapped[str | None] = mapped_column(Text)
    content_hash: Mapped[str | None]
    # discovered | rejected_candidate | fetched | not_a_review | extracted | failed
    status: Mapped[str] = mapped_column(String(32))
    discovered_via: Mapped[str]  # sitemap | tavily | manual
    search_query: Mapped[str | None]
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id"))
    fetched_at: Mapped[datetime | None]

    publication: Mapped[Publication] = relationship()
    review: Mapped["Review | None"] = relationship(back_populates="article",
                                                   cascade="all, delete-orphan")


class CarModel(Base):
    __tablename__ = "models"
    id: Mapped[int] = mapped_column(primary_key=True)
    make: Mapped[str]
    model: Mapped[str]
    generation: Mapped[str | None]
    slug: Mapped[str] = mapped_column(unique=True)
    needs_review: Mapped[bool] = mapped_column(default=False)


class Variant(Base):
    __tablename__ = "variants"
    id: Mapped[int] = mapped_column(primary_key=True)
    model_id: Mapped[int] = mapped_column(ForeignKey("models.id"))
    market: Mapped[str]
    powertrain: Mapped[str | None]
    battery_kwh: Mapped[float | None] = mapped_column(Float)
    power_kw: Mapped[float | None] = mapped_column(Float)
    trim: Mapped[str]

    model: Mapped[CarModel] = relationship()


class Review(Base):
    __tablename__ = "reviews"
    id: Mapped[int] = mapped_column(primary_key=True)
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id"), unique=True)
    variant_id: Mapped[int] = mapped_column(ForeignKey("variants.id"))
    score: Mapped[str | None]
    score_scale: Mapped[str | None]
    # not in the plan's schema, but extracted; kept so the data isn't thrown away
    model_year: Mapped[int | None]
    price_local: Mapped[str | None]
    summary_tldr_en: Mapped[str] = mapped_column(Text)
    summary_en: Mapped[str] = mapped_column(Text)
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id"))
    llm_model: Mapped[str]

    article: Mapped[Article] = relationship(back_populates="review")
    variant: Mapped[Variant] = relationship()
    findings: Mapped[list["Finding"]] = relationship(cascade="all, delete-orphan")
    measurements: Mapped[list["Measurement"]] = relationship(cascade="all, delete-orphan")


class Finding(Base):
    __tablename__ = "findings"
    id: Mapped[int] = mapped_column(primary_key=True)
    review_id: Mapped[int] = mapped_column(ForeignKey("reviews.id", ondelete="CASCADE"))
    topic: Mapped[str]
    sentiment: Mapped[int] = mapped_column(SmallInteger)
    text_en: Mapped[str] = mapped_column(Text)
    quote_original: Mapped[str] = mapped_column(Text)
    quote_en: Mapped[str] = mapped_column(Text)
    quote_verified: Mapped[bool] = mapped_column(Boolean)


class Measurement(Base):
    __tablename__ = "measurements"
    id: Mapped[int] = mapped_column(primary_key=True)
    review_id: Mapped[int] = mapped_column(ForeignKey("reviews.id", ondelete="CASCADE"))
    metric: Mapped[str]
    value: Mapped[float] = mapped_column(Float)
    unit: Mapped[str]
    conditions: Mapped[str | None] = mapped_column(Text)
    is_manufacturer_claim: Mapped[bool]
    quote_original: Mapped[str] = mapped_column(Text)
    quote_verified: Mapped[bool]


class ModelSummary(Base):
    __tablename__ = "model_summaries"
    id: Mapped[int] = mapped_column(primary_key=True)
    model_id: Mapped[int] = mapped_column(ForeignKey("models.id"))
    scope: Mapped[str]  # overall | topic | market
    scope_key: Mapped[str | None]
    level: Mapped[str]  # tldr | short | detailed
    language: Mapped[str]
    text: Mapped[str] = mapped_column(Text)
    review_ids: Mapped[list[int]] = mapped_column(ARRAY(BigInteger))
    version: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(default="draft")  # draft | approved
    run_id: Mapped[int] = mapped_column(ForeignKey("runs.id"))
    llm_model: Mapped[str]
    generated_at: Mapped[datetime] = mapped_column(default=now)


def session_factory() -> sessionmaker:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("DATABASE_URL is not set (put it in .env)")
    return sessionmaker(create_engine(url), expire_on_commit=False)


def git_sha() -> str | None:
    try:
        return subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True,
                              text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return None


def sync_publications(session, cfg: dict) -> dict[str, Publication]:
    """Upsert a publications row per configured source, matched by domain."""
    pubs = {}
    for source in cfg["source"]:
        pub = session.query(Publication).filter_by(domain=source["domain"]).one_or_none()
        if pub is None:
            pub = Publication(domain=source["domain"], sitemap_urls=[], fail_count=0)
            session.add(pub)
        pub.name, pub.country, pub.language = source["name"], source["market"], source["language"]
        pub.tier, pub.notes = source.get("tier"), source.get("notes")
        pubs[source["domain"]] = pub
    session.commit()
    return pubs


def start_run(session, command: str, args: dict, config: dict) -> Run:
    run = Run(command=command, args=args, config=config, git_sha=git_sha())
    session.add(run)
    session.commit()
    return run


def finish_run(session, run: Run, status: str) -> None:
    run.status = status
    run.finished_at = now()
    session.commit()
