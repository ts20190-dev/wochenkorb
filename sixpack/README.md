# SIXPACK

SIXPACK ist eine deutschsprachige Partyspielshow für drei bis zwölf Personen. Der Fernseher zeigt die Fragen, Auflösungen und Punkte. Die erste Person im Raum übernimmt die Spielleitung am Smartphone und spielt mit.

## Betrieb im Wochenkorb-Repository

Der Pages-Workflow im Repository-Root erstellt beide Apps und liefert SIXPACK im Pfad [`/wochenkorb/sixpack/`](https://ts20190-dev.github.io/wochenkorb/sixpack/) aus. Die vorhandenen Pages-Variablen `SUPABASE_URL` und `SUPABASE_PUBLIC_KEY` konfigurieren beide Apps. Der SIXPACK-Katalog und die Veranstalterzugänge liegen im privaten Supabase-Schema.

Das folgende lokale Setup und die Schritte für ein eigenständiges Deployment funktionieren aus diesem Ordner.

## Solo spielen

Auf der Startseite **Alleine spielen** wählen. Das Solo-Spiel läuft direkt auf dem Gerät mit Song- und Filmrätseln, bei Bedarf auch mit eigenen Dateien. Wenn du bereits alleine in einem TV-Raum bist, tippe auf deinem verbundenen Handy **Solo starten**. In Solo-Runden kannst du den nächsten Hinweis direkt aufdecken. Sobald der Titel stimmt, werden deine Punkte angezeigt.

## Ohne Fernseher spielen

Auf einem Smartphone **Ohne Fernseher spielen** wählen, den Veranstalterschlüssel einfügen und das eigene Spielerprofil anlegen. Unter **Mitspieler einladen** können die anderen den QR-Code scannen oder den Beitrittslink öffnen. Ab drei Personen kann der Gastgeber die Show starten und auf seinem Handy genauso antworten wie die Gäste.

Eigene Songs und Filme werden auf dem Gastgeber-Handy ausgewählt und dort abgespielt. Bei Film- und Bildrunden schaut die Gruppe gemeinsam auf dieses Display. Bei Musik kann das Gastgeber-Handy beispielsweise an einem Bluetooth-Lautsprecher hängen. Das Gastgeber-Handy sollte während der Runde geöffnet bleiben.

## Zeitspur spielen

Am Fernseher **Spielraum erstellen** wählen. Den Freischalt-QR-Code mit dem Smartphone scannen, dort den Veranstalterschlüssel einfügen und **TV freischalten** tippen. Danach wechselt der Fernseher zum QR-Code für die Gäste. Wer am Fernseher eine Tastatur hat, kann den Schlüssel auch direkt am Gerät eingeben.

Im TV-Raum **Ton und eigene Musik** öffnen, Ton aktivieren und eigene Audiodateien importieren. Aus mindestens zwei Titeln mit Jahren wird die Zeitspur verfügbar. Fehlende Jahre lassen sich in der Titelliste nachtragen. Wenn Silk auf die Dateien nicht zugreifen kann, kann ein Laptop die TV-Ansicht anzeigen und den Ton per HDMI ausgeben.

Die Spielleitung startet **Zeitspur · Musikshow** am Handy. Ein Titel bildet den Startpunkt. Danach spielt der TV immer einen weiteren Ausschnitt. Alle wählen auf dem Handy dessen Platz vor, nach oder zwischen den bereits aufgedeckten Songs. Bei gleichem Jahr gelten beide angrenzenden Plätze. In der Auflösung wandert der Titel mit Jahr und Interpret auf die gemeinsame Zeitspur. Die Spielleitung kann die Hörprobe einmal je Runde wiederholen. Die Show geht bis zur gewählten Zeit oder bis die verfügbaren Songs gespielt sind.

## Musik und Film in der Partyshow

Die normale **Partyshow · mit Musik & Film** beginnt mit einem Songrätsel und einem Filmrätsel. Danach kommen beide Kategorien regelmäßig zwischen anderen Spielen wieder. Eigene Musik- und Videodateien haben in ihrer Kategorie Vorrang. Ohne passende Datei erscheinen pro Titel bis zu vier Hinweise. Nach jedem Hinweis könnt ihr tippen. Ein früher Treffer bringt mehr Punkte.

## Clip-Duell spielen

Lade eigene Songs unter **Ton und eigene Musik** und Videos unter **Eigene Filme fürs Clip-Duell**. Für Filmdateien eignet sich MP4 mit H.264. Der TV spielt die Videos stumm ab. Bei jedem Titel kannst du den Start des Ausschnitts in Sekunden setzen. Bei Filmen kannst du auch alternative Titel hinterlegen, etwa den Originaltitel.

Die Spielleitung startet **Clip-Duell · Musik & Film** am Handy. Wenn beide Dateitypen vorhanden sind, wechseln sich Musik und Filme ab. Pro Titel kommen vier Hinweise von derselben Stelle mit 1, 2, 4 und 8 Sekunden. Jede Person kann pro Stufe einen Titel tippen. Der früheste richtige Tipp zählt 400, 300, 200 oder 100 Punkte. Die Auflösung erscheint nach dem letzten Hinweis. Die Dateien werden lokal im TV-Browser abgespielt.

Bei der Auflösung führt **Auf YouTube suchen** separat zur Suche nach dem Song oder Filmtrailer. Eigene Dateien werden lokal im Spiel abgespielt.

## Simulator

Unter **Simulator starten** kannst du mit sechs Bots testen. Im Standardmodus **Schritt für Schritt** bleibt jede Frage stehen, bis du **Bots antworten lassen** antippst. In der Auflösung bleibt die Frage sichtbar und **Weiter** startet die nächste Runde. Über **Simulation → Automatisch** spielt die Runde von selbst.

## Lokal ausprobieren

Node.js 24 und npm installieren, dann im Projektverzeichnis ausführen.

```sh
npm ci
npm run dev
```

Auf der Startseite **Simulator starten** wählen. Der Simulator zeigt den TV und die sechs Bot-Controller gleichzeitig. Für einen Test mit echten Controllern im selben Browserkontext den Beitrittslink eines SIM-Raums in separaten Tabs öffnen. SIM-Räume verwenden Browser-Nachrichtenkanäle und verbinden keine unterschiedlichen Geräte.

```sh
npm run build
npx playwright install chromium
npm test
```

## Eigenen Spielabend veröffentlichen

1. Ein kostenloses Supabase-Projekt für SIXPACK anlegen. Den SQL-Inhalt der Dateien in [supabase/migrations](supabase/migrations) in aufsteigender Reihenfolge im SQL Editor ausführen. Die Data API lässt `public` als exponiertes Schema konfiguriert. Für Spieler ist keine Supabase-Auth-Anmeldung erforderlich.
2. Den privaten Fragenkatalog importieren. Dazu die mitgelieferte `supabase/seed.sql` im SQL Editor ausführen. Die Produktionsantworten gehören weder in ein öffentliches Repository noch in das Frontend-Bundle. Der Simulator enthält einen separaten öffentlich sichtbaren Übungssatz.
3. Lokal `node scripts/organizer-key.mjs` ausführen. Den Veranstalterschlüssel privat speichern und nur den SQL-Befehl mit dem Digest im Supabase SQL Editor ausführen. Bei Bedarf einen weiteren Schlüssel für einen zweiten TV anlegen. Den Schlüssel einmal am TV eingeben, wenn ein neuer Raum erstellt wird.
4. Den Quellcode in ein öffentliches GitHub-Repository übertragen. Unter **Settings → Pages → Source** den Eintrag **GitHub Actions** wählen. Unter **Settings → Secrets and variables → Actions → Variables** die Variablen `VITE_SUPABASE_URL` und `VITE_SUPABASE_PUBLISHABLE_KEY` hinterlegen. Beide sind öffentliche Client-Konfiguration. Der Supabase-Adminschlüssel und der Veranstalterschlüssel gehören ausschließlich in private Verwaltung.
5. Den Workflow **GitHub Pages** auf `main` ausführen oder einen Commit auf `main` pushen. Die öffentliche URL steht nach dem Deployment beim Environment **github-pages**.
6. Die URL im Silk Browser öffnen. **Spielraum erstellen** wählen, Veranstalterschlüssel eingeben, optional Ton aktivieren und eigene Audiodateien importieren. Gäste scannen den QR-Code. Die Spielleitung wählt Modus, Dauer und Wertung.

Für den wöchentlichen Wikidata-Import kann das Actions-Secret `SIXPACK_DATABASE_URL` mit dem Supabase-Session-Pooler und einem dedizierten Importkonto hinterlegt werden. Dem Konto nur `USAGE` auf `sixpack_private` sowie `SELECT`, `INSERT` und `UPDATE` auf `sixpack_private.catalog` geben. Falls die Migration RLS für den Katalog aktiviert, zusätzlich eine Richtlinie ausschließlich für diese Importrolle anlegen. Der Workflow aktualisiert den privaten Katalog aus den verfügbaren Wikidata-Fakten. Vor dem Spieleabend empfiehlt sich ein echter TV-Test, insbesondere für Audio und Sprachausgabe.

## Betrieb und Daten

- Die TV-Sitzung verwaltet Spielablauf und Punkte. Das TV-Tab während der Show offen lassen. Die Smartphone-Tabs verbinden sich bei einem Netzabbruch neu. Zum Wiederbeitritt denselben Smartphone-Tab verwenden.
- Supabase speichert den letzten öffentlichen Raumzustand und zustellbare Paketdaten. Realtime signalisiert Änderungen, REST übernimmt die Synchronisierung und springt bei einer gestörten WebSocket-Verbindung ein. Die TV-Sitzung läuft beim Neuladen im selben Tab weiter. Dateien aus der privaten Musikbibliothek müssen nach einem TV-Reload erneut geladen werden.
- Eingaben und geheime Rollen werden erst im vorgesehenen Spielschritt freigegeben. Der Antwortkatalog ist an einen autorisierten TV-Raum gebunden. Wer den veranstaltenden Browser kontrolliert, kann dessen privaten Spielzustand einsehen.
- Frühere Ergebnisse bleiben lokal am TV gespeichert. Die PWA hält die Oberfläche für den Offline-Aufruf bereit. Ein laufender Geräte-übergreifender Raum benötigt Internetzugang.
- Musikformate und Anbietergrenzen stehen in [MUSIC.md](docs/MUSIC.md). Tests zu Datenbank-Berechtigungen liegen unter [supabase/tests](supabase/tests).

Den bestätigten Stand und offene Anforderungen enthalten [PROJECT_STATUS.md](PROJECT_STATUS.md) und [TODO.md](TODO.md).
