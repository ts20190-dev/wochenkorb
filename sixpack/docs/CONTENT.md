# Fragenkatalog

Das Bühnenpaket enthält 598 Karten für 21 Spielarten. Hinzu kommen vier Laufzeitspiele und fünf Musikspiele mit lokalen Dateien in der App. Der Umfang liegt unter den geplanten Ausbauzielen.

| Inhalt | Karten |
| --- | ---: |
| Klassischer Wissenskatalog, davon 65 Fragen über Musik | 123 |
| Film, Serien und Nostalgie | 44 |
| Schätzfragen | 35 |
| Wahr oder falsch, Vergleiche, Zeitstrahl und Risikofragen | 60 |
| Bilderkennung mit Emoji-Motiven | 18 |
| Pantomime, Zeichnen und Tabu | 180 |
| Persönliche Runden, Abstimmungen, Dilemmata, Kreativrunden und Missionen | 138 |

Die Familienauswahl überspringt Karten mit der Kennzeichnung für Erwachsene. Die getrennte Redaktionsdatei mit Interviewfragen enthält Gesprächsimpulse für künftige Runden.

## Erstimport

Nach der Supabase-Migration die Datei `supabase/seed.sql` aus dem privaten Katalogpaket im SQL Editor des gewünschten Projekts ausführen. Beim lokalen Supabase-Start lädt die CLI die Seed-Datei an ihrem Standardort. Der Import aktualisiert vorhandene Karten anhand ihrer stabilen Kennungen. Das Schema speichert den Katalog in `sixpack_private.catalog`.

Für Änderungen lokal das Paket im Repository-Verzeichnis entpacken und anschließend diese Befehle ausführen.

```sh
python3 scripts/build-content.py
python3 scripts/build-content.py --check
```

Der Export erzeugt die lesbare Fassung unter `content/catalog.json` und die SQL-Datei unter `supabase/seed.sql`. Die Redaktionsquellen, der JSON-Export und die Seed-Datei gehören in einen zugriffsbeschränkten Speicher. Die Regeln in `.gitignore` halten sie aus dem öffentlichen Pages-Repository heraus. Der Simulator verwendet seinen eigenen kleinen Übungskatalog.

## Geplanter Import aus Wikidata

Der Workflow `Fragenkatalog aktualisieren` läuft dienstags um 05:39 UTC und kann manuell gestartet werden. Der erste Lauf ergänzt die Elementdaten aus Wikidatas CC0-Datenbestand. Folgeimporte aktualisieren die Karten anhand importierter Fakten. Die Elementquelle bildet einen begrenzten, überprüfbaren Einstieg für weitere Datenadapter.

In GitHub unter **Settings → Secrets and variables → Actions** das Secret `SIXPACK_DATABASE_URL` für das SIXPACK-Projekt hinterlegen. Als Datenbankadresse eignet sich der in Supabase angezeigte Session-Pooler mit SSL. Für den Workflow genügt eine PostgreSQL-Rolle mit `CONNECT`, Schema-`USAGE` und den Berechtigungen `SELECT`, `INSERT` und `UPDATE` auf der privaten Katalogtabelle. Die Datei enthält ausschließlich eigene SQL-Anweisungen mit den importierten Karten. Der Workflow lädt keine Antwortdateien als öffentliche Artefakte hoch.

Der Import prüft die Vollständigkeit des erhaltenen Elementsatzes, eindeutige Ordnungszahlen und chemische Symbole vor der SQL-Ausgabe. Jede importierte Karte enthält einen Link zur entsprechenden Wikidata-Entität. Der Build vergibt stabile Kartenkennungen und reproduzierbar gemischte Antwortreihenfolgen.

[Wikidata-Nutzungsbedingungen und Lizenz](https://www.wikidata.org/wiki/Wikidata:Licensing) · [Wikidata Query Service](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service)
