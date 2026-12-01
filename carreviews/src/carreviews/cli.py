import argparse
import logging

from . import config, db
from .db import Article, CarModel, ModelSummary, Review, Variant
from .discover import discover
from .extract import ingest
from .summarize import summarize

log = logging.getLogger("carreviews")


def cmd_find(session, cfg, run, args):
    pubs = db.sync_publications(session, cfg)
    sources = [config.find_source(cfg, args.source)] if args.source else cfg["source"]
    for source in sources:
        pub = pubs[source["domain"]]
        try:
            articles = discover(session, cfg, run, source, pub, args.car_model)
        except Exception:
            session.rollback()
            log.exception("%s: discovery failed", source["name"])
            pub.fail_count += 1
            session.commit()
            continue
        for article in articles:
            ingest(session, cfg, run, article, source)


def cmd_ingest(session, cfg, run, args):
    pubs = db.sync_publications(session, cfg)
    source = config.find_source(cfg, args.source)
    if config.domain_of(args.url) != source["domain"]:
        raise SystemExit(f"{args.url} is not on {source['domain']} ({source['name']})")
    article = session.query(Article).filter_by(url=args.url).one_or_none()
    if article is None:
        article = Article(publication_id=pubs[source["domain"]].id, url=args.url,
                          language=source["language"], discovered_via="manual",
                          status="discovered", run_id=run.id)
        session.add(article)
        session.commit()
    ingest(session, cfg, run, article, source)


def cmd_reextract(session, cfg, run, args):
    query = session.query(Article).filter(Article.raw_text.isnot(None))
    if args.model:
        query = (query.join(Review).join(Variant).join(CarModel)
                 .filter(CarModel.slug == args.model))
    sources = {s["domain"]: s for s in cfg["source"]}
    for article in query.order_by(Article.id).all():
        source = sources.get(article.publication.domain)
        if source is None:
            log.warning("skipped %s: its source is no longer in the config", article.url)
            continue
        ingest(session, cfg, run, article, source)


def cmd_summarize(session, cfg, run, args):
    summarize(session, cfg, run, args.slug)


def show(session, slug):
    model = session.query(CarModel).filter_by(slug=slug).one_or_none()
    if model is None:
        raise SystemExit(f"no model with slug {slug!r}")
    flag = "  [needs_review]" if model.needs_review else ""
    print(f"{model.make} {model.model} {model.generation or ''}{flag}")
    reviews = (session.query(Review).join(Variant)
               .filter(Variant.model_id == model.id).order_by(Review.id).all())
    for r in reviews:
        print(f"\n[r{r.id}] {r.article.publication.name} ({r.variant.market}) {r.variant.trim}")
        print(f"  score {r.score or '-'}/{r.score_scale or '-'}  {r.article.url}")
        print(f"  llm {r.llm_model}, run {r.run_id}")
        print(f"  {r.summary_tldr_en}")
        for f in sorted(r.findings, key=lambda f: f.topic):
            mark = "" if f.quote_verified else "  UNVERIFIED"
            print(f"  {f.topic:<16} {f.sentiment:+d}  {f.text_en}{mark}")
        for m in r.measurements:
            kind = "claim" if m.is_manufacturer_claim else "measured"
            mark = "" if m.quote_verified else "  UNVERIFIED"
            cond = f" ({m.conditions})" if m.conditions else ""
            print(f"  {m.metric:<16} {m.value:g} {m.unit}{cond} [{kind}]{mark}")

    latest = {}
    for s in (session.query(ModelSummary).filter_by(model_id=model.id)
              .order_by(ModelSummary.version)):
        latest[(s.scope, s.scope_key, s.level)] = s
    for (scope, key, level), s in sorted(latest.items(), key=lambda x: str(x[0])):
        print(f"\n== {scope} {key or ''} {level} v{s.version} ({s.status}, {s.llm_model})")
        print(s.text)


COMMANDS = {"find": cmd_find, "ingest": cmd_ingest, "reextract": cmd_reextract,
            "summarize": cmd_summarize}


def main(argv=None):
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--config", default="carreviews.toml")
    common.add_argument("--extract-model")
    common.add_argument("--search-provider")

    parser = argparse.ArgumentParser(prog="carreviews")
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("find", parents=[common], help="discover + ingest tests of a car model")
    p.add_argument("car_model")
    p.add_argument("--source")
    p = sub.add_parser("ingest", parents=[common], help="ingest one article by hand")
    p.add_argument("url")
    p.add_argument("--source", required=True)
    p = sub.add_parser("reextract", parents=[common], help="re-run extraction on stored text")
    group = p.add_mutually_exclusive_group(required=True)
    group.add_argument("--model", help="model slug")
    group.add_argument("--all", action="store_true")
    p = sub.add_parser("summarize", parents=[common], help="write cited summaries")
    p.add_argument("slug")
    p = sub.add_parser("show", parents=[common], help="print what is stored for a model")
    p.add_argument("slug")
    args = parser.parse_args(argv)

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    cfg = config.load(args.config, args.extract_model, args.search_provider)

    with db.session_factory()() as session:
        if args.command == "show":
            return show(session, args.slug)
        run = db.start_run(session, args.command, vars(args), config.for_run(cfg))
        try:
            COMMANDS[args.command](session, cfg, run, args)
        except BaseException:
            session.rollback()
            db.finish_run(session, run, "failed")
            raise
        db.finish_run(session, run, "ok")
