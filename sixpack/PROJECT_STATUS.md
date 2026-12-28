# Projektstand

SIXPACK liegt als Lit/Vite-PWA mit deutschem TV- und Smartphone-Interface vor. Der produktive Browser-Build ist auf GitHub Pages verfügbar. Der Simulator bleibt auf der Startseite aufrufbar.

## Implementiert

- Ohne Fernseher kann ein Gastgeber-Handy die Runde leiten, Medien abspielen und selbst als Spieler teilnehmen. Gäste treten per QR-Code oder Link bei.

- TV-Raum mit QR-Beitritt, Spielerprofil, Farben und Avataren. Die erste beigetretene Person leitet und spielt mit.
- 30-, 60-, 90- und 120-Minuten-Shows, freie Auswahl, Musik, Nostalgie, Familie und Party ab 18. Einzelwertung sowie feste und wechselnde Teams.
- Quiz, Reihenfolge, Schätzung, Bildmotiv, Abstimmungen, Bluff, persönliche Beiträge, geheime Hinweise, Reaktion, Gedächtnis, mündliche Bühnenrunden und Musikspiele. Zeichnen verwendet Papier, während die App Begriffe zuweist und Punkte verwaltet.
- Spielzeit, Joker, Risiko-Einsatz, adaptive Quizdauer, Finale, lokaler Ergebnisverlauf, Favoritenwahl und optionale Sprachausgabe.
- Import eigener Audiodateien am TV, automatische Metadaten, Kategorien und Korrekturmöglichkeit.
- Supabase-Migrationen, privater Katalog, Realtime-Hinweise mit REST-Synchronisierung und GitHub-Actions-Workflows für Pages und Wikidata.

## Bereitstellung

SIXPACK wird im Wochenkorb-Repository unter `sixpack/` gemeinsam mit der bestehenden Pages-Seite gebaut. Die öffentliche URL ist [SIXPACK](https://ts20190-dev.github.io/wochenkorb/sixpack/). Beide Apps nutzen dasselbe Supabase-Projekt. SIXPACK verwendet ein eigenes privates Datenbankschema und eigene RPC-Namen.


## Inhalt und Prüfung

Das Clip-Duell spielt lokale Audio- und Videodateien in vier Stufen von 1, 2, 4 und 8 Sekunden ab. Beide Medienarten wechseln sich ab, solange noch ungespielte Dateien vorhanden sind.

Zeitspur ist die automatische Musikshow für lokale Audiodateien. Jeder neue Song wird einzeln gehört, eingeordnet und nach der Abstimmung in die gemeinsame Zeitleiste aufgenommen.

Die Partyshow ist die Standardauswahl. Sie startet mit Musik und Film und bringt beide Kategorien regelmäßig zwischen Gruppenabstimmungen, Bühnenaufgaben und Geschicklichkeitsspielen zurück. Eigene Dateien haben Vorrang. Ansonsten verwendet die Show eigene progressive Titelrätsel. Klassische Wissensfragen gibt es im separaten Quizabend und in der freien Auswahl.

- 34 auswählbare Spielvarianten. Persönliche Spielrunden benötigen Beiträge aus dem Raum. Musikrunden benötigen lokale Audiodateien mit den passenden Metadaten.
- 751 Produktionskarten einschließlich 61 progressiver Medienrätsel im getrennten Privatpaket, darunter 123 Wissensfragen inklusive 65 Musikfragen, 35 Schätzfragen, 44 Film- und Nostalgiefragen sowie 180 Begriffe. Die gewünschten Ausbauzahlen wurden noch nicht erreicht.
- Der Produktionsbuild und die Katalogprüfung waren erfolgreich. Chromium spielte eine vollständige 120-Minuten-Simulation mit beschleunigter Uhr durch. Ein separater Test mit sechs Smartphone-Seiten prüfte QR-Raum, Wiederbeitritt, Privatnachrichten, Joker, Auswertung und Finale. Der Dateiimport mit echter Audio-Wiedergabe wurde ebenfalls in Chromium geprüft.
- Die SQL-Berechtigungstests und die Mehrspieler-Synchronisierung wurden lokal mit PGlite geprüft. Die SQL-Berechtigungstests bestanden auch auf dem gehosteten Projekt. Der Live-Test auf GitHub Pages bestätigte Beitritt in sechs getrennten Chromium-Sitzungen, Wiederbeitritt, vertrauliche Antworten, Auswertung und Finale. Der Browser erhielt Antworten über die Supabase-WebSocket-Verbindung. Amazon Fire TV Silk steht zur Geräteabnahme aus.
- Der Wikidata-Import wurde mit einem simulierten HTTP-Datensatz getestet. Ein Live-Lauf war in der Entwicklungsumgebung netzwerkseitig gesperrt.

Der Workflow für die geplanten Wikidata-Importe benötigt das Repository-Secret `SIXPACK_DATABASE_URL`. Der verbundene GitHub-Zugang kann Repository-Secrets nicht verwalten. Der Erstkatalog wurde direkt und privat nach Supabase importiert.
