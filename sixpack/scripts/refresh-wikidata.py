#!/usr/bin/env python3
"""Import German chemical element facts from Wikidata's CC0 structured data."""

import argparse
import csv
import json
from pathlib import Path
import re
import sys
import urllib.parse
import urllib.request

from importlib.util import module_from_spec, spec_from_file_location

SPEC = spec_from_file_location("build_content", Path(__file__).with_name("build-content.py"))
BUILD = module_from_spec(SPEC)
SPEC.loader.exec_module(BUILD)
QUERY = """
SELECT ?element ?elementLabel ?number ?symbol WHERE {
  ?element wdt:P31 wd:Q11344;
           wdt:P1086 ?number;
           wdt:P246 ?symbol.
  FILTER (?number >= 1 && ?number <= 118)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de". }
}
"""
ENDPOINT = "https://query.wikidata.org/sparql"


def read_elements():
    url = ENDPOINT + "?" + urllib.parse.urlencode({"query": QUERY, "format": "json"})
    request = urllib.request.Request(
        url, headers={"Accept": "application/sparql-results+json",
                      "User-Agent": "SIXPACK-Content/1.0 (weekly German fact import via GitHub Actions)"})
    with urllib.request.urlopen(request, timeout=35) as response:
        payload = json.load(response)
    elements = {}
    seen = set()
    for entry in payload["results"]["bindings"]:
        qid = entry["element"]["value"].rsplit("/", 1)[-1]
        label = entry["elementLabel"]["value"]
        symbol = entry["symbol"]["value"]
        number = int(entry["number"]["value"])
        if not (re.fullmatch(r"Q[1-9][0-9]*", qid) and
                1 <= number <= 118 and re.fullmatch(r"[A-Z][a-z]?", symbol)):
            raise ValueError(f"Unerwartetes Element in SPARQL-Antwort: {entry}")
        if re.fullmatch(r"Q[1-9][0-9]*", label) or not re.fullmatch(r"[\w -]+", label):
            continue
        description = (label, symbol, qid)
        if number in elements and elements[number] != description:
            raise ValueError(f"Widersprüchliche Daten zur Ordnungszahl {number}")
        elements[number] = description
        seen.add(symbol)
    if len(elements) < 100 or len(seen) != len(elements):
        raise ValueError(f"Unvollständige Elementdaten: {len(elements)} Zeilen, {len(seen)} Symbole")
    return elements


def cards(elements):
    editorial_prompts = set()
    for name in ("knowledge.tsv", "music.tsv", "risk.tsv"):
        if (BUILD.CONTENT / name).exists():
            editorial_prompts.update(BUILD.normalized(row[1]) for row in BUILD.source(name))
    for number, (label, symbol, qid) in sorted(elements.items()):
        # Alternate between common prompts to avoid 118 symbol-identification rounds.
        if symbol in {"W", "Sn"}:
            continue
        nearby = sorted((i for i in elements if i != number), key=lambda i: (abs(i - number), i))[:3]
        if number % 4 == 0:
            prompt = f"Welches Element steht im Periodensystem unter der Ordnungszahl {number}?"
            correct, wrong = label, [elements[i][0] for i in nearby]
        elif number % 4 == 1:
            prompt = f"Welche Ordnungszahl gehört zum Element {label}?"
            correct, wrong = str(number), list(map(str, nearby))
        elif number % 4 == 2:
            prompt = f"Welches Element hat das chemische Symbol {symbol}?"
            correct, wrong = label, [elements[i][0] for i in nearby]
        else:
            prompt = f"Wie lautet das chemische Symbol für {label}?"
            correct, wrong = symbol, [elements[i][1] for i in nearby]
        if BUILD.normalized(prompt) not in editorial_prompts:
            yield ("quiz", prompt, correct, "|".join(wrong), f"https://www.wikidata.org/wiki/{qid}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=Path, help="Write an import with only updated Wikidata cards.")
    args = parser.parse_args()
    try:
        rows = list(cards(read_elements()))
    except (OSError, ValueError, KeyError) as error:
        raise SystemExit(f"Wikidata-Import fehlgeschlagen: {error}") from error
    if args.seed:
        records = [BUILD.choice(game, prompt, answer, wrong.split("|"), source=source)
                   for game, prompt, answer, wrong, source in rows]
        for output, data in BUILD.export(records):
            if output.name == "seed.sql":
                args.seed.write_text(data, encoding="utf-8")
    else:
        path = BUILD.CONTENT / "wikidata.tsv"
        with path.open("w", newline="", encoding="utf-8") as file:
            csv.writer(file, delimiter="\t", lineterminator="\n", quoting=csv.QUOTE_NONE).writerows(rows)
    print(f"Wikidata: {len(rows)} Karten", file=sys.stderr)


if __name__ == "__main__":
    main()
