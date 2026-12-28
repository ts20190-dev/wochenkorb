#!/usr/bin/env python3
"""Build a deterministic server-only catalog from German editorial sources."""

import argparse
from collections import Counter
import csv
import hashlib
import json
from pathlib import Path
import random
import re
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"


def source(name):
    with (CONTENT / name).open(encoding="utf-8", newline="") as file:
        return [row for row in csv.reader(file, delimiter="\t", quoting=csv.QUOTE_NONE)
                if row and not row[0].startswith("#")]


def normalized(value):
    return " ".join(re.sub(r"[^\w]+", " ", unicodedata.normalize("NFKC", value.casefold())).split())


def card(game, prompt, *, identity=None, **fields):
    key = game + "|" + normalized(identity or prompt)
    identifier = "sx-" + hashlib.sha256(key.encode()).hexdigest()[:20]
    return {"id": identifier, "game": game, "prompt": prompt, **fields}


def ordered(item, options):
    result = list(options)
    random.Random(int(item["id"][3:], 16)).shuffle(result)
    return result


def choice(game, prompt, answer, wrong, **fields):
    item = card(game, prompt, **fields)
    item["options"] = ordered(item, [answer, *wrong])
    if len(set(map(normalized, item["options"]))) != len(item["options"]):
        raise ValueError(f"Wiederholte Antwortoption bei {prompt}")
    item["answer"] = item["options"].index(answer)
    return item


def knowledge():
    for name in ("knowledge.tsv", "music.tsv", "wikidata.tsv", "truths.tsv"):
        if not (CONTENT / name).exists():
            continue
        for fields in source(name):
            game, prompt, answer, wrong, *extra = fields
            yield choice(game, prompt, answer, wrong.split("|"), **({"source": extra[0]} if extra else {}))


def numbers():
    for game, prompt, answer, explanation in source("numbers.tsv"):
        if game == "estimate":
            number = float(answer)
            yield card(game, prompt, answer=int(number) if number.is_integer() else number, explanation=explanation)
        else:
            labels = ["Wahr", "Falsch"] if game == "boolean" else ["Höher", "Niedriger"]
            yield card(game, prompt, options=labels, answer=0 if answer == "1" else 1, explanation=explanation)


def timelines():
    for options, dates in source("timeline.tsv"):
        items, dates = options.split("|"), dates.split("|")
        if len(items) != len(dates) or len(set(dates)) != len(dates):
            raise ValueError(f"Chronologie ist nicht eindeutig: {options}")
        item = card("timeline", "Ordnet die Ereignisse vom ältesten zum neuesten.", identity=options)
        event_dates = dict(zip(items, dates))
        item["options"] = ordered(item, items)
        indexes = sorted(range(len(items)), key=lambda index: event_dates[item["options"][index]])
        item["answer"] = ",".join(map(str, indexes))
        item["explanation"] = " · ".join(event_dates[item["options"][i]] for i in indexes)
        yield item


def party():
    for game, prompt, *extra in source("party.tsv"):
        adult = bool(extra and extra[-1] == "18")
        if adult:
            extra.pop()
        if game in {"quote", "truths"}:
            # Prompts for a guided pre-show interview remain a separate editorial source.
            continue
        if game == "undercover":
            standard, alternate = extra[0].split("|")
            yield card(game, standard, options=[alternate])
        elif game == "bluff":
            yield card(game, prompt, answer=extra[0])
        else:
            fields = {"adult": True} if adult else {}
            if game in {"dilemma", "majority"}:
                fields["options"] = extra[0].split("|")
            yield card(game, prompt, **fields)


def terms():
    for game, term, *extra in source("terms.tsv"):
        if game == "charades":
            if not term.isalpha() or len(extra) > 1:
                raise ValueError(f"Pantomime braucht ein einzelnes Wort: {term}")
            # An optional editorial identity keeps the ID stable when a prompt is revised.
            yield card(game, term, identity=extra[0] if extra else None)
        else:
            yield card(game, term, **({"options": extra[0].split("|")} if extra else {}))


def images():
    for picture, answer, wrong in source("images.tsv"):
        item = card("image", "Was wird sichtbar?", identity=answer, image=picture)
        item["options"] = ordered(item, [answer, *wrong.split("|")])
        item["answer"] = item["options"].index(answer)
        yield item


def playable_catalog():
    records = [*knowledge(), *numbers(), *timelines(), *party(), *terms(), *images()]
    risk_prompts = {prompt for _, prompt, _, _ in source("risk.tsv")}
    for game, prompt, answer, wrong in source("risk.tsv"):
        records.append(choice(game, prompt, answer, wrong.split("|")))
    ids = set()
    prompts = set()
    for item in records:
        identifier = item["id"]
        game = item["game"]
        prompt = normalized(item["prompt"])
        if identifier in ids or not prompt:
            raise ValueError(f"Duplikat oder leerer Text: {item}")
        ids.add(identifier)
        if game not in {"timeline", "image"} and (game, prompt) in prompts:
            raise ValueError(f"Doppelte Frage für {game}: {item['prompt']}")
        prompts.add((game, prompt))
        if game in {"quiz", "film", "nostalgia", "truths"} and item["prompt"] in risk_prompts:
            raise ValueError(f"Risiko-Karte wiederholt eine Wissensfrage: {item['prompt']}")
    return sorted(records, key=lambda record: (record["game"] != "quiz", record["game"], record["id"]))


def sql_literal(value):
    return "'" + value.replace("'", "''") + "'"


def export(records):
    catalog = json.dumps(records, ensure_ascii=False, indent=2) + "\n"
    yield CONTENT / "catalog.json", catalog
    seed = [
        "-- Generated by scripts/build-content.py. Run after the room migration.",
        "begin;",
        "set local standard_conforming_strings = on;",
    ]
    for offset in range(0, len(records), 200):
        entries = (
            "(" + sql_literal(item["id"]) + ", " +
            sql_literal(json.dumps(item, ensure_ascii=False, separators=(",", ":"))) + "::jsonb)"
            for item in records[offset:offset + 200]
        )
        seed.append("insert into sixpack_private.catalog (id, card) values\n  " +
                    ",\n  ".join(entries) + "\non conflict (id) do update set card = excluded.card;")
    seed.append("commit;")
    yield ROOT / "supabase" / "seed.sql", "\n".join(seed) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check that exported files match the source.")
    args = parser.parse_args()
    records = playable_catalog()
    for file, data in export(records):
        if args.check:
            if not file.exists() or file.read_text(encoding="utf-8") != data:
                raise SystemExit(f"{file.relative_to(ROOT)} ist veraltet. Bitte den Katalog neu erstellen.")
        else:
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(data, encoding="utf-8")
    totals = Counter(item["game"] for item in records)
    print(f"{len(records)} Karten: " + ", ".join(f"{key} {count}" for key, count in sorted(totals.items())))


if __name__ == "__main__":
    main()
