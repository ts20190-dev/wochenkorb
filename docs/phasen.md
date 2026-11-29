# Entwicklungsphasen und Prüfung

| Phase | Ergebnis |
| --- | --- |
| 1. Anforderungen | Anforderungen und Abläufe in [anforderungen.md](anforderungen.md). |
| 2. Architektur | Supabase-Schema, geschützte Familienzugriffe, statische PWA und Actions. |
| 3. Oberfläche | Fünf Ansichten mit iPhone-Navigation, großen Bedienelementen und Installationsmanifest. |
| 4. Familie und Einkauf | Konten, Einladung, Bearbeiter, Realtime-Anbindung, Offline-Warteschlange und Einkaufsmodus. |
| 5. Angebote | Validierter Import und Marktvergleich. Reale Händlerdaten benötigen verfügbare autorisierte Feeds. |
| 6. Planung | Rezeptbewertung, Kita-Abgleich, Portionen, Vorratsanrechnung, Reste und Einkaufsvorschlag. |
| 7. Belege und Vorrat | Foto-OCR, Barcode, Korrekturschritt, Verbrauchsmodell, Preisverlauf und Rückfragen. |
| 8. Prüfung und Veröffentlichung | Automatisierte Logiktests, Build-Skript, GitHub-Pages-Workflow und Einrichtungsschritte im README. |

## Prüfung auf dem Zielgerät

1. In Safari über HTTPS öffnen und auf den Home-Bildschirm legen. Die App vom Symbol starten und bei geöffneter Einkaufsliste einmal neu laden.
2. Zwei Konten registrieren. Mit einem einmaligen Code beitreten. Auf Gerät A einen Artikel anlegen. Auf Gerät B abhaken. Auf Gerät A muss die Bearbeiterkennung erscheinen.
3. Auf Gerät B in den Flugmodus wechseln, Artikel ergänzen und die App erneut öffnen. Nach Wiederherstellung der Verbindung müssen die Änderungen auf Gerät A erscheinen.
4. Mit einem weiteren, separaten Familienkonto prüfen, dass fremde Einträge weder über die Oberfläche noch über einen direkten Supabase-Select lesbar sind.
5. Ein gut beleuchtetes Foto eines Bons und eines Kita-Plans aufnehmen. Die erkannten Angaben korrigieren. Den Kauf bestätigen und den Vorrat prüfen.
6. Unter **Heute** einen EAN-Barcode fotografieren und verwertbare Produktnamen übernehmen. Diktat testen.
7. Mit einem berechtigten Feed je Händler den Import manuell starten. Gültigkeit, Region, Preise und Packungsgrößen mit den Daten der Quelle vergleichen.

Die Logiktests prüfen Rezeptplanung, Vorratsverrechnung, Einkaufsoptimierung, Kaufintervalle, OCR-Textparser und Importvalidierung. Ein Browser-, Geräte-, Feed- und Supabase-Livetest ist in der lokalen Abnahme noch offen.
