# Wochenkorb

Deutschsprachige iPhone-PWA für den Familieneinkauf. Sie startet ohne Konto im lokalen Modus. Für gemeinsame Listen werden GitHub Pages und Supabase eingerichtet.

## Lokal starten

Voraussetzungen sind Node.js 22 oder neuer und Python 3. Im Projektordner ausführen:

```sh
npm test
npm start
```

Im Browser `http://localhost:8000` öffnen. `npm run build` erzeugt die statische Ausgabe in `dist/`. Der lokale Start verwendet die Anwendungsdateien in `app/` und benötigt keine Paketinstallation.

## Verwenden

1. Unter **Familie** Budget, Portionen, Stammmarkt, Region und Vorlieben einstellen.
2. Unter **Wochenplan → Rezepte öffnen** nach Namen oder mehreren Zutaten suchen, etwa „Hähnchen, Paprika, Reis“. Dort lassen sich eigene Rezepte speichern und Chefkoch-Rezepte mit Bild importieren. **Woche planen** berücksichtigt auf Wunsch mehrere Zutaten zum Verwerten. Unter **Vorrat → Mit Vorrat kochen** lassen sich mehrere erfasste Zutaten direkt auswählen. Optional vor der Wochenplanung den Kita-Speiseplan erfassen. Fehlende Zutaten aus eingeplanten Rezepten erscheinen in der Familienliste.
3. Unter **Einkauf** Artikel ergänzen. **Einkaufen** zeigt sie nach Markt und Abteilung und speichert Häkchen auch offline. Über **Familie → Neue Gruppe** lassen sich Einkaufslisten etwa für Urlaub oder Weihnachten anlegen, wechseln und archivieren. Alle Mitglieder der Familie sehen dieselben Gruppen. Sonderlisten und deren Kassenzettel haben eigene Ausgaben. Familienbudget, Vorrat, Kaufgewohnheiten und Wochenplan beziehen sich auf die Familienliste. Angebote und Prospekte zeigen an, auf welche Liste Artikel übernommen werden.
4. Unter **Angebote** ein Prospekt-Titelbild auswählen. Über **Region wählen** oder die angezeigte PLZ lässt sich die Region für die Prospekte einstellen. Die ganze Seite passt in die Leseansicht. Seitlich wischen oder mit den Tasten blättern. Über die Seitenzahl öffnet sich die Seitenübersicht. Mit der Lupe lassen sich Details vergrößern. Mit **+** im Prospekt öffnet sich die Artikelkarte. Sind Produktflächen verfügbar, zeigt sie den Bildausschnitt. Menge wählen und mit **Auf die Liste** bestätigen. Das Häkchen zeigt den gespeicherten Artikel. Eine falsche Auswahl lässt sich sofort über **Rückgängig** korrigieren. Über **Einzelangebote** lassen sich Artikel gezielt suchen.
5. Unter **Vorrat → Grundzutaten** anpassen, was für den Wochenplan als vorhanden gilt. Salz, schwarzer Pfeffer, Pflanzenöl, Essig, Zucker und Weizenmehl sind voreingestellt. Erfasste Mengen haben bei der Einkaufsberechnung Vorrang. Ebenfalls unter **Vorrat** lassen sich Kassenzettel fotografieren und bestätigte Artikel in Preishistorie und Vorrat übernehmen. Bei einem Rezept bucht **Gekocht** passende Vorräte ab.
6. Nach wiederholten Käufen erscheinen auf **Heute** bei Bedarf kurze Rückfragen. Rezepte lassen sich mit Daumen hoch oder runter bewerten.
7. Auf dem iPhone die veröffentlichte HTTPS-Adresse in Safari öffnen, **Teilen**, **Zum Home-Bildschirm** und **Hinzufügen** wählen. Die App einmal online mit der gewünschten Liste öffnen, bevor sie offline gebraucht wird.

Einkauf und Vorrat verwenden dasselbe kompakte Kachelraster. Die Menge steht auf der Kachel und lässt sich im Einkauf über den Stift und im Vorrat über die Kachel ändern. Weitere Funktionen wie Wochenbudget, angeheftete Artikel und Grundzutaten stehen im jeweiligen Drei-Punkte-Menü. Produkt- und Rezeptfotos kommen aus den Händler- und Rezeptdaten oder bei Barcodes aus Open Food Facts. Beispielbilder stehen auch offline zur Verfügung.

Unter **Wochenplan → Rezepte zu Angeboten** lassen sich Einkaufstag und Markt auswählen und mehrere gewünschte Zutaten kombinieren. Die Vorschläge berücksichtigen den Familienvorrat und zeigen Angebote je Markt sowie weitere benötigte Zutaten. Bei Packungen mit bestätigtem Preis und passender Mengeneinheit steht dabei, was die benötigten Angebotspackungen kosten.

## Kostenlos veröffentlichen

1. In Supabase ein Projekt erstellen. Im SQL Editor den Inhalt von [schema.sql](supabase/schema.sql) einmal ausführen. Unter **Authentication → URL Configuration** die spätere GitHub-Pages-Adresse mit vollständigem Unterpfad als Site URL und erlaubte Weiterleitungsadresse eintragen. E-Mail-Bestätigung und Zustellung für die Familie in Supabase prüfen. Bei Bedarf einen eigenen SMTP-Anbieter konfigurieren.
2. Die Projektdateien in ein öffentliches GitHub-Repository mit Branch `main` übernehmen. Unter **Settings → Pages → Build and deployment** die Quelle **GitHub Actions** wählen.
3. Unter **Settings → Secrets and variables → Actions → Variables** `SUPABASE_URL` und `SUPABASE_PUBLIC_KEY` setzen. Als öffentlicher Schlüssel ist der Publishable Key oder der ältere anon-Key zulässig. Änderungen an Variablen erfordern einen erneuten Lauf des Workflows **GitHub Pages**.
4. Nach erfolgreichem Workflow die ausgegebene HTTPS-Adresse öffnen. Jedes Familienmitglied registriert ein eigenes Konto mit einem Anzeigenamen. Bei bestehenden Konten lässt er sich unter **Familie → Name hinzufügen** nachtragen. Eine Person legt die Familie an und erstellt für jedes weitere Mitglied einen neuen Link unter **Familie → Einladung erstellen**. WhatsApp oder E-Mail öffnet sich mit einer vorbereiteten Nachricht. Der Link ist einmalig und zwei Tage gültig. Bereits im lokalen Modus erfasste Einträge liegen weiterhin auf dem Gerät und werden beim Beitritt nicht automatisch übertragen.
5. Optional strukturierte Angebotsfeeds wie in der [Architektur](docs/architektur.md) anschließen und **Angebote aktualisieren** einmal manuell starten. Der tägliche Lauf ist bereits definiert.

Der Betrieb ist für die kostenlosen Kontingente der Dienste ausgelegt. Quoten, Verfügbarkeit von E-Mail-Zustellung und Konditionen der Angebotsquelle hängen vom jeweiligen Anbieter ab.

## Push-Mitteilungen

Familienmitglieder können auf jedem Gerät unter **Familie → Mitteilungen** Push einschalten, testen und ausschalten. Auf iPhone und iPad ist dafür iOS beziehungsweise iPadOS 16.4 oder neuer nötig. Öffne Wochenkorb über das App-Symbol auf dem Home-Bildschirm.

Wochenkorb bündelt neue manuell hinzugefügte Artikel der Familienliste und sendet sie über Supabase Cron und die Edge Function `web-push`. Mitteilungen enthalten keine Namen oder Artikeldetails. Ein Tipp führt zur Familienliste. Sonderlisten und automatisch aus dem Wochenplan erzeugte Artikel bleiben außerhalb dieses Versands.

Für eine eigene Installation zuerst das Datenbankschema und anschließend die Migration `family_list_web_push` aus `supabase/migrations` anwenden. Die Edge Function `web-push` mit deaktivierter Gateway-JWT-Prüfung bereitstellen. Sie prüft Benutzeranfragen mit Supabase Auth und den Cron-Versand mit einem eigenen Schlüssel. Dann im SQL Editor die URL des eigenen Projekts einsetzen und Folgendes ausführen.

```sql
select vault.create_secret(
  encode(extensions.gen_random_bytes(32),'hex'),
  'wk_web_push_dispatch',
  'Wochenkorb Push-Versand'
)
where not exists (select 1 from vault.secrets where name='wk_web_push_dispatch');

insert into wk_push.settings(function_url)
values ('https://deinprojekt.supabase.co/functions/v1/web-push')
on conflict(singleton) do update set function_url=excluded.function_url;
```

Die Edge Function legt das VAPID-Schlüsselpaar beim ersten Aufruf im Supabase Vault an. `WK_PUSH_SUBJECT` lässt sich als Funktions-Umgebungsvariable auf die HTTPS-Adresse der eigenen App setzen.

## Chefkoch-Import veröffentlichen

Die statische App ruft für den Import die Supabase Edge Function `import-chefkoch` auf. Sie liest die öffentlich sichtbaren strukturierten Rezeptdaten und liefert den Bildlink mitsamt Zutaten, Portionen und Zubereitung. Erst **Rezept speichern** legt eine Kopie in der privaten Rezeptsammlung an.

Den Code aus `supabase/functions/import-chefkoch` über Supabase als Edge Function bereitstellen. Der Gateway-Schalter `verify_jwt` ist deaktiviert, da die Funktion den öffentlichen Projektschlüssel selbst abgleicht und ausschließlich Chefkoch-Rezeptseiten abruft. Für eine andere Hosting-Adresse `CHEFKOCH_ORIGINS` in den Funktions-Secrets auf die erlaubte HTTPS-Herkunft ohne Unterpfad setzen. Mehrere erlaubte Herkünfte werden durch Kommas getrennt.

## Anmeldung mit Google und Apple

Unter **Familie → Anmelden** erscheinen die beiden Anbieter. Wochenkorb schaltet die jeweiligen Schaltflächen frei, sobald der Anbieter im Supabase-Projekt aktiviert ist. Google und Apple laufen über denselben Familienbeitritt wie die E-Mail-Anmeldung.

1. Bei [Supabase URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration) die vollständige HTTPS-Adresse der PWA einschließlich Unterpfad als Site URL und erlaubte Rücksprungadresse eintragen.
2. Bei [Google Auth Platform](https://console.cloud.google.com/auth/clients) einen OAuth-Client vom Typ **Webanwendung** einrichten. Die Herkunft der PWA ohne Unterpfad als autorisierte JavaScript-Herkunft eintragen. Die Callback-Adresse aus [Supabase Providers](https://supabase.com/dashboard/project/_/auth/providers) als autorisierte Weiterleitungs-URI hinzufügen. Client-ID und Client-Secret dort beim Anbieter Google hinterlegen und Google aktivieren. Bei einer Testkonfiguration müssen die vorgesehenen Google-Konten zur Testgruppe gehören.
3. Für Apple ist ein Konto im Apple Developer Program erforderlich. In [Apple Developer](https://developer.apple.com/account/resources/identifiers/list/serviceId) eine App ID mit aktivierter Apple-Anmeldung, eine verknüpfte Services ID für die Web-Anmeldung und einen Signierschlüssel einrichten. Die Supabase-Domain und die Callback-Adresse der Anleitung folgend registrieren. Anschließend Services ID und das daraus erstellte Client-Secret in Supabase unter Apple eintragen. Das Secret für Web-OAuth muss vor Ablauf erneuert werden. [Supabase-Anleitung für Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple#configuration-web-oauth)

Client-Secrets gehören ausschließlich in Supabase. Wer ein vorhandenes Familienkonto über Apple verwenden möchte, sollte bei Apple dieselbe E-Mail-Adresse freigeben. Mit **E-Mail-Adresse verbergen** kann ein separates Wochenkorb-Konto entstehen.

## Dokumentation

- [Anforderungen](docs/anforderungen.md)
- [Architektur, Datenmodell, Angebotsformat und Datenschutz](docs/architektur.md)
- [Entwicklungsphasen und Prüfanleitung](docs/phasen.md)

Im Einkaufsmodus lässt sich der aktuelle Markt auswählen. Familienmitglieder sehen auf **Heute** und **Einkauf**, wer einkauft, und können Artikel auf die zugehörige Liste setzen. **Einkauf abschließen** öffnet den Bonabgleich. Gleiche Bonpositionen mit gleichem Einzelpreis erscheinen gemeinsam. Prüfe Listenzuordnung, Gesamtpreis, Menge und Einheit vor dem Speichern.

Über **Was koche ich damit?** auf einer Prospekt-Artikelkarte findest du Gerichte zum Produkt. **Bei Chefkoch entdecken** zeigt eine Auswahl externer Rezeptideen. **Importieren** lädt das Rezept zur Prüfung. Erst **Rezept speichern** fügt es der Sammlung hinzu. Im Wochenplan öffnet **Tauschen** Alternativen nach Kochzeit, bekannten Zutatenkosten oder Vorrat.
