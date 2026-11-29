# Architektur und Datenschutz

## Komponenten

| Komponente | Aufgabe |
| --- | --- |
| GitHub Pages | Statisches HTML, CSS und JavaScript. Alle App-Pfade sind relativ zum Repository-Unterpfad. |
| GitHub Actions | Tests und Veröffentlichung bei Änderungen an `main`. Separater täglicher Import von Angeboten. |
| Supabase Auth | E-Mail-Konten und Passwortanmeldung. |
| Supabase PostgreSQL | Familien, Mitgliedschaften, Einladungen, private Einträge und öffentliche Angebote. |
| Supabase Realtime | Änderungen an privaten Einträgen stoßen eine Aktualisierung an. |
| Service Worker und Web Storage | App-Dateien für Offline-Start sowie Familienkopie und Warteschlange pro Gerät. |

## Datenmodell

- `households` enthält Familien. `members` verbindet eine Supabase-Nutzer-ID mit einer Familie. Ein Konto kann einer Familie angehören.
- `invites` enthält einmalige, zufällige Codes, die nach zwei Tagen ablaufen. Beim Beitritt wird der Code in derselben Transaktion verbraucht.
- `entries` hat einen zusammengesetzten Schlüssel aus Familie, Typ und Eintrags-ID. Die Typen sind Einkaufsartikel, Vorratsposten, Kaufzeile, Tagesplan, Kita-Gericht, Rezeptbewertung, Einstellungen und Rückfrage. Einträge enthalten Bearbeiter und Änderungszeit. Löschungen werden als markierte Einträge synchronisiert.
- `offers` enthält Markt, Produkt, Preis, Packungsgröße, Einheit, Region, Zeitraum, optionale Haltbarkeitsdauer und Quell-Host. Abgelaufene Angebote bleiben als Historie in der Datenbank erhalten.
- Row Level Security beschränkt das Lesen privater Einträge auf Familienmitglieder. Die Schreibfunktion prüft die Mitgliedschaft und leitet die Bearbeiterkennung aus dem authentifizierten Konto ab.
- Offline-Änderungen werden geordnet nachgereicht. Bei zwei konkurrierenden Änderungen am selben Eintrag entscheidet der Schreibzeitstempel. Verschiedene Artikel haben unabhängige Einträge. Lokale Gastdaten und jedes Familienkonto haben getrennte Ablagen. Gemeinsame Änderungen an mehreren Vorratsposten erfolgen als einzelne Schreibvorgänge.

## Strukturierte Angebotsquellen

Der Import verarbeitet HTTPS-JSON. Er akzeptiert ein Array oder ein Objekt mit `offers`. Aldi, Lidl und Edeka werden unabhängig voneinander konfiguriert. Für Quellformate, die davon abweichen, muss ein Adapter auf dieses Format abbilden.

```json
{
  "offers": [
    {
      "id": "beispiel-4711",
      "name": "Naturjoghurt",
      "unit": "g",
      "size": 500,
      "price": 0.89,
      "start": "2026-12-01",
      "end": "2026-12-07",
      "region": "bundesweit",
      "shelfDays": 10
    }
  ]
}
```

Das Beispiel beschreibt fiktive Daten. Unterstützte Einheiten sind `g`, `ml` und `Stk`. Für regionale Angebote einen vereinbarten Regionscode oder eine PLZ übergeben und denselben Wert in der App einstellen. Die Preise sollten für alle Familienmitglieder zugängliche Konditionen abbilden. Der Import validiert Daten, bildet stabile IDs und schreibt wiederholte Läufe als Upserts.

Unter **Actions → Secrets** `ALDI_FEED_URL`, `LIDL_FEED_URL` oder `EDEKA_FEED_URL` sowie gegebenenfalls die passenden `*_FEED_TOKEN` setzen. `SUPABASE_SERVICE_ROLE_KEY` kommt ausschließlich in ein Actions-Secret. Die öffentlich sichtbaren Händlerseiten sind Referenzen zur regionalen Verfügbarkeit. Eine für dieses Projekt bestätigte, frei nutzbare JSON-Schnittstelle wurde für keinen der drei Händler gefunden. Für ALDI Nord und Süd liest der Pages-Workflow strukturierte Daten aus den öffentlichen Angebotsseiten. Wenn ein Artikelpreis fehlt, rechnet der Einkaufsvorschlag mit einem Schätzwert. [ALDI Nord](https://www.aldi-nord.de/de/angebote.html) · [Lidl](https://www.lidl.de/c/online-prospekte/s10005610) · [EDEKA](https://www.edeka.de/angebote/)

## Planung

Der Planer bewertet zehn mitgelieferte Rezepte anhand von Kita-Mittagessen, Bewertungen, Zutaten-Ausschlüssen, Wiederholungen, Zeitlimit und passenden Vorräten. Er reserviert einmal pro Plan eine zweite Portionenrunde für den Folgetag, wenn das Kita-Gericht passt. In der Einkaufsliste werden Fehlmengen aggregiert, Packungen ganzzahlig aufgerundet und verfügbare Händlerkombinationen verglichen. Die Auswahl bevorzugt die Einhaltung des Budgets und dann weniger Märkte. Der Stammmarkt liefert Schätzpreise für Artikel ohne passendes Angebot. Angebotsnamen werden in normalisierter Form abgeglichen. Für die Planung zählen Kaufintervalle und verbleibende Mengen als Schätzwerte. Eine Rückmeldung auf der Fünferskala steuert den Zeitpunkt der nächsten Rückfrage.

## Datenschutz

- Bestätigte Listen-, Kita- und Kaufdaten werden bei aktivem Familienkonto in Supabase gespeichert. Familienmitglieder sehen die E-Mail-Adresse des letzten Bearbeiters eines Eintrags. Der Projektbetreiber verwaltet Supabase-Zugang und Datenlöschung.
- Tesseract.js verarbeitet Fotos im Browser. Programmdateien und Sprachmodelle werden beim ersten Bedarf von öffentlichen CDNs geladen. Die App lädt Originalfotos weder ins Repository noch nach Supabase.
- Die Produktabfrage sendet nur die Barcode-Nummer an [Open Food Facts](https://world.openfoodfacts.org/). Die Browser- oder Tastaturdiktierfunktion kann je nach Gerät über den Betriebssystemanbieter laufen.
- Lokale Kopien des Einkaufs stehen den Personen zur Verfügung, die auf den Browser bzw. das entsperrte iPhone zugreifen können. Abmelden entfernt den Familiencache auf diesem Gerät. Ausstehende Änderungen müssen zuvor synchronisiert werden. Gastdaten lassen sich über die Website-Daten von Safari entfernen.
- Foto-OCR und Barcode-Bibliothek werden bei Bedarf geladen. Einkaufslisten und Kernansichten sind nach dem ersten erfolgreichen Online-Aufruf auch ohne Internet nutzbar. Die Browserdaten können durch Betriebssystem oder Nutzer gelöscht werden.

### Automatischer ALDI-Import

Der Pages-Workflow liest einmal täglich öffentliche Produktdaten im HTML der Angebotsseiten von ALDI Nord und ALDI Süd. Er veröffentlicht die Preise, Packungsgrößen und Termine in `aldi.json`. Die Händler veröffentlichen dafür keine stabile API-Dokumentation. Wenn sich das Seitenformat ändert, behält der Import für betroffene Quellen den letzten noch gültigen Stand bei und meldet den Fehler im Workflow-Protokoll. Angebote der anderen Händler laufen weiterhin über die optionalen strukturierten Feeds. Die Wahl von Nord oder Süd in der App steuert, welche ALDI-Angebote für den eigenen Einkaufsvorschlag verwendet werden.

### Filialdaten und Standort

Die Datei `app/markets.json` enthält einen Ausschnitt öffentlicher Filialdaten für Aldi, Lidl und Edeka in Deutschland. Quelle ist [OpenStreetMap](https://www.openstreetmap.org/copyright), abgerufen über [QLever](https://qlever.dev/osm-planet). Die Datenbank ist unter [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) verfügbar. Zum Aktualisieren die Abfrage in `scripts/markets.sparql` beim QLever-Endpunkt `https://qlever.dev/api/osm-planet` als SPARQL JSON ausführen und die [Deutschlandgrenze von Geofabrik](https://download.geofabrik.de/europe/germany.geojson) abrufen. Anschließend `node scripts/prepare-markets.mjs results.json germany.geojson` ausführen. Die Daten können gegenüber den Händlern unvollständig oder veraltet sein.

Der Standort wird erst auf Wunsch abgefragt. Die App berechnet Entfernungen lokal. Sie speichert die gewählte Filiale und überträgt bei Familienkonten deren öffentliche Filialdaten über Supabase. Die Geräteposition und die berechnete Distanz werden weder gespeichert noch übertragen. Ein Markt mit hinterlegter Aldi-Zuordnung aktiviert die passenden Angebote für Nord oder Süd. Produktbilder kommen bei angezeigten Aldi-Angeboten direkt von den Aldi-Bildservern.

### Registrierung

Supabase sendet den Bestätigungslink an die eingegebene E-Mail-Adresse. Bei GitHub Pages muss die Site URL einschließlich Repository-Unterpfad in Supabase Auth konfiguriert sein. Der eingebaute Supabase-Maildienst kann Empfänger auf Projektmitglieder beschränken. Für normale Familienregistrierungen mit beliebigen E-Mail-Adressen braucht das Projekt in diesem Fall einen eigenen SMTP-Anbieter. Die App zeigt diese Einschränkung und bekannte Fehler im Formular an.

### Lidl und EDEKA

Der Pages-Workflow veröffentlicht außerdem Angebote aus dem regionalen Lidl-Prospektviewer für die Filiale an der Von-Raumer-Straße und aus den öffentlichen Angebotsseiten der drei EDEKA-Märkte in Dinkelsbühl. Der Lidl-Import prüft die Filialregion Waldenburg. Er kann nur Produktkarten mit Preis und Einzelbild übernehmen. Anzeigen, die der Viewer nur als Prospektseite bereitstellt, fehlen. Die im Lidl-Viewer veröffentlichten Preise bleiben als Prüfpreise gekennzeichnet. Die App nutzt unbestätigte Filialpreise und App-exklusive Angebote nicht für den automatischen Lebensmittelpreisvergleich. Filialgebundene Angebote werden nach ihrer PLZ gefiltert und einer konkreten Filiale zugeordnet. Produktbilder kommen direkt von den offiziellen Bildservern der jeweiligen Händler.

### Prospekte

Der Pages-Workflow importiert die öffentlich verfügbaren Originalseiten aus den Prospektviewern. In Wochenkorb lässt sich zwischen Aldi, dem regionalen Lidl-Prospekt und den Edeka-Filialprospekten wechseln. Markierte Lidl-Produkte nutzen dieselbe Artikel-ID wie die Angebotsliste. Bei Aldi Süd kann die App einige erkannte Produktnamen einer Prospektseite zuordnen. Fehlt eine Produktmarkierung, lässt sich ein Artikel direkt auf der Seite eintippen. Dabei schlägt die App passende importierte Angebote des gewählten Händlers vor. Die Originalseiten werden vom Bildserver des Händlers geladen.

Der Pages-Workflow führt zusätzlich deutsche Texterkennung per Tesseract auf den hoch aufgelösten Originalseiten aus und veröffentlicht Produktnamen mit ihren Bildpositionen. Das Antippen eines erkannten Bereichs öffnet die Übernahme mit vorausgefülltem Namen. Offizielle Angebotsdaten werden bevorzugt. Wenn sich der Preis nicht sicher zuordnen lässt, bleibt das Feld leer. Preise aus der Bildanalyse werden als Schätzung markiert. Unveränderte Seiten behalten ihr Ergebnis im nächsten Lauf. Die App speichert keine Originalseiten im Repository.
