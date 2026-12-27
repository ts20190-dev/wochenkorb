# Musik auf dem Spieleabend

SIXPACK spielt Audiodateien ab, die für den Abend auf dem Anzeigegerät ausgewählt werden. Die Audiodateien bleiben im Browser-Tab, in dem sie geöffnet wurden. SIXPACK überträgt weder das Audio noch Dateinamen oder eingebettete Tags an den Server. Spielansichten können die zur Auflösung nötigen Metadaten nach der Runde anzeigen.

Öffne in der TV-Lobby „Ton und eigene Musik“, aktiviere den Ton und wähle deine Dateien aus. Unter „Titel bearbeiten“ kannst du die erkannten Angaben korrigieren. „Musikkategorie“ beschränkt die Musikrunden auf die gewählte Kategorie. Die Spielleitung startet den Musikabend oder eine einzelne Musikrunde am Smartphone. Auf dem Fire TV geschieht die anfängliche Tonfreigabe mit der Fernbedienung. Falls Silk keine lokale Audioauswahl anbietet, öffne die TV-Ansicht im Browser eines Laptops und zeige sie über HDMI am Fernseher an. Die Spieler können weiterhin per Smartphone teilnehmen. Beim Neuladen der TV-Seite müssen die Dateien erneut ausgewählt werden.

## Dateien und Kategorien

- MP3 ist das bevorzugte Format für die Wiedergabe. Ob der Browser FLAC, Ogg, Opus, WAV oder M4A abspielt, hängt vom jeweiligen Gerät und Codec ab.
- Die Bibliothek liest Titel, Interpret, Jahr und Genre aus ID3-Tags (MP3), Vorbis- oder Opus-Kommentaren, WAV-INFO-Tags und verbreiteten M4A-Metadaten. Für ungetaggte Dateien funktioniert das Namensschema `Interpret - Titel (1998).mp3`. Songs ohne Jahresangabe eignen sich nur für Runden, die ohne Erscheinungsjahr auskommen.
- Musikdateien enthalten oft das Datum der Ausgabe, des Remasters oder der Compilation. Für Jahres- und Timeline-Runden empfiehlt sich ein korrekt getaggtes Originaljahr.
- Jahrzehnte werden aus dem Jahr abgeleitet. Benannte Kategorien sind Genre- oder Gruppen-Tags. Mehrere Tags lassen sich mit Komma, senkrechtem Strich oder Schrägstrich trennen. Persönliche Kategorien wie Jugendhits stammen aus der lokalen Auswahl.
- Spiele, die Musik für eine Frage verwenden, spielen kurze Ausschnitte. Derselbe Titel mit demselben Interpreten wird bei der Auswahl in einer laufenden Bibliothek einmal verwendet.

## Geprüfte Wiedergabewege

| Quelle | Ergebnis für SIXPACK |
| --- | --- |
| Eigene Audiodateien | Der implementierte Provider nutzt lokal ausgewählte Dateien. Suche, Wiedergabe und Metadaten funktionieren ohne Drittanbieter-Konto oder Wiedergabeschlüssel. |
| Spotify | Die Entwicklerrichtlinie untersagt Spiele einschließlich Quizspielen. Das betrifft die geplante Integration in SIXPACK. [Spotify Developer Policy](https://developer.spotify.com/policy) |
| Apple Music | MusicKit auf dem Web setzt einen Entwicklertoken voraus. Katalogwiedergabe hängt von Autorisierung und aktivem Nutzerabonnement ab. Das passt nicht zu einer kostenlosen, anonymen Spielrunde. [Apple MusicKit](https://developer.apple.com/musickit/) · [Entwicklertoken](https://developer.apple.com/documentation/applemusicapi/generating-developer-tokens) |
| Offizielle iTunes-Vorschauen | Apple erlaubt die Vorschauen als Werbematerial unter konkreten Bedingungen. Die Bedingungen schließen die Nutzung als eigenständige Unterhaltung aus. [iTunes Search API](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/) |
| YouTube | Der offizielle eingebettete Player muss sichtbar und funktionsfähig bleiben. Audiotrennung und Wiedergabe in einem versteckten Player sind untersagt. Sichtbare Videotitel und Vorschaubilder sind für verdeckte Songrunden ungeeignet. [YouTube Developer Policies](https://developers.google.com/youtube/terms/developer-policies) |
| MusicBrainz | Eignet sich zur Recherche von Musikfakten. Kerndaten stehen unter CC0. Bei späterer automatischer Abfrage gelten die veröffentlichten API-Limits. [Datenlizenz](https://musicbrainz.org/doc/About/Data_License) · [API-Limits](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting) |

## Provider-Schnittstelle

`MusicProvider` stellt Titel-Metadaten sowie `unlock()`, `play(id, {start, seconds})` und `stop()` bereit. `LocalMusicProvider` ergänzt Dateiimport, Metadatenkorrektur, Kategorien und lokalen Wiederholungsschutz. Die TV-Ansicht verwaltet den Provider. Im gemeinsamen Spielzustand reicht vor der Auflösung der Rundentyp zusammen mit der Zeit und einer Anweisung. Smartphone-Clients benötigen keinen direkten Zugriff auf die Bibliothek.

## Musikwissen ohne Audiodateien

Der redaktionelle Katalog in `content/music.tsv` enthält 65 spielbare Multiple-Choice-Fragen von den 1970ern bis zu den 2020ern. Er verwendet Musikfakten wie Titel, Interpret, Album, Preis und Chartplatzierung. Für diese Fragen braucht die Runde keine Audioauswahl.

- Britische Singles und 90er-Dance-Hits. [Official Charts Company](https://www.officialcharts.com/chart-news/passengers-let-her-go-becomes-one-of-the-uk-s-biggest-selling-singles__3595/)
- Deutsche Popklassiker und Partyschlager. [Bertelsmann Vinyl Collection](https://vinyl.bertelsmann.com/de/records/view/L35668) · [Offizielle Deutsche Jahrescharts 2022](https://www.presseportal.de/pm/11911/5391204) · [Ballermann-Radiocharts](https://www.ballermann.de/news/ballermann-radiocharts-jahresauswertung-2022-diese-partyhits-sind-eure-top-20/)
- Musikpreise und Rock. [Recording Academy zu „Rehab“](https://www.grammy.com/songs/rehab/) · [Recording Academy zu Nirvana](https://www.grammy.com/artists/nirvana/8026/) · [Academy Awards 2003](https://www.oscars.org/oscars/ceremonies/2003)
